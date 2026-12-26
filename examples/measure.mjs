// Local CPU only. Excludes WebGL uploads, browser scheduling, networking and external agents.
import {blank,materialize,propose} from '../lib/world.mjs';
import {searchIslands} from '../lib/search.mjs';
const start=performance.now();
const reference=materialize(blank());
console.log(process.version,process.platform,process.arch,'first ms',performance.now()-start);
const cases={
  terrain:i=>materialize(blank({seed:4200+i})),
  time:i=>materialize(propose(reference.book,{base:0,set:{hour:15+i/10}}),reference),
  roof:()=>materialize(propose(reference.book,{base:0,set:{roof:'blue'}}),reference),
  garden:()=>materialize(reference.book,reference,true),
  words:i=>searchIslands({seed:4200+i},['coast','quiet'])
};
for(const [name,run] of Object.entries(cases)){
  const rows=[];
  for(let i=0;i<21;i++){
    const start=performance.now();
    run(i);
    if(i)rows.push(performance.now()-start);
  }
  rows.sort((a,b)=>a-b);
  console.log(name,'p50',rows[9].toFixed(2),'p95',rows[18].toFixed(2));
}
