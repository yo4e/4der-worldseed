// Petite Tomatoes • MIT • Copyright (c) 2026 Yoshie Yamada. See LICENSE.
// https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/generator.js#L4-L11
// https://github.com/yo4e/PetiteTomatoes/blob/2f920a070b2eaa2bebbd5113287ca07e61a9579d/docs/lake/birch.js#L1-L43
// Extracted as an ES module. Keep only sample() and BirchForm, without globals.
const version = 1;
// Each sample has its own stable address, independent of traversal order.
function sample(key, i) {
  let a = (key ^ Math.imul(i + 1, 0x9e3779b9) ^ version) >>> 0;
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d);
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}

// Betula platyphylla var. japonica. All coordinates in metres relative to the root collar.
// Keep the branching decisions independent of mesh resolution, including the terminal shoots.
// Both the distant stand and the specimen use the very same trunk and boughs.
// The reference tree beside the bench retains the exact original measurements.
export function birchForm(seed,tree){
  const {sin:S,cos:C,PI}=Math;
  const form=(k,lo,hi,original)=>tree.individual?lo+(hi-lo)*sample(seed,13000+k):original;
  const stature=tree.individual?Math.max(.61,Math.min(1.66,tree.h/8.4))*form(5,.9,1.11):1;
  const spread=form(4,.74,1.22,1)*Math.sqrt(stature);
  const taper=form(7,.78,1.15,1)*Math.sqrt(stature);
  const lean=form(1,-.147,.107,0),turn=form(9,-PI,PI,0),lift=form(3,-.32,.47,0);
  const lowHeight=form(2,2.02,3.36,2.03),first=form(6,1.97,3.38,2.23);
  function axis(y){
    return [lean*y*(.64+.41*y/8.38)+.031*y-.046*S(y*1.58)+.061*S(y*.47),y*stature,.019*S(2.9*y)+.026*S(y*1.3)-.019*y];
  }
  function radius(y){
    return taper*(.175*Math.pow(Math.max(.001,1-y/8.38),.75)+.106*Math.exp(-Math.max(0,y)*4.4));
  }
  function habit(p){
    if(!tree.individual)return p;
    const x=p[0]-.101,z=p[2]+.073,o=axis(lowHeight);
    return [o[0]+(x*C(turn)-z*S(turn))*spread,o[1]+(p[1]-2.03)*stature+lift*x*.63,
      o[2]+(z*C(turn)+x*S(turn))*spread];
  }
  const main=[axis(lowHeight),...[[.25,2.15,.125],[.46,2.21,.23],[.69,2.25,.41],[.88,2.22,.48],[1.07,2.15,.59],[1.32,2.12,.61]].map(habit)];
  function bough(j){
    // The original sequence used 15 × 59 samples for the low sprays, then
    // 18 for each bough and 6 × (3 + 6 × 59) for its terminal shoots.
    let cursor=885+2160*j;
    const rand=(a,b)=>a+(b-a)*sample(seed^36992,cursor++);
    const y=tree.individual?first+(7.97-first)*j/28:2.23+.205*j;
    const a=2.4*j+1.94+turn+rand(-.36,.36);
    const extent=spread*(.32+1.81*(1-((y-3.52)/5.13)**2))*rand(.68,1.12);
    const rise=rand(.52,1.32)*(j>23?.72:1)*stature+lift*extent;
    const p=axis(y),points=[p],dir=rand(-.4,.4);
    for(let k=1;k<=7;k++){
      const t=k/7,angle=a+t*dir+rand(-.043,.043);
      points.push([p[0]+extent*t*C(angle),p[1]+(rise*t+S(t*PI)*.154+rand(-.06,.06)),p[2]+extent*t*S(angle)]);
    }
    return {points,a,dir,extent,cursor};
  }
  return {axis,radius,habit,main,bough,stature,taper,lean};
}
