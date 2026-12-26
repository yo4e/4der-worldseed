// Visit a real doorway in island coordinates. The guided walk and free walking
// use the same floor, openings and furniture. Only one room is expanded.
import {smooth} from '../lib/geometry.mjs';
import {buildInterior} from '../lib/interior.mjs';
import {allowed,atDoor,contains,local,outside} from '../lib/rooms.mjs';

function choose(rooms,x,z){
  let best=2.55,chosen=null;
  for(const r of rooms){
    if(contains(r,x,z))return r;
    const [u,v]=local(r,x,z),d=Math.hypot(u,v-r.doorZ);
    if(v>r.foot-.16&&d<best){best=d;chosen=r}
  }
  return chosen;
}
function lineFree(r,blocks,a,b){
  const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.035);
  for(let i=1;i<=n;i++){
    const t=i/n,p=outside(r,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);
    if(!allowed(r,blocks,...p))return false;
  }
  return true;
}

// A turn inside the centre aisle avoids the open door. Check the whole route
// before starting, including when returning from the side of a worktable.
export function doorwayPath(r,blocks,from,leaving){
  const [x,z]=from,stop=leaving?r.doorZ+1.77:.74,centre=[0,.62];
  const options=leaving?
    [[from,centre],[from,[x,.42],[0,.42]],[from,[x,.18],[0,.18]],
     [from,[0,z]],[from,[x,.64],centre],[from,[Math.sign(x)*.74,.42],[0,.42]]]:
    [[from,[0,z]],[from,[x,r.doorZ+.83],[0,r.doorZ+.83]],
      [from,[x,r.doorZ+.99],[0,r.doorZ+.99]]];
  for(const path of options){
    if(!leaving&&Math.abs(x)<.12)path.splice(1);
    path.push([0,stop]);
    if(path.slice(1).every((b,i)=>lineFree(r,blocks,path[i],b)))
      return path.map(p=>outside(r,...p));
  }
  return detour(r,blocks,from,[0,stop]);
}

// A planter or a corner of a rotated table can hide the whole centre aisle.
// Search from the actual foot position, then straighten the checked segments.
// Only used when the short paths above all fail. No per-frame path search.
function detour(r,blocks,from,dest){
  const queue=[{p:from,u:0,v:0}],seen=new Set([0]);
  for(const node of queue){
    if(lineFree(r,blocks,node.p,dest)){
      const route=[dest,node.p];
      for(let a=node.prev;a;a=a.prev){
        if(lineFree(r,blocks,a.p,route.at(-2)))route.pop();
        route.push(a.p);
      }
      return route.reverse().map(p=>outside(r,...p));
    }
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const u=node.u+dx,v=node.v+dz,key=u*256+v;
      const p=[from[0]+.065*u,from[1]+.065*v];
      if(Math.abs(p[0])>1.8||p[1]< -1.72||p[1]>r.doorZ+2.25||seen.has(key))continue;
      if(!lineFree(r,blocks,node.p,p))continue;
      seen.add(key);
      queue.push({u,v,p,prev:node});
    }
  }
  return null;
}

export class Visit{
  constructor(owner,upload){
    this.owner=owner;this.upload=upload;
    this.room=null;this.inside=false;this.near=false;
    this.guide=null;this.swing=0;this.blocks=[];
  }
  sync(){
    const p=this.owner;
    const r=p.mode==='walk'?choose(p.world.props.rooms,...p.foot):null;
    if(this.room!==r){
      this.room=r;this.guide=null;
      if(r){
        const {mesh,blocks}=buildInterior(r);
        this.blocks=blocks;
        this.upload(mesh);
      }else{this.blocks=[];this.upload(null)}
    }
    this.inside=!!r&&contains(r,...p.foot);
    this.near=!!r&&atDoor(r,...p.foot);
    if(!r){this.swing=0;return}
    const [x,z]=local(r,...p.foot);
    const d=Math.hypot(x,Math.max(0,z-r.doorZ));
    this.swing=(this.inside?1:1-smooth(.53,1.72,d))*Math.PI/2;
  }
  // Keep a visitor in the same local place on a moved lot. If the room
  // disappears or changes type, return to a safe public starting point.
  reattach(older){
    const p=this.owner,old=this.room;
    if(!old||!this.inside)return false;
    const r=p.world.props.rooms.find(v=>v.id===old.id&&v.key===old.key);
    if(!r){p.walk(old.tower?'hill':'village');return true}
    if(older.props!==p.world.props){
      p.foot=outside(r,...local(old,...p.foot));
      p.yaw+=r.yaw-old.yaw;this.sync();
    }
    return true;
  }
  porch(r,enter=true){
    const p=this.owner;
    p.foot=outside(r,0,r.doorZ+1.91);p.yaw=r.yaw;p.pitch=-.14;
    p.keys.clear();p.stick=[0,0];this.guide=null;
    p.update('walk',r.tower?'hill':'village');
    this.sync();
    return !enter||this.cross();
  }
  cross(){
    const p=this.owner,r=this.room;
    if(!r||this.guide||(!this.inside&&!this.near))return false;
    const path=doorwayPath(r,this.blocks,local(r,...p.foot),this.inside);
    if(!path)return false;
    const lengths=[0];
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i];
      lengths.push(lengths.at(-1)+Math.hypot(x-path[i-1][0],z-path[i-1][1]));
    }
    const turn=r.yaw+(this.inside?Math.PI:0)-p.yaw;
    const delta=Math.atan2(Math.sin(turn),Math.cos(turn));
    this.guide={path,lengths,age:0,yaw:p.yaw,pitch:p.pitch,delta,
      rotate:.12+.6*Math.abs(delta)/Math.PI,leaving:this.inside};
    p.notify();
    return true;
  }
  step(dt){
    const p=this.owner,g=this.guide;
    if(!g)return;
    g.age+=dt;
    const {rotate,path,lengths}=g,turn=smooth(0,rotate,g.age);
    p.yaw=g.yaw+turn*g.delta;
    const total=lengths.at(-1),duration=.55+total*.31;
    const t=smooth(rotate,rotate+duration,g.age);
    p.pitch=g.pitch*(1-turn)+turn*(g.leaving?-.07:-.14-.055*t);
    const d=t*total;
    let i=1;
    while(i<lengths.length-1&&lengths[i]<=d)i++;
    const u=(d-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
    p.foot=path[i-1].map((a,j)=>a+(path[i][j]-a)*u);
    if(t>=1)this.guide=null;
  }
}
