import {stroke,shapes} from '../lib/stroke.mjs';
import {generateIsland} from '../lib/island.mjs';
import {materialize,propose} from '../lib/world.mjs';
import {measureIsland} from '../lib/search.mjs';

const $=id=>document.getElementById(id);
const limit=64, scale=672/128;
const labels={port:'港',village:'村',garden:'庭',hill:'丘'};
const path=(g,line,color,width,dashes=[])=>{
  g.beginPath();g.lineCap=g.lineJoin='round';g.strokeStyle=color;
  g.lineWidth=width;g.setLineDash(dashes);
  for(const point of line)g.lineTo(point[0],point.at(-1));
  g.stroke();g.setLineDash([]);
};

// Shaded relief uses the final terrain, including pads, graded roads and the pier channel.
function relief(island){
  const size=336,c=document.createElement('canvas');c.width=c.height=size;
  const g=c.getContext('2d'),data=g.createImageData(size,size),pixels=data.data;
  const stops=[[-4,34,108,145],[-1.4,52,154,174],[-.16,113,213,199],
    [0,221,247,216],[.08,255,234,166],[.85,246,224,153],[1.3,178,208,128],
    [4,115,179,110],[7,59,132,100],[13,69,113,96],[18,173,167,132],[28,241,242,219]];
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i*128/size-limit,z=j*128/size-limit,y=island.height(x,z);
    const k=(j*size+i)*4;
    let m=1;
    while(m<stops.length-1&&y>stops[m][0])m++;
    const a=stops[m-1],b=stops[m],t=Math.max(0,(y-a[0])/(b[0]-a[0]));
    const shade=Math.min(32,Math.max(-36,(y-island.height(x-.6,z-.6))*43));
    const contour=y>1.9&&y%2<.12?-14:0;
    for(let n=0;n<3;n++)pixels[k+n]=a[n+1]+(b[n+1]-a[n+1])*t+shade+contour;
    pixels[k+3]=255;
  }
  g.putImageData(data,0,0);
  return c;
}

function map(g,island,line){
  g.save();
  g.drawImage(relief(island),-limit,-limit,128,128);
  for(const route of Object.values(island.routes)){
    path(g,route,'#9162299e',2.1);path(g,route,'#ffe2a2',1.3);
  }
  path(g,line,'#fff9f2c9',1.6);
  path(g,line,'#b64033',1.15,[1.9,1.9]);
  g.font='bold 4.8px sans-serif';g.textAlign='center';g.textBaseline='middle';
  for(const [key,{x,z}] of Object.entries(island.sites)){
    g.beginPath();g.arc(x,z,4.4,0,Math.PI*2);g.fillStyle='#14493f';g.fill();
    g.strokeStyle='#fdfbe8';g.lineWidth=.64;g.stroke();
    g.fillStyle='white';g.fillText(labels[key],x,z+.4);
  }
  g.restore();
}

export function drawingControls({getWorld,commit,explorer,button,toast}){
  const dialog=$('inkDialog'),pad=$('pad'),msg=$('inkMsg'),use=$('useInk'),undo=$('retrace');
  const g=pad.getContext('2d');
  g.setTransform(scale,0,0,scale,336,336);
  let current,base,previous,id=null,raw=[];
  function issue(text){
    msg.textContent=text;msg.classList.add('bad');use.disabled=true;
  }
  function present(next,save=true){
    if(save&&current&&JSON.stringify(next)!==JSON.stringify(current))previous.push(current);
    if(previous.length>20)previous.shift();
    current=next;undo.disabled=!previous.length;
    const {ink,seed}=next;
    for(const b of $('stencils').children){
      const same=JSON.stringify(shapes[b.dataset.shape])===JSON.stringify(ink);
      b.classList.toggle('on',same);b.setAttribute('aria-pressed',same);
    }
    try{
      const island=generateIsland({...base.recipe,...next});
      map(g,island,ink);
      const m=measureIsland(island);
      msg.textContent='種 '+seed+'　·　線の点数 '+ink.length+'\n港から丘へ '+m.trail.toFixed(1)+' m　·　丘の高さ '+m.view.toFixed(1)+' m';
      msg.classList.remove('bad');use.disabled=false;
    }catch{
      g.fillStyle='#216f90';g.fillRect(-64,-64,128,128);path(g,ink,'#fff',1.2);
      issue('この線と種に4つの場所をつくれません。種を替えるか、別の線を試してください。');
    }
  }
  $('openInk').onclick=()=>{
    id=null;base=getWorld().book;previous=[];
    present({form:'sketch',ink:base.recipe.ink||shapes['三日月'],seed:base.recipe.seed},false);
    dialog.showModal();
  };
  const pen=e=>{
    const r=pad.getBoundingClientRect();
    const coord=n=>Math.max(-limit,Math.min(limit,n*128/r.width-limit));
    const p=[coord(e.clientX-r.left),coord(e.clientY-r.top)];
    if(raw.length&&Math.hypot(p[0]-raw.at(-1)[0],p[1]-raw.at(-1)[1])<.25)return;
    if(raw.length>=4096)raw=raw.filter((p,i)=>!(i%2));
    raw.push(p);
    if(raw.length>1){
      path(g,raw.slice(-2),'#fffbe7',2.5);
      path(g,raw.slice(-2),'#c84f29',1.3);
    }
  };
  pad.onpointerdown=e=>{
    if(id!==null||e.button!==0)return;
    pad.setPointerCapture(id=e.pointerId);raw=[];use.disabled=true;
    g.fillStyle='#236d89';g.fillRect(-64,-64,128,128);
    for(let x=-60;x<=60;x+=5)for(let z=-60;z<=60;z+=5){
      g.fillStyle='#e1ffff59';g.fillRect(x,z,.48,.48);
    }
    pen(e);
    msg.classList.remove('bad');msg.textContent='指を離すと島ができます。\n線は中央に寄せ、大きさをそろえます。';
  };
  pad.onpointermove=e=>{if(e.pointerId===id)pen(e)};
  pad.onpointerup=e=>{
    if(e.pointerId!==id)return;
    pen(e);id=null;
    if(!raw.some(p=>Math.hypot(p[0]-raw[0][0],p[1]-raw[0][1])>5)){
      present(current,false);issue('線が短すぎます。少し長めに描き直すか、見本を選んでください。');return;
    }
    present({...current,ink:stroke(raw)});
  };
  pad.onlostpointercapture=e=>{if(e.pointerId===id){id=null;present(current,false)}};
  for(const [key,ink] of Object.entries(shapes)){
    const b=button(key,()=>present({...current,ink}));
    b.dataset.shape=key;
    const tiny=document.createElement('canvas');tiny.width=tiny.height=100;
    const ctx=tiny.getContext('2d');ctx.translate(50,50);
    path(ctx,ink,'#93ceb4',21);path(ctx,ink,'#155d50',6);
    b.prepend(tiny);$('stencils').append(b);
  }
  undo.onclick=()=>{if(previous.length)present(previous.pop(),false)};
  $('inkSeed').onclick=()=>present({...current,seed:(current.seed+1)&0x7fffffff});
  use.onclick=async()=>{
    const world=getWorld();
    if(world.book!==base)return issue('島が変わりました。一度閉じて、地図を開き直してください。');
    use.disabled=true;
    try{
      const patch={base:base.revision,set:current};
      const next=materialize(propose(base,patch),world,world.detail);
      await commit(next,patch);dialog.close();explorer.home();
      const held=next.marks.filter(m=>!m.point).length;
      toast('手描きの島ができました'+(held?'　保留のしおり '+held+' 件':''));
    }catch(e){issue(e.message);use.disabled=false}
  };
}
