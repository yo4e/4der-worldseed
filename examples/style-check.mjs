// Optional browser regression check. Run with Node 22, playwright-core and Chrome.
// PLAYWRIGHT_CORE can point at an existing installation, CHROME_PATH at Chromium.
// All interaction goes through the real page. Frozen animation allows A/B/A checks.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {startPartner} from '../partner.mjs';
import {materialize} from '../lib/world.mjs';
import {camera} from '../ui/render.mjs';
import {knobTarget} from '../ui/visit.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const legacy=JSON.parse(await readFile(new URL('desk.json',import.meta.url),'utf8'));
const key='4der.worldseed.v1';
const server=await startPartner({staticOnly:true});
let browser;
try {
  browser=await chromium.launch({
    ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
    headless:true,args:['--enable-unsafe-swiftshader','--disable-background-networking']
  });
  console.log('Chromium',browser.version());
  for(const phone of [false,true])await exercise(phone);
}finally{
  await browser?.close();
  await server.close();
}

async function exercise(phone){
  const viewport=phone?{width:390,height:844}:{width:1320,height:820};
  const ctx=await browser.newContext({
    viewport,isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1,reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin:new URL(server.url).origin,
      localStorage:[{name:key,value:JSON.stringify(legacy)}]}]}
  });
  const page=await ctx.newPage(),errors=[];
  const touch=phone?await ctx.newCDPSession(page):null;
  const send=(type,point)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]});
  const click=selector=>page.locator(selector)[phone?'tap':'click']();
  const loc=selector=>page.locator(selector);
  const saved=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const ready=async()=>{
    await loc('#loading').waitFor({state:'hidden'});
    await loc('#lowpoly[aria-pressed="true"]').waitFor();
    await settle();
  };
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  page.setDefaultTimeout(20000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('response',r=>{if(!r.ok())errors.push(r.status()+' '+r.url())});
  const label=phone?'phone':'desktop';
  const capture=async name=>{
    if(process.env.QA_DIR)await page.screenshot({path:process.env.QA_DIR+'/'+label+'-'+name+'.png'});
  };
  async function checkControls(){
    const blocked=await page.evaluate(()=>{
      const controls=document.querySelectorAll('header button,#views button,#toggle,#dock:not([hidden]) :is(#words,#ask button),#stick:not([hidden]),#travel:not([hidden]) button,#routes:not([hidden]) button');
      return Array.from(controls).filter(el=>{
        const {left,top,right,bottom,width,height}=el.getBoundingClientRect();
        return !width||!height||left<0||right>innerWidth||top<0||bottom>innerHeight||
          !el.contains(document.elementFromPoint(left+width/2,top+height/2));
      }).map(el=>el.id||el.getAttribute('aria-label'));
    });
    assert.deepEqual(blocked,[],'overlapping or clipped buttons');
  }
  // Observe the actual eye and lens sent to WebGL. No app globals, clock overrides,
  // clicks on hidden elements, or test-only routes are needed.
  async function frame(){
    await settle();
    const result=await page.evaluate(key=>{
      const scene=document.querySelector('#scene'), gl=scene.getContext('webgl2');
      const program=gl.getParameter(gl.CURRENT_PROGRAM);
      const uniforms={};
      for(const name of ['eye','forwardV','rightV','upV','lens','tm','sun','hinge','swing','chamber']){
        const loc=gl.getUniformLocation(program,name);
        if(!loc)continue;
        const v=gl.getUniform(program,loc);
        uniforms[name]=typeof v==='number'?v:[...v];
      }
      const sample=document.createElement('canvas');
      sample.width=120;sample.height=72;
      const g=sample.getContext('2d');
      g.drawImage(scene,0,0,120,72);
      const pixels=Array.from(g.getImageData(0,0,120,72).data);
      const values=Array.from(document.querySelectorAll('#words,#memo,#patch,#seed,#hour,#target,#density,#relief'),e=>e.value);
      const selected=Array.from(document.querySelectorAll('#views .on,aside .on'),e=>[e.id,e.dataset.value]);
      const stage=document.querySelector('#stage');
      const state={uniforms,values,selected,revision:document.querySelector('#revision').textContent,
        door:stage.dataset.door,room:stage.dataset.room,book:localStorage.getItem(key)};
      return {state,pixels,error:gl.getError()};
    },key);
    assert.equal(result.error,0,'WebGL error');
    assert.equal(result.state.uniforms.eye?.length,3);
    assert.equal(result.state.uniforms.forwardV?.length,3);
    assert.ok(new Set(result.pixels).size>25,'blank canvas');
    return result;
  }
  async function change(style){
    await click('#'+style);
    for(const name of ['lowpoly','realistic']){
      assert.equal(await loc('#'+name).getAttribute('aria-pressed'),String(name===style));
    }
  }
  async function compare(name){
    const original=await frame();
    await capture(name+'-lowpoly');
    await change('realistic');
    const realistic=await frame();
    assert.deepEqual(realistic.state,original.state,name+' changed scene or inputs');
    await capture(name+'-realistic');
    const diff=pixels=>pixels.reduce((n,v,i)=>n+(Math.abs(original.pixels[i]-v)>4),0)/(pixels.length*.75);
    const changed=diff(realistic.pixels);
    assert.ok(changed>.01,name+' stayed visually identical');
    await change('lowpoly');
    const repeat=await frame();
    assert.deepEqual(repeat.state,original.state);
    assert.ok(diff(repeat.pixels)<.001,name+' failed to return to original view');
    console.log(label,name,'changed RGB channels >4:',(100*changed).toFixed(1)+'%', 'A/B/A OK');
  }
  async function saveJSON(){
    await click('#file');
    const [download]=await Promise.all([page.waitForEvent('download'),click('#download')]);
    const book=JSON.parse(await readFile(await download.path(),'utf8'));
    await click('#fileDialog .close');
    return book;
  }
  async function move(until){
    if(phone){
      const box=await loc('#stick').boundingBox();
      await send('touchStart',{x:box.x+box.width/2,y:box.y+box.height/2-38});
    }else await page.keyboard.down('w');
    try{await until()}
    finally{
      if(phone)await send('touchEnd');else await page.keyboard.up('w');
    }
    await settle();
  }
  try{
    await page.goto(server.url+'#draw');
    await ready();
    await loc('#inkDialog[open]').waitFor();
    const box=await loc('#pad').boundingBox();
    const arc=[[.13,.71],[.20,.46],[.35,.29],[.55,.27],[.66,.44],[.75,.59],[.86,.52]];
    for(const [i,[u,v]] of arc.entries()){
      const x=box.x+box.width*u,y=box.y+box.height*v;
      if(phone)await send(i?'touchMove':'touchStart',{x,y});
      else{await page.mouse.move(x,y);if(i===0)await page.mouse.down()}
    }
    if(phone)await send('touchEnd');else await page.mouse.up();
    await loc('#retrace:enabled').waitFor();
    await click('#useInk');
    await loc('#openInk[aria-pressed=true]').waitFor();
    await checkControls();
    const sketch=await saveJSON();
    assert.equal(sketch.recipe.form,'sketch');
    assert.ok(sketch.recipe.ink.length>=4);
    assert.equal(sketch.revision,1);
    await compare('draw');
    await click('#walk');
    const start=(await frame()).state.uniforms.eye;
    await move(()=>page.waitForFunction(start=>{
      const gl=document.querySelector('#scene').getContext('webgl2');
      const p=gl.getParameter(gl.CURRENT_PROGRAM),eye=gl.getUniform(p,gl.getUniformLocation(p,'eye'));
      return Math.hypot(eye[0]-start[0],eye[2]-start[2])>.85;
    },start));
    await compare('walk');
    await click('#indoors');await click('[data-porch=west]');
    await loc('#stage[data-door=closed]').waitFor();
    const {eye,forwardV,lens}=(await frame()).state.uniforms;
    const {x,y,width,height}=await loc('#scene').boundingBox();
    const cam=camera(eye,eye.map((v,i)=>v+forwardV[i]),width,height,2*Math.atan(lens[1]));
    const room=materialize(sketch).props.rooms.find(r=>r.key==='west');
    const knob=knobTarget(room,0,cam,width,height);
    assert.ok(knob,'knob outside view');
    await change('realistic');
    if(phone)await page.touchscreen.tap(x+knob.x,y+knob.y);
    else await page.mouse.click(x+knob.x,y+knob.y);
    await loc('#stage[data-door=open]').waitFor();
    await move(()=>loc('#stage[data-room=west]').waitFor());
    await change('lowpoly');
    await compare('atelier');
    if(!phone){
      // Lose GPU resources while standing indoors in the detailed mode.
      await change('realistic');
      const before=(await frame()).state;
      const lost=await page.evaluate(async()=>{
        const canvas=document.querySelector('#scene');
        const ext=canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
        if(!ext)return false;
        const event=new Promise(r=>canvas.addEventListener('webglcontextlost',()=>r(),{once:true}));
        ext.loseContext();await event;
        await new Promise(requestAnimationFrame);
        ext.restoreContext();
        return true;
      });
      if(lost){
        await loc('#loading').waitFor({state:'hidden'});
        assert.deepEqual((await frame()).state,before);
        assert.equal(await loc('#realistic').getAttribute('aria-pressed'),'true');
        console.log(label,'WebGL context restore inside atelier OK');
      }else console.log(label,'WebGL context loss extension unavailable');
      await change('lowpoly');
    }
    const look=(await frame()).state.uniforms.forwardV;
    if(phone){
      await send('touchStart',{x:x+width/2,y:y+height/2});
      await send('touchMove',{x:x+width/2+35,y:y+height/2-25});
      await send('touchEnd');
    }else{
      await page.mouse.move(x+width/2,y+height/2);
      await page.mouse.wheel(62,47);
    }
    assert.notDeepEqual((await frame()).state.uniforms.forwardV,look,'could not look around inside');
    await click('#tour');await click('[data-go=hill]');
    await change('realistic');
    await loc('#stage.tour').waitFor();
    await click('#stay');
    await loc('#walk[aria-pressed=true]').waitFor();
    assert.deepEqual(await saveJSON(),sketch);
    assert.deepEqual(await saved(),legacy,'#draw overwrote normal autosave');
    await page.goto(server.url+'?walk#demo=walk');
    await ready();
    await loc('#walk[aria-pressed=true]').waitFor();
    await checkControls();
    await compare('coast');
    if(!phone){
      await click('#freeze'); // resume wind, waves and the mill
      let prev=(await frame()).state.uniforms;
      await page.keyboard.down('w');
      try{
        for(const mode of ['realistic','lowpoly']){
          await change(mode);
          const next=(await frame()).state.uniforms;
          assert.ok(next.tm>prev.tm,'animation clock stopped or reset');
          assert.deepEqual(next.forwardV,prev.forwardV);
          assert.deepEqual(next.sun,prev.sun);
          assert.ok(next.eye[0]<prev.eye[0]&&next.eye[2]<prev.eye[2],'forward motion interrupted');
          prev=next;
        }
      }finally{await page.keyboard.up('w')}
      await change('realistic');
      const [photo]=await Promise.all([page.waitForEvent('download'),click('#snap')]);
      const png=await readFile(await photo.path());
      assert.equal(png.readUInt32BE(0),0x89504e47);
      assert.ok(png.length>10000);
      console.log(label,'live walking, continuous animation and Realistic PNG export OK');
    }
    assert.deepEqual(await saved(),legacy,'walk preview overwrote normal autosave');
    await page.goto(server.url+'?porch#demo=house');
    await ready();
    await loc('#stage[data-door=closed]').waitFor();
    await click('#seasons [data-value=winter]');
    await loc('#hour').press('End');
    assert.equal(await loc('#hourOut').textContent(),'23:45');
    await compare('winter-porch');
    assert.deepEqual(await saved(),legacy,'#demo overwrote normal autosave');
    await page.goto(server.url+'?normal');
    await ready();
    assert.deepEqual(await saveJSON(),legacy);
    const initial=(await frame()).state.uniforms;
    await loc('#words').pressSequentially('wasde');
    await loc('#words').press('ArrowLeft');
    assert.deepEqual((await frame()).state.uniforms,initial,'typing triggered movement');
    await loc('#words').fill('秋、朝、青い屋根');
    await compare('input');
    await click('#ask button');
    assert.equal((await saved()).recipe.season,'autumn');
    assert.equal((await saved()).recipe.hour,9);
    await click('[data-tab=notes]');
    assert.match(await loc('#n-sketch').innerText(),/結び中/);
    await loc('#target').selectOption('0');
    await loc('#memo').fill('ナギの枝でスケッチ');
    await change('realistic');
    assert.equal(await loc('#memo').inputValue(),'ナギの枝でスケッチ');
    await click('#tie');
    const notes=(await saved()).notes;
    assert.equal(notes[1].target.object,'nagi');
    await click('[data-tab=places]');await click('#groves [data-value=new]');
    await click('[data-tab=notes]');
    const mark=loc('#n-'+notes[1].id+' small');
    assert.match(await mark.innerText(),/保留/);
    await change('lowpoly');
    assert.match(await mark.innerText(),/保留/);
    await click('#undo');assert.equal(await mark.innerText(),'結び中');
    await click('#redo');assert.match(await mark.innerText(),/保留/);
    await click('[data-tab=places]');await click('#groves [data-value=birch]');
    await click('[data-tab=notes]');assert.equal(await mark.innerText(),'結び中');
    assert.deepEqual((await saved()).notes,notes);
    await click('[data-tab=code]');await click('#paint');await click('#preview');
    await loc('#diff button').waitFor();
    await compare('edit');
    await click('#diff button');
    const edited=await saved();
    assert.equal(edited.ops.length,1);
    assert.deepEqual(edited.notes,notes);
    assert.deepEqual(edited.crafts,legacy.crafts);
    await change('realistic');
    assert.deepEqual(await saveJSON(),edited);
    await page.reload();await ready();
    assert.deepEqual(await saved(),edited);
    await click('#file');
    const [chooser]=await Promise.all([page.waitForEvent('filechooser'),click('#load')]);
    await chooser.setFiles({name:'desk.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))});
    await loc('#fileDialog').waitFor({state:'hidden'});
    assert.deepEqual(await saved(),{...legacy,revision:edited.revision+1});
    await change('realistic');await click('#undo');
    assert.deepEqual(await saved(),{...edited,revision:edited.revision+2});
    if(phone){
      for(const [width,height] of [[320,568],[375,400],[375,667],[440,320],[460,320],[480,320],[568,320],[844,390]]){
        await page.setViewportSize({width,height});
        await settle();
        await click('#orbit');
        await checkControls();
        await click('#tour');
        await click('[data-go=garden]');
        await checkControls();
        await click('#stay');
        await checkControls();
      }
      console.log(label,'portrait and landscape views, routes, stick and input OK');
    }
    assert.deepEqual(errors,[]);
    console.log(label,'legacy save, JSON, notes, held/reattached, preview/apply, undo/redo OK');
  }catch(e){
    console.error(label,errors,await loc('#loading').textContent(),await loc('#toast').textContent());
    await capture('failure');
    throw e;
  }finally{await ctx.close()}
}
