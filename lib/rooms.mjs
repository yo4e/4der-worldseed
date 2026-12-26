// Door and room coordinates are derived from the evaluated Little L nodes.
// We deliberately keep the house/door identities and source dimensions intact.
export const roomNames={
  west:'絵描きの家',east:'本の家',north:'花の家',
  mill:'風車の製粉室',beacon:'灯台の信号室',observatory:'天文台の星図室'
};

export function local(r,x,z){
  const dx=x-r.x,dz=z-r.z;
  return [r.c*dx-r.s*dz,r.s*dx+r.c*dz];
}
export function outside(r,x,z){
  return [r.x+r.c*x+r.s*z,r.z-r.s*x+r.c*z];
}
const near=(x,y)=>Math.abs(x-y)<.0003;
const matches=(values,target)=>target.length===values.length&&target.every((v,i)=>near(v,values[i]));
const xy=(m)=>[m[9],m[11]];

export function entrances(jobs){
  const parts=new Map(jobs.map(([,n,m])=>[n.id,{n,m}]));
  const rooms=[];
  for(const [i,id] of ['village/west','village/east','village/north','hill'].entries()){
    const tower=id==='hill';
    const get=path=>parts.get(id+'/'+path);
    const wall=get('wall'),door=get('door'),base=get('base'),jamb=get(tower?'frame':'doorframe');
    if(!wall||!door||!base||!jamb)continue;
    if(wall.n.kind!==(tower?'rod':'box')||door.n.kind!=='box'||jamb.n.kind!=='box')continue;
    const m=wall.m,yaw=Math.atan2(-m[2],m[0]),c=Math.cos(yaw),s=Math.sin(yaw);
    const upright=m=>matches(m.slice(0,9),[c,0,-s,0,1,0,s,0,c]);
    if(![wall,door,base,jamb].every(p=>upright(p.m)))continue;
    const key=tower?(near(wall.n.a[0],1.92)?'mill':near(wall.n.a[0],1.83)?'beacon':'observatory'):id.slice(8);
    const towerData={mill:[1.92,1.32,6.83,1.55],beacon:[1.83,1.07,8.2,1.45],observatory:[2,1.94,4.96,1.82]};
    const [foot,head,h,radius]=tower?towerData[key]:[1.6,0,key==='east'?4.52:2.77,0];
    if(!matches(wall.n.a,tower?[foot,head,h]:[4,h,3.2])||
       !matches(door.n.a,tower?[.96,1.966,.133]:[.86,1.9,.1]))continue;
    const [x,z]=xy(m),y=m[10]-(tower?0:h/2);
    const r={id,key,index:i+1,name:roomNames[key],tower,x,y,z,yaw,c,s,foot,head,h,radius,
      floor:y+(tower?.13:.17),doorZ:tower?foot+.059:1.726,
      color:wall.n.mat[0],frame:jamb.n.mat[0]};
    const placed=(p,dy,dz)=>matches([...local(r,...xy(p.m)),p.m[10]-y],[0,dz,dy]);
    if(!placed(door,tower?1.057:1.086,r.doorZ)||!placed(base,tower?-1:-.56,0)
        ||!placed(jamb,tower?1.09:1.075,tower?foot-.143:1.62))continue;
    // The tower base was solid up to 38 cm. Replace it too, so the floor
    // is level with the doorstep rather than placing the lintel at eye height.
    r.hinge=outside(r,tower?-.48:-.43,r.doorZ);
    const knob=get(tower?'handle':'knob');
    r.half=door.n.a[0]/2;
    if(knob){
      const [u,v]=local(r,...xy(knob.m));
      r.knob={x:u,z:v-r.doorZ,y:knob.m[10]-r.floor,
        radius:knob.n.kind==='orb'?Math.min(.12,knob.n.a[0]):.064,color:knob.n.mat[0]};
    }
    rooms.push(r);
  }
  return rooms;
}

// Bits 0..2 keep the original shader material. Bit 3 selects the hinged leaf.
// Higher bits identify the building whose solid shell can be exchanged nearby.
export function roomTag(rooms,id){
  const r=rooms.find(r=>id.startsWith(r.id+'/'));
  if(!r)return 0;
  const path=id.slice(r.id.length+1);
  const leaf=r.tower?/^(door|handle|window|porthole)$/:/^(door|light|glassbar|letter|knob)$/;
  const shell=r.tower?/^(wall|frame|base|sill)$/:/^(wall|doorframe|(left|right)(End|Back)?\/(frame|pane))$/;
  return leaf.test(path)?r.index*16+8:shell.test(path)?r.index*16:0;
}

export function contains(r,x,z){
  const [u,v]=local(r,x,z);
  return r.tower?Math.hypot(u,v)<r.foot:Math.abs(u)<2&&Math.abs(v)<r.foot;
}

export function atDoor(r,x,z){
  const [u,v]=local(r,x,z);
  return Math.abs(u)<1.03&&v>=r.foot&&v-r.doorZ<2.18;
}

export function roomFloor(r,x,z,ground){
  const [u,v]=local(r,x,z);
  if(contains(r,x,z))return r.floor;
  if(Math.abs(u)>.62||v<r.foot)return ground;
  // Ease over the outer 35 cm of the step.
  const w=Math.max(0,Math.min(1,(r.foot+.78-v)/.35));
  return ground+(r.floor-ground)*w;
}

// Reserve the swept quarter-disc while the leaf moves. Leave a small margin
// around a standing visitor so neither the panel nor its handle cuts through.
export function inSwing(r,x,z){
  const [u,v]=local(r,x,z);
  const dx=u+r.half,dz=r.doorZ-v;
  return dx>-.20&&dz>-.24&&Math.hypot(dx,dz)<2*r.half+.21;
}

export function allowed(r,blocks,x,z,open=true){
  if(!open&&inSwing(r,x,z))return false;
  const [u,v]=local(r,x,z),a=Math.abs(u),b=Math.abs(v);
  const outsideWall=r.tower?Math.hypot(u,v)>r.foot+.19:a>2.18||b>1.78;
  if(outsideWall){
    const planter=r.tower?[1.011,r.foot-.078]:[-.79,2.3];
    if(Math.hypot(u-planter[0],v-planter[1])<.49)return false;
    return true;
  }
  // A narrow strip links the inside and outside through the full wall thickness.
  const passage=v>.52&&u>-.21&&u<(r.tower?.31:.26);
  const inside=r.tower?Math.hypot(u,v)<r.radius-.16:a<1.70&&b<1.30;
  if(!passage&&!inside)return false;
  // The open door folds along the left side of the entrance.
  if(v>r.doorZ-(r.tower?1.11:1.01)&&Math.abs(u+(r.tower?.48:.43))<.204)return false;
  for(const f of blocks){
    const dx=u-f.x,dz=v-f.z;
    if(Math.abs(f.c*dx-f.s*dz)<f.w/2+.15&&Math.abs(f.s*dx+f.c*dz)<f.d/2+.15)return false;
  }
  return true;
}
