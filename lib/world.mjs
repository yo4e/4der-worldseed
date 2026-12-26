import {recipe,expectKeys,siteNames} from './recipe.mjs';
import {generateIsland} from './island.mjs';
import {buildings,drawBuildings} from './buildings.mjs';
import {craftLayer,samples} from './craft.mjs';
import {skyObject} from './sky.mjs';
import {littleParts,previewLittle} from './little.mjs';
import {birchParts} from './birch.mjs';
import {createResolver,bind,audit} from './anchor.mjs';
import {Mesh,ground} from './geometry.mjs';
import {vegetation} from './vegetation.mjs';

export const bytes=v=>new TextEncoder().encode(typeof v==='string'?v:JSON.stringify(v)).length;
export const format='worldseed/1';
export const blank=(input={})=>({format,revision:0,recipe:recipe(input),ops:[],crafts:{},notes:[]});
export const observe=({revision,recipe,ops,crafts})=>({format,revision,crafts:{...crafts},recipe:structuredClone(recipe),ops:structuredClone(ops)});

export function garden(island,mode){
  const {x,z}=island.sites.garden;
  // These are possessions with their own seed, independent of the surrounding terrain.
  const replaced=mode==='new';
  return [['lumi',33,-4,-1,1.55],['nagi',replaced?48:42,0,-1.6,replaced?-2.28:-.22],['mio',41,4,-.7,2.27]]
    .map(([id,seed,dx,dz,yaw],i)=>({id,seed,individual:true,h:i===1?8.6:7.8,
      x:x+dx,y:island.height(x+dx,z+dz)-.1,z:z+dz,yaw,bloom:mode==='bloom'&&i===0}));
}

export const spots=[
  ['nagi','main','ナギの低い枝','garden'],['lumi','main','ルミの低い枝','garden'],['mio','main','ミオの低い枝','garden'],
  ['garden/bench/seat','origin','庭のベンチ','garden'],['village/west/door','origin','西の家の扉','village'],
  ['hill/wall','origin','丘の塔','hill'],['port/deck[16]/plank','origin','港の桟橋','port']
];

function checkOps(ops){
  if(!Array.isArray(ops)||ops.length>32||bytes(ops)>65536)throw Error('建物の編集は合計32件・64 KiB以内です');
  for(const op of ops){
    expectKeys(op,['op','path','code']);
    if(!['set','add','remove'].includes(op.op)||typeof op.path!=='string'||
      (op.op==='remove'?op.code!==undefined:typeof op.code!=='string'))throw Error('Little L 操作を確認してください');
    // The world owns these globals. The .ll export is an editable architecture layer.
    if(/^@(sky|ground|view|seed|sun)$/.test(op.path))throw Error('環境の変更には島の設定を使ってください');
  }
}
export const workshops=['port','village','hill','garden'];
function checkCraft(crafts,partial=false){
  expectKeys(crafts,workshops);
  for(const text of Object.values(crafts)){
    if(partial&&text===null)continue;
    if(typeof text!=='string'||!text.trim()||bytes(text)>8000)throw Error('工房の作品は一か所につき1〜8,000 Bです');
  }
}
export function checkBook(book){
  expectKeys(book,['format','recipe','revision','notes','ops','crafts']);
  if(book.format!==format||!Number.isSafeInteger(book.revision)||book.revision<0||
    book.revision>=Number.MAX_SAFE_INTEGER||!book.recipe)throw Error('Worldseed の形式または版が違います');
  const r=recipe(book.recipe);
  checkOps(book.ops);
  checkCraft(book.crafts);
  if(!Array.isArray(book.notes)||book.notes.length>32)throw Error('しおりは32件までです');
  const ids=new Set();
  for(const n of book.notes){
    expectKeys(n,['id','text','target','done']);
    if(typeof n.text!=='string'||n.text.length>280||!n.text.trim()||typeof n.done!=='boolean'||
      typeof n.id!=='string'||!/^[a-z0-9_-]{1,72}$/i.test(n.id)||ids.has(n.id))throw Error('しおりの形式が不正です');
    ids.add(n.id);
    expectKeys(n.target,['space','object','part','version','shape','u']);
    createResolver([])(n.target);
  }
  if(bytes(book)>256*1024)throw Error('記録は256 KiB以内です');
  return {...structuredClone(book),recipe:r};
}

export function propose(book,patch){
  expectKeys(patch,['base','set','ops','clearOps','crafts']);
  if(patch.base!==book.revision)throw Error('版が変わりました。最新の状態から作り直してください');
  if(patch.clearOps!==undefined&&typeof patch.clearOps!=='boolean')throw Error('clearOps は真偽値です');
  if(patch.set!==undefined)recipe(patch.set);
  if(patch.ops!==undefined)checkOps(patch.ops);
  const crafts={...book.crafts};
  if(patch.crafts!==undefined){
    checkCraft(patch.crafts,true);
    for(const [site,code] of Object.entries(patch.crafts)){
      if(code===null)delete crafts[site];else crafts[site]=code;
    }
  }
  const ops=[...(patch.clearOps?[]:book.ops),...(patch.ops??[])];
  if(!Object.keys(patch.set??{}).length&&!patch.ops?.length&&!patch.clearOps&&!Object.keys(patch.crafts??{}).length)throw Error('変更が空です');
  const settings={...book.recipe,...patch.set};
  if(settings.form!=='sketch')delete settings.ink;
  return checkBook({...book,revision:book.revision+1,recipe:settings,ops,crafts});
}

// Build independently invalidated layers. A failed compile never mutates the visible frame.
export function materialize(input,previous=null,detail=false){
  const start=performance.now(), book=checkBook(input), r=book.recipe, last=previous?.book.recipe;
  const changed=(...ks)=>!last||ks.some(k=>last[k]!==r[k]);
  const land=changed('seed','form','relief')||JSON.stringify(r.ink)!==JSON.stringify(last.ink);
  const island=land?generateIsland(r):previous.island;
  const terrainTime=performance.now()-start;
  const architecture=land||changed('season','landmark','roof','extra')||
    JSON.stringify(book.crafts)!==JSON.stringify(previous.book.crafts)||
    JSON.stringify(book.ops)!==JSON.stringify(previous.book.ops);
  let {source,baseSource,props,ll,positions}=previous||{};
  const uploads={};
  if(architecture){
    const original=buildings(island,r)+skyObject(island,r);
    const layer=craftLayer(island,book.crafts,original);
    positions=layer.positions;
    baseSource=original+layer.source;
    source=book.ops.length?previewLittle(baseSource,{base:0,ops:book.ops}).source:baseSource;
    const a=uploads.houses=new Mesh(20000),b=uploads.rotor=new Mesh(1000);
    props=drawBuildings(a,b,source);
    ll=littleParts(source,'workshop');
  }
  if(land||changed('season'))uploads.ground=ground(island,r);
  const trees=garden(island,r.grove);
  let flora=previous?.flora;
  if(land||changed('season','density','grove')||detail!==previous?.detail){
    const plants=uploads.plants=new Mesh(detail?95000:60000);
    flora=vegetation(plants,island,r,trees,detail);
  }
  const parts=[...trees.flatMap(t=>birchParts(t,'garden')),...ll];
  const lookup=createResolver(parts);
  const locations=spots.map(([id,part,name,site])=>{
    const d=parts.find(p=>p.object===id&&p.part===part);
    return {name,site,target:d?bind(d,part==='main'?.68:0):null};
  });
  for (const site of workshops) {
    if(!book.crafts[site])continue;
    const group='craft'+site[0].toUpperCase()+site.slice(1)+'/';
    // Prefer the desktop when present. Otherwise use the first visible primitive by expanded ID.
    const p=['desk','paper','flower/sun'].map(id=>ll.find(p=>p.object===group+id)).find(Boolean)||ll.find(p=>p.object.startsWith(group));
    if(p)locations.push({site,name:siteNames[site]+'の作品',craft:true,target:bind(p)});
  }
  const marks=book.notes.map(n=>({...n,...lookup(n.target)}));
  return {island,trees,book,props,positions,source,baseSource,ll,detail,parts,locations,marks,flora,
    generation:performance.now()-start,terrainTime,uploads};
}
export function preview(current,patch){
  const next=materialize(propose(current.book,patch),current,current.detail);
  const impact=audit(current.book.notes.map(n=>n.target),current.parts,next.parts);
  const diff=current.source===next.source?{added:[],removed:[],changed:[]}:
    previewLittle(current.source,{base:0,source:next.source});
  return {next,impact,diff};
}

// A standalone, editable example. Notes remain separate from geometry and from Partner's state.
export function deskExample(){
  const book=blank({seed:4217,season:'spring',hour:14,roof:'blue',extra:'whale'});
  book.crafts.port=samples.kiosk;
  const scene=materialize(book);
  const desk=scene.locations.find(l=>l.craft);
  book.notes.push({id:'sketch',text:'港の地図はここまで。次は、丘へ続く道を赤で描き足そう。',done:false,target:desk.target});
  return book;
}
