import {roomNames} from '../lib/rooms.mjs';
import {buildInterior} from '../lib/interior.mjs';
import {drawingControls} from './drawing.mjs';
import {searchControls,workshopControls} from './workshop.mjs';
import {readWishes} from '../lib/search.mjs';
import {keys,names,siteNames,display,describe,readWords,limits} from '../lib/recipe.mjs';
import {deskExample,workshops,blank,materialize,propose,preview,bytes,observe,checkBook} from '../lib/world.mjs';
import {tintLittle} from '../lib/little.mjs';
import {Painter} from './render.mjs';
import {Explorer} from './explore.mjs';
import {icon,icons} from './icons.mjs';

const $=id=>document.getElementById(id);
const all=query=>Array.from(document.querySelectorAll(query));
const canvas=$('scene'),panel=document.querySelector('aside');
const node=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el};
function button(text,press,symbol='',cls=''){
  const b=node('button',text);
  if(symbol)b.prepend(icon(symbol));
  b.className=cls;b.onclick=press;return b;
}
const fmt=n=>Math.round(n).toLocaleString('en-US');
const option=(el,label,on)=>{el.classList.toggle('on',on);el.setAttribute('aria-pressed',String(on));if(label)el.setAttribute('aria-label',label)};
const viewSite=(site)=>{explorer.focus(site);$('routes').hidden=true};
const storageKey='4der.worldseed.v1';
const params=new URLSearchParams(location.hash.slice(1));
const token=location.hostname==='127.0.0.1'?params.get('partner'):null;
window.addEventListener('hashchange',()=>location.reload());
const deskMode=params.get('demo')==='desk'&&!token;
const drawMode=params.has('draw')&&!token&&!deskMode;
const houseMode=params.get('demo')==='house'&&!token&&!drawMode;
const walkMode=params.get('demo')==='walk'&&!token&&!drawMode;
const shared=params.get('island')||deskMode||drawMode||houseMode||walkMode;
if(token)history.replaceState(null,'',location.pathname);
const undo=[],redo=[];
let works,showSearch,world,painter,explorer,active='world',busy=false,stopped=matchMedia('(prefers-reduced-motion: reduce)').matches;
let dirty=true,pinCache=[],mapBase,pending,toastTimer,chosen=0,selectedTarget=null,editing=null,auto=true,codeDraft=false;
let previewHour=null,elapsed=0,baseTime=0,lastBuild=0;
function toast(message,long=false){
  $('toast').textContent=message;$('toast').hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').hidden=true,long?6400:3400);
}
function error(e){toast(e.message||String(e),true)}
function persist(){
  if(token||shared||!auto)return;
  try{localStorage.setItem(storageKey,JSON.stringify(world.book))}catch{auto=false;toast('自動保存できません。JSON で保存してください。')}
}
function updateStatus(){
  $('status').textContent=token?'● Partner 接続':shared?'共有の島・一時編集':auto?'この端末に自動保存':'一時編集';
  $('saved').textContent=token||shared||!auto?'一時的な編集です。続きは JSON で保存してください。':'このブラウザに自動保存中です。別の端末には JSON を持っていけます。';
}
async function request(patch){
  const r=await fetch(patch?'/apply':'/state',{
    method:patch?'POST':'GET',cache:'no-store',redirect:'error',
    headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json'},
    body:patch?JSON.stringify(patch):undefined,signal:AbortSignal.timeout(6000)
  });
  const v=await r.json();
  if(!r.ok)throw Error(v.error);
  return v;
}
async function poll(){
  if(busy||document.hidden)return;
  try{
    const latest=await request();
    updateStatus();
    if(busy||world.book.revision>=latest.revision)return;
    const w=materialize({...latest,notes:world.book.notes},world,world.detail);
    undo.length=redo.length=0;
    install(w);toast('Partner から島の変更が届きました　v'+latest.revision);
  }catch{ $('status').textContent='Partner 再接続中' }
}
function upload(w,realistic=painter.realistic){
  for(const [name,mesh] of Object.entries(w.uploads)){
    if(name==='ground')painter.terrain(mesh);else painter.set(name,mesh);
  }
  painter.setStyle(realistic,w);
}
function install(w){
  const old=world;
  if(old)$('toast').hidden=true;
  upload(w);
  // WebGL now owns vertex data. Drop CPU buffers and superseded level of detail.
  if(Object.keys(w.uploads).length)lastBuild=w.generation;
  w.uploads={};world=w;
  explorer.attach(w);
  if(old?.island!==w.island)mapBase=null;
  dirty=true;previewHour=null;
  if(!old||old.book!==w.book)persist();
  pending=null;$('diff').hidden=true;
  sync();
}
async function commit(w,patch,historyMode='push'){
  if(busy)throw Error('反映中です。少し待ってからお試しください');
  busy=true;
  try{
    const old=world.book;
    if(token){
      if(patch){
        const response=await request(patch);
        w.book=checkBook({...response,notes:w.book.notes});
      }else w.book.revision=old.revision;
    }
    if(historyMode==='push'){undo.push(old);redo.length=0}
    if(historyMode==='undo'){undo.pop();redo.push(old)}
    if(historyMode==='redo'){redo.pop();undo.push(old)}
    if(undo.length>40)undo.shift();
    install(w);
  }finally{busy=false}
}
async function set(values,options={}){
  try{
    const patch={base:world.book.revision,set:values};
    const same=Object.entries(values).every(([k,v])=>world.book.recipe[k]===v);
    if(!same){
      const w=materialize(propose(world.book,patch),world,world.detail);
      await commit(w,patch);
    }else{previewHour=null;dirty=true}
    if(options.visit)explorer.tour(options.visit);
    else if(options.site)explorer.focus(options.site);
    else if(options.home)explorer.home();
    const held=world.marks.filter(m=>!m.point).length;
    if(options.words||held)toast((options.words?'読取結果　'+(describe(values)||'散歩'):'')+(held?'　保留のしおり '+held+' 件':''));
  }catch(e){previewHour=null;sync();dirty=true;error(e)}
}
async function restore(book,mode='push'){
  try{
    const copy=checkBook(book);
    copy.revision=world.book.revision+1;
    const patch={base:world.book.revision,clearOps:true,set:copy.recipe,ops:copy.ops,crafts:Object.fromEntries(workshops.map(k=>[k,copy.crafts[k]??null]))};
    const w=materialize(copy,world,world.detail);
    await commit(w,patch,mode);
    if(mode==='push')explorer.home();
    return true;
  }catch(e){error(e);return false}
}
function slider(k,v){
  const el=$(k),num=Number(v);
  $(k+'Out').textContent=display(k,num);
  if(k!=='hour'){
    const pc=100*(num-el.min)/(el.max-el.min);
    el.style.setProperty('--paint','linear-gradient(to right,#287965 '+pc+'%,#dee6e1 '+pc+'%)');
  }
}
const groups={form:'forms',season:'seasons',landmark:'landmarks',roof:'roofs',extra:'extras',grove:'groves'};
function setupControls(){
  icons();
  // The view is deliberately outside the book, history, link and Partner patch.
  // Don't call install/sync here: they also reset pending edits and slider previews.
  for(const id of ['lowpoly','realistic'])$(id).onclick=()=>{
    const realistic=id==='realistic';
    if(!world||painter.realistic===realistic)return;
    try{
      painter.setStyle(realistic,world);
      option($('lowpoly'),null,!realistic);
      option($('realistic'),null,realistic);
      syncMetrics();dirty=true;
    }catch(e){error(e)}
  };
  for(const [k,id] of Object.entries(groups)){
    for(const [v,text] of Object.entries(names[k])){
      if(k==='form'&&v==='sketch')continue;
      const b=button(text,()=>set({[k]:v},{site:k==='grove'?'garden':null,home:k==='form'||k==='extra'}));
      b.dataset.value=v;
      if(k==='form'){
        b.replaceChildren(node('span',text),icon('check'));
        b.style.backgroundImage='url("assets/'+v+'.webp")';
      }else if(k==='season'){
        const index=Object.keys(names.season).indexOf(v);
        b.prepend(icon(['spring','sun','leaf','snow'][index]));
        b.style.setProperty('--symbol',['#d86c8d','#d39016','#c06324','#3681ac'][index]);
      }else if(k==='roof'){
        const swatch=node('i');swatch.style.cssText='width:12px;height:12px;border-radius:50%;background:'+({clay:'#d76440',blue:'#4b92b6',wood:'#9f7750'})[v];
        b.prepend(swatch);
      }
      $(id).append(b);
    }
  }
  all('[data-view]').forEach(b=>b.onclick=()=>viewSite(b.dataset.view));
  for(const k of Object.keys(siteNames))$('visit').append(button(siteNames[k],()=>viewSite(k),'pin'));
  for(const k of ['hour','density','relief']){
    $(k).oninput=e=>{
      slider(k,e.target.value);
      if(k==='hour'){previewHour=+e.target.value;dirty=true}
    };
    $(k).onchange=e=>set({[k]:+e.target.value});
  }
  $('shuffle').onclick=()=>set({seed:Math.floor(Math.random()*10000000)},{home:true});
  $('reseed').onclick=()=>{
    if(!$('seed').value)return toast('種の番号を入力してください');
    set({seed:+$('seed').value},{home:true});
  };
  $('seed').onkeydown=e=>{if(e.key==='Enter')$('reseed').click()};
  $('undo').onclick=()=>undo.length&&restore(undo.at(-1),'undo');
  $('redo').onclick=()=>redo.length&&restore(redo.at(-1),'redo');
  $('startOver').onclick=async()=>{
    if(await restore({...blank(),notes:world.book.notes}))toast('最初の島に戻りました。しおりは残しています。');
  };
  $('help').onclick=()=>$('guide').showModal();
  $('file').onclick=()=>{$('fileMsg').textContent='';$('fileDialog').showModal()};
  for(const b of all('.close'))b.onclick=()=>b.closest('dialog').close();
  $('toggle').onclick=()=>{panel.hidden=!panel.hidden;dirty=true};
  for(const b of all('[data-tab]'))b.onclick=()=>tab(b.dataset.tab);
  $('orbit').onclick=$('resetView').onclick=()=>explorer.home();
  $('walk').onclick=()=>explorer.walk(explorer.site||'port');
  $('tour').onclick=()=>{$('routes').hidden=!$('routes').hidden};
  for(const b of all('[data-go]'))b.onclick=()=>explorer.tour(b.dataset.go);
  $('stay').onclick=()=>explorer.disembark();
  $('near').onclick=()=>explorer.zoom(.8);$('far').onclick=()=>explorer.zoom(1.25);
  $('stats').onclick=()=>tab('code');
  $('freeze').onclick=()=>{stopped=!stopped;syncMotion()};
  for(const s of ['海辺の村と静かな庭','雪の岬に天文台','空にクジラを']){
    $('suggestions').append(button(s,()=>{$('words').value=s;$('ask').requestSubmit()}));
  }
  $('ask').onsubmit=e=>{
    e.preventDefault();
    try{
      const input=$('words').value,wishes=readWishes(input);
      let parsed;
      try{parsed=readWords(input)}catch(e){
        if(!wishes.length||!e.message.startsWith('対応する'))throw e;
        parsed={set:{}};
      }
      const {set:changes,visit}=parsed;
      if(wishes.length>3)throw Error('場所の希望は三つまでにしてください');
      if(wishes.length)showSearch(wishes,changes,true);
      else set(changes,{visit,home:!!changes.form||!!changes.extra,words:true});
      $('words').value='';$('words').blur();
    }catch(e){error(e)}
  };
  $('stick').onpointerdown=e=>{$('stick').setPointerCapture(e.pointerId);joystick(e)};
  $('stick').onpointermove=e=>{if($('stick').hasPointerCapture(e.pointerId))joystick(e)};
  $('stick').onlostpointercapture=()=>{explorer.stick=[0,0];$('stick').firstChild.style.transform=''};
  function joystick(e){
    const r=$('stick').getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
    const length=Math.max(35,Math.hypot(x,y));
    explorer.stick=[x/length,y/length];
    $('stick').firstChild.style.transform='translate('+x/length*34+'px,'+y/length*34+'px)';
  }
  roomControls();noteControls();fileControls();codeControls();
}
function roomControls(){
  const dlg=$('roomDialog');
  const places={west:'村の西',east:'村の東',north:'村の北',mill:'丘の風車',beacon:'丘の灯台',observatory:'丘の天文台'};
  function open(key){
    const r=world.props.rooms.find(v=>v.key===key);
    dlg.close();
    if(!r)return toast('建物が変わりました。もう一度選んでください。');
    explorer.visit.porch(r);
    canvas.focus({preventScroll:true});
  }
  $('indoors').onclick=()=>{
    const list=$('roomList');list.replaceChildren();
    for(const key of ['west','east','north',world.book.recipe.landmark]){
      const label=node('span',roomNames[key]);
      label.prepend(node('small',places[key]));
      const go=button('',()=>open(key),'door');
      go.dataset.porch=key;
      go.disabled=!world.props.rooms.some(v=>v.key===key);
      go.append(label,go.disabled?node('small','利用不可'):icon('arrow'));
      list.append(go);
    }
    $('roomWarning').hidden=world.props.rooms.length===4;
    dlg.showModal();
  };
  explorer.blocked=()=>toast('扉から少し離れて、もう一度ノブに触れてください。');
}
const coarse=matchMedia('(pointer: coarse)');
function syncVisit(){
  const v=explorer.visit,stage=$('stage');
  const key=v.inside?v.room.key:'';
  if(key!==stage.dataset.room)stage.dataset.room=key;
  if(v.state!==stage.dataset.door)stage.dataset.door=v.state;
  $('map').hidden=explorer.mode==='orbit'||v.inside;
  const hint=$('doorHint');
  let message='';
  if(v.near&&!v.moving){
    const target=v.target,touch=coarse.matches;
    hint.classList.toggle('high',!!target&&target.y+target.size>canvas.clientHeight-85);
    if(v.open){
      if(Math.cos(explorer.yaw-v.room.yaw)>.9)message=touch?'スティックで前へ':'W・↑ で前へ';
    }else if(v.reach>.95&&Math.cos(explorer.yaw-v.room.yaw)>.7&&
             (!target||target.y>canvas.clientHeight-45)){
      message='少し下がってノブを見る';
    }else if(target){
      message=touch?'ノブをタップ':'ノブをクリック  ·  E';
    }
  }
  if(hint.textContent!==message)hint.textContent=message;
}
function tab(name){
  active=name;panel.hidden=false;
  for(const b of all('[data-tab]')){
    option(b,null,b.dataset.tab===active);$(b.dataset.tab).hidden=b.dataset.tab!==active;
  }
  $('scroll').scrollTop=0;
  dirty=true;
}
function syncMotion(){
  $('freeze').replaceChildren(icon(stopped?'play':'pause'));
  $('freeze').title=stopped?'動きを再生':'動きを停止';
  $('freeze').setAttribute('aria-label',$('freeze').title);
  dirty=true;
}
function updateView(){
  const {mode,site}=explorer, orbit=mode==='orbit';
  if(mode==='walk')$('toast').hidden=true;
  for(const k of ['orbit','walk','tour'])option($(k),null,k===mode);
  $('stage').classList.toggle('tour',mode==='tour');
  $('routes').hidden=true;$('travel').hidden=mode!=='tour';
  $('routeName').textContent='港 → '+siteNames[site];
  $('stick').hidden=mode!=='walk';$('zoom').hidden=!orbit;$('dock').hidden=!orbit||!!site;
  syncVisit();
  $('hint').textContent=orbit?'横で回転　·　縦でズーム':'二本指で見回す　·　WASD で移動';
  if(mode==='tour')$('hint').textContent='スクロールかドラッグで自由歩行へ';
  dirty=true;
}
function sync(){
  const r=world.book.recipe;
  $('title').textContent=names.landmark[r.landmark]+'の'+names.form[r.form];
  $('stats').textContent='SEED  '+r.seed;
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
  $('seed').value=r.seed;
  option($('openInk'),null,r.form==='sketch');
  $('openInk').querySelector('span').textContent=r.form==='sketch'?'手描きの島を描き直す':'ひと筆で島を描く';
  for(const [k,id] of Object.entries(groups))for(const b of $(id).children)option(b,null,b.dataset.value===r[k]);
  for(const k of ['hour','density','relief']){$(k).value=r[k];slider(k,r[k])}
  works.sync();syncNotes();syncCode();updateStatus();syncMotion();pins();
}

function pins(){
  pinCache=[];
  $('pins').replaceChildren();
  for(const [key,p] of Object.entries(world.island.sites)){
    const label=key==='hill'?names.landmark[world.book.recipe.landmark]:siteNames[key];
    const b=button('',()=>viewSite(key),'','pin');
    b.append(node('span',label));b.setAttribute('aria-label',label+'に近づく');
    $('pins').append(b);
    const x=p.x,y=p.y+({port:1.25,hill:1,village:1,garden:.5}[key]),z=p.z+({port:4,hill:3,village:1,garden:2}[key]);
    pinCache.push({b,p:[x,y,z],site:key});
  }
  const groups=new Map();
  world.marks.forEach((m,i)=>{
    if(!m.point)return;
    const b=button('',()=>{tab('notes');$('n-'+m.id).scrollIntoView({block:'nearest'})},m.done?'check':'bookmark',m.done?'flag done':'flag');
    b.title=m.text;b.setAttribute('aria-label','しおり '+(i+1));
    $('pins').append(b);
    const k=JSON.stringify(m.point),offset=groups.get(k)??0;
    groups.set(k,offset+1);pinCache.push({b,p:m.point,offset,object:m.target.object});
  });
}
// Preserve the actual object and its shape across changes to the list of works.
function selectNoteTarget(index){
  const target=world.locations[index]?.target;
  chosen=target?index:-1;
  selectedTarget=target||null;
  const select=$('target');
  if(!target&&!select.querySelector('option[value="-1"]')){
    const prompt=new Option('結ぶ場所を選び直してください',-1);
    prompt.disabled=true;select.prepend(prompt);
  }
  select.value=chosen;
  $('tie').disabled=$('look').disabled=chosen<0;
  $('tie').textContent=!editing?'結ぶ':chosen<0||!world.marks.find(m=>m.id===editing)?.point?'結び直す':'更新する';
}
function syncNotes(){
  const select=$('target');
  select.replaceChildren();
  world.locations.forEach((l,i)=>{
    const o=new Option(l.name,i);o.disabled=!l.target;select.add(o);
  });
  const lost=editing&&!world.marks.some(m=>m.id===editing);
  if(lost)editing=null;
  const same=selectedTarget?world.locations.findIndex(l=>l.target&&
    ['space','object','part','shape','version','u'].every(k=>l.target[k]===selectedTarget[k])):chosen;
  selectNoteTarget(lost?-1:same);
  $('list').replaceChildren();
  if(!world.marks.length)$('list').append(node('p','まだしおりはありません。枝に結んでから「別の島へ」を試してみてください。'));
  world.marks.forEach((m,i)=>{
    const n=node('article'),row=node('div'),links=node('div'),text=node('p',m.text);
    n.id='n-'+m.id;n.classList.toggle('done',m.done);
    const index=world.locations.findIndex(l=>l.target?.object===m.target.object&&l.target?.part===m.target.part);
    const label=world.locations[index]?.name??'別の部位';
    row.className='heading';links.className='row';
    row.append(node('b',label),node('small',m.point?(m.done?'完了':'結び中'):'保留 ・ '+({missing:'対象なし',ambiguous:'重複',shape:'形が変化',version:'版が違う'})[m.status]));
    if(m.point&&index>=0)links.append(button('見に行く',()=>viewNote(index),'','link'));
    links.append(button('編集',()=>{
      editing=m.id;$('memo').value=m.text;
      selectNoteTarget(m.point?index:-1);
      $('memo').focus();
    },'','link'));
    links.append(button(m.done?'再開':'完了',()=>changeNotes(notes=>{notes[i].done=!notes[i].done}),'','link'));
    links.append(button('外す',()=>changeNotes(notes=>notes.splice(i,1)),'','link'));
    n.append(row,text,links);$('list').append(n);
  });
}
async function changeNotes(fn){
  const book=structuredClone(world.book);fn(book.notes);
  if(!token)book.revision++;
  try{
    await commit(materialize(book,world,world.detail),null);
    return true;
  }catch(e){error(e);return false}
}
function viewNote(i){
  const l=world.locations[i];if(l.craft)works.focus(l.site);else viewSite(l.site);
}
function noteControls(){
  $('target').onchange=()=>{selectNoteTarget(+$('target').value);if(chosen>=0)viewNote(chosen)};
  $('look').onclick=()=>viewNote(chosen);
  $('tie').onclick=async()=>{
    const text=$('memo').value.trim(),target=world.locations[chosen]?.target;
    if(!text){toast('しおりに書く内容を入力してください');$('memo').focus();return}
    if(!target)return toast('結ぶ場所を選び直してください');
    const ok=await changeNotes(notes=>{
      const n=notes.find(m=>m.id===editing);
      if(n)Object.assign(n,{text,target});
      else notes.push({id:crypto.randomUUID(),text,target,done:false});
    });
    if(ok){editing=null;$('memo').value='';selectNoteTarget(chosen);if(chosen>=0)viewNote(chosen);toast('しおりを結びました')}
  };
}

async function copy(value){
  try{await navigator.clipboard.writeText(value);return true}catch{
    const t=node('textarea');t.value=value;t.style.cssText='position:fixed;top:0;opacity:.01';
    (document.querySelector('dialog[open]')||document.body).append(t);t.select();
    const copied=document.execCommand('copy');t.remove();return copied;
  }
}
function download(name,data,type='application/json'){
  const link=node('a');const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  link.href=url;link.download='worldseed-'+world.book.recipe.seed+'.'+name;
  link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function fileControls(){
  $('share').onclick=async()=>{
    const root=['127.0.0.1','localhost','[::1]'].includes(location.hostname)?'https://yo4e.github.io/4der-worldseed/':location.href.split('#')[0];
    const url=root+'#island='+encodeURIComponent(JSON.stringify(world.book.recipe));
    $('fileMsg').style.overflowWrap='anywhere';
    $('fileMsg').textContent=await copy(url)?'リンクをコピーしました。':url;
  };
  $('sample').onclick=async()=>{
    const demo=deskExample();
    const existing=world.book.notes;
    if(existing.some(n=>n.id==='sketch'))demo.notes[0].id=crypto.randomUUID();
    demo.notes.push(...existing);
    $('fileDialog').close();
    if(await restore(demo)){tab('notes');if(!$('memo').value)selectNoteTarget(7);works.focus('port')}
  };
  $('download').onclick=()=>download('json',JSON.stringify(world.book,null,2));
  $('exportLL').onclick=()=>download('ll',world.source,'text/plain');
  $('snap').onclick=$('png').onclick=()=>canvas.toBlob(blob=>{if(blob)download('png',blob);else toast('画像を作れませんでした')});
  $('load').onclick=()=>$('upload').click();
  $('upload').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';
    if(!f)return;
    try{
      if(f.size>512*1024)throw Error('512 KiB 以下の JSON ファイルを選んでください');
      const b=checkBook(JSON.parse(await f.text()));
      $('fileDialog').close();
      if(await restore(b))toast('保存した島を読み込みました');
    }catch(e){$('fileMsg').textContent=e.message}
  };
}

function showPatch(patch){
  $('patch').value=JSON.stringify(patch,null,2);codeDraft=true;
  pending=null;$('diff').hidden=true;
}
const example=()=>({base:world.book.revision,set:{hour:21,season:'autumn',extra:'orrery'}});
function syncCode(){
  const {book}=world;
  $('revision').textContent='v'+book.revision;
  $('clearOps').hidden=!book.ops.length;
  if(!codeDraft)$('patch').value=JSON.stringify(example(),null,2);
  syncMetrics();
}
function syncMetrics(){
  const {book,props,island}=world;
  $('metrics').replaceChildren();
  const rows=[
    ['設定の UTF-8',fmt(bytes(book.recipe))+' B'],['建物・空の Little L',fmt(bytes(world.source))+' B'],
    ['島の記録（しおり込み）',fmt(bytes(book))+' B'],['樹木',fmt(world.flora.count+3)+' 本'],
    ['三角形',fmt(painter.triangles)],['有効な頂点データ',fmt(painter.triangles*60)+' B'],
    ['展開中の室内',explorer.visit.room?.name??'なし'],['直近の生成処理',lastBuild.toFixed(1)+' ms'],['庭の描画',world.detail?'近景':'通常'],
    ['丘から海への地形視線',island.stats.seaView?'あり':'未確認'],['盛土した経路',island.stats.filled.length+' 本']
  ];
  for(const [k,v] of rows)$('metrics').append(node('dt',k),node('dd',v));
  $('warning').textContent=[...props.warnings,'時間は再計算した層の CPU 処理です。頂点データは GPU 全体の使用量を含みません。'].join('。');
}
function codeControls(){
  $('copyState').onclick=async()=>{
    const data={state:observe(world.book),values:names,ranges:limits,sites:world.island.sites};
    const intro='Worldseed（4der向け実験プロトタイプ）の島を編集してください。返答は {"base":現在のrevision,"set":変更する設定だけ,"ops":Little L 1 の追加操作配列} 形式のJSON一件のみ。setとopsは片方だけでも可。valuesの英語キーを使い、rangesの範囲内に。手描きの島にするにはsetにform:"sketch"とink:[[x,z],...]を同時に渡す。2〜24点、連続重複なし、各軸の最小と最大の和は±1以内、長辺68、各座標は-34〜34の整数。任意のcraftsは {port|garden|village|hill:Little L のローカルな形やgroup文の文字列}、1地点8,000 UTF-8 B以内、指定された場所だけを上書き、nullで削除。def、設定、edit不可。opsは島の建物と空のLittle L層への変更で、既存操作の後に追加。地形を変えると場所は自動で移ります。日本語の見出しを値には使わないでください。';
    toast(await copy(intro+'\n'+JSON.stringify(data))?'AI 用の説明と状態をコピーしました。しおりは含みません。':'コピーできませんでした');
  };
  $('copyLL').onclick=async()=>toast(await copy(world.source)?'Little L をコピーしました':'コピーできませんでした');
  $('dusk').onclick=()=>showPatch(example());
  $('paint').onclick=()=>{
    try{showPatch(tintLittle(world.source,'village/west/door','#3adbf3',world.book.revision))}
    catch(e){error(e)}
  };
  $('clearOps').onclick=()=>showPatch({base:world.book.revision,clearOps:true});
  $('patch').oninput=()=>{pending=null;codeDraft=true;$('diff').hidden=true};
  $('preview').onclick=()=>{
    const box=$('diff');box.replaceChildren();box.hidden=false;
    try{
      const patch=JSON.parse($('patch').value);
      const {next,impact,diff}=preview(world,patch);
      pending={next,patch,current:world};
      const held=impact.filter(i=>i.change==='held').length;
      const desc=describe(patch.set||{});
      const apply=button('この変更を反映',async()=>{
        if(!pending||pending.current!==world)return toast('最新の状態で検査し直してください');
        try{
          await commit(next,patch);codeDraft=false;syncCode();
          toast('変更を反映しました　v'+world.book.revision);
        }catch(e){error(e)}
      },'check','primary wide');
      box.append(node('h3',desc||'建物レイヤーを変更'),node('p','Little L 展開後　変更 '+diff.changed.length+' ・ 追加 '+diff.added.length+' ・ 削除 '+diff.removed.length+' ／ 保留のしおり '+held+'件'));
      if(impact.length){
        const outcomes=node('div');
        outcomes.className='outcomes';
        impact.forEach(({change,distance},i)=>{
          const target=world.book.notes[i].target;
          const place=[...world.locations,...next.locations].find(l=>l.target?.object===target.object&&l.target?.part===target.part);
          const action=change==='moved'?distance.toFixed(2)+' m 移動':({held:'保留',restored:'復帰',kept:'そのまま'})[change];
          outcomes.append(node('div',(i+1)+'　'+(place?.name??'別の部位')+'　'+action));
        });
        box.append(outcomes);
      }
      const ids=[...diff.changed,...diff.added,...diff.removed];
      if(ids.length)box.append(node('code',ids.slice(0,5).join(' / ')+(ids.length>5?' …':'')));
      box.append(apply);
    }catch(e){pending=null;box.append(node('p',e.message))}
    box.scrollIntoView({block:'nearest'});
  };
}

function drawMap(cam){
  const m=$('map'),g=m.getContext('2d');
  const xy=x=>144+x*2.26;
  if(!mapBase){
    g.fillStyle='#326786';g.fillRect(0,0,288,288);
    const i=world.island;
    for(let z=-64;z<64;z++)for(let x=-64;x<64;x++){
      const y=i.height(x,z);
      if(y<=0)continue;
      g.fillStyle=y<1?'#efd397':y<5?'#85b577':'#487c58';
      g.fillRect(xy(x),xy(z),3,3);
    }
    g.lineWidth=4;g.strokeStyle='#fdf0b6';
    for(const path of Object.values(i.routes)){
      g.beginPath();for(const [x,,z] of path)g.lineTo(xy(x),xy(z));g.stroke();
    }
    for(const {x,z} of Object.values(i.sites)){
      g.beginPath();g.arc(xy(x),xy(z),7,0,7);g.fillStyle='#153539';g.fill();g.lineWidth=2;g.stroke();
    }
    mapBase=g.getImageData(0,0,288,288);
  }
  g.putImageData(mapBase,0,0);
  g.save();g.translate(xy(cam.eye[0]),xy(cam.eye[2]));g.rotate(Math.atan2(cam.forwardV[0],-cam.forwardV[2]));
  g.fillStyle='#e9592e';g.strokeStyle='white';g.lineWidth=4;
  g.beginPath();g.moveTo(0,-18);g.lineTo(13,12);g.lineTo(0,7);g.lineTo(-13,12);g.closePath();g.stroke();g.fill();
  g.restore();
}
function frame(now){
  if(document.hidden||painter.gl.isContextLost()){baseTime=now;requestAnimationFrame(frame);return}
  const dt=Math.min((now-baseTime)/1000,.1);
  // Capped redraw while idle. Frozen stills render only on camera, input or size changes.
  const travel=explorer.visit.moving||explorer.mode==='tour'||explorer.keys.size||explorer.stick.some(Boolean);
  if(!dirty&&!travel&&(stopped||dt<1/32)){requestAnimationFrame(frame);return}
  baseTime=now;dirty=false;
  if(!stopped)elapsed+=dt;
  const cam=explorer.frame(dt);
  syncVisit();
  const garden=world.island.sites.garden,d=Math.hypot(cam.eye[0]-garden.x,cam.eye[2]-garden.z,cam.eye[1]-garden.y);
  const detail=world.detail?d<15:d<11.7;
  if(world.detail!==detail){
    const next=materialize(world.book,world,detail);
    painter.set('plants',next.uploads.plants);
    world.flora=next.flora;world.detail=detail;
    painter.setStyle(painter.realistic,world);
    lastBuild=next.generation;syncCode();
  }
  const r=world.book.recipe;
  painter.render(cam,previewHour??r.hour,elapsed,r.season==='winter',world.props.pivot,world.props.spin,r.season,world.island.sites,explorer.visit.room,explorer.visit.swing);
  if(!$('map').hidden)drawMap(cam);
  if(explorer.mode==='tour')$('travel').querySelector('progress').value=explorer.fraction;
  for(const {p,b,site,offset,object} of pinCache){
    const pos=cam.project(p);
    const onLeaf=explorer.visit.room&&object===explorer.visit.room.id+'/door';
    b.hidden=(onLeaf&&explorer.visit.swing>0)||explorer.visit.inside||!pos||(site&&!!(explorer.mode!=='orbit'||explorer.site))||(!site&&pos[2]<.7);
    if(!b.hidden)b.style.transform='translate('+Math.round(pos[0]-(site?12:11)+(offset||0)*25)+'px,'+Math.round(pos[1]+(site?-12:12))+'px)';
  }
  requestAnimationFrame(frame);
}

async function start(){
  painter=new Painter(canvas);
  explorer=new Explorer(canvas,updateView,mesh=>{
    if(mesh)painter.set('interior',mesh);else painter.drop('interior');
    syncCode();
  });
  for(const event of ['wheel','pointerdown','pointermove','pointerup'])canvas.addEventListener(event,e=>{if(event!=='pointermove'||e.buttons)dirty=true});
  new ResizeObserver(()=>{dirty=true}).observe(canvas);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('loading').hidden=false;$('loading').textContent='描画の復旧を待っています…'});
  canvas.addEventListener('webglcontextrestored',()=>{
    const {realistic}=painter;
    painter=new Painter(canvas);
    // Refill GPU buffers only. The old Visit, pending edits and save are live.
    if(world){
      upload(materialize(world.book,null,world.detail),realistic);
      if(explorer.visit.room)painter.set('interior',buildInterior(explorer.visit.room).mesh);
      dirty=true;
    }
    $('loading').hidden=true;
  });
  setupControls();
  const tools={getWorld:()=>world,set,node,button,commit,explorer,toast};
  works=workshopControls(tools);
  drawingControls(tools);
  showSearch=searchControls(tools);
  let book=blank();
  if(token)book={...await request(),notes:[]};
  else if(deskMode)book=deskExample();
  else if(drawMode||houseMode||walkMode)book=blank();
  else if(shared){
    try{book=blank(JSON.parse(shared))}catch{toast('リンクの設定が無効です。初期の島を表示します。',true)}
  }else{
    try{
      const saved=localStorage.getItem(storageKey);
      if(saved)book=checkBook(JSON.parse(saved));
    }catch{auto=false;toast('保存した島を読めないため、自動保存を停止しました。',true)}
  }
  try{install(materialize(book))}
  catch(e){
    if(token)throw e;
    auto=false;install(materialize(blank()));toast('記録を復元できません。元の記録は上書きしません。',true);
  }
  tab(deskMode?'notes':'world');if(deskMode){if(!$('memo').value)selectNoteTarget(7);works.focus('port')}$('loading').hidden=true;
  if(drawMode)$('openInk').click();
  if(houseMode&&world.props.rooms.length)explorer.visit.porch(world.props.rooms[0]);
  if(walkMode){
    // A reachable stop on the default island, looking from Lumi to the mill.
    const {x,z}=world.island.sites.garden;
    explorer.walk('garden');
    explorer.foot=[x-1.46,z-.54];explorer.yaw=.80;explorer.pitch=-.087;
  }
  if(token)setInterval(poll,900);
  requestAnimationFrame(frame);
}
start().catch(e=>{console.error(e);$('loading').textContent=e.message});
