// The door is a part of the world. Toggling it never changes the camera or
// player position. Only the current building needs an interior mesh.
import {smooth} from '../lib/geometry.mjs';
import {buildInterior} from '../lib/interior.mjs';
import {atDoor,contains,inSwing,local,outside} from '../lib/rooms.mjs';

function choose(rooms,x,z){
  let best=2.55,chosen=null;
  for(const r of rooms){
    if(contains(r,x,z))return r;
    const [u,v]=local(r,x,z),d=Math.hypot(u,v-r.doorZ);
    if(v>r.foot-.16&&d<best){best=d;chosen=r}
  }
  return chosen;
}

// Use the same hinge and rotation as the vertex shader. Select the knob
// facing the eye, including when looking back from the far side of the door.
export function knobTarget(r,angle,cam,width,height){
  if(!r?.knob||!cam)return null;
  const [x,z]=local(r,cam.eye[0],cam.eye[2]);
  const c=Math.cos(angle),s=Math.sin(angle),k=r.knob;
  const side=(x+r.half)*s+(z-r.doorZ)*c>=0?1:-1;
  const u=-r.half+(k.x+r.half)*c+side*k.z*s;
  const v=r.doorZ-(k.x+r.half)*s+side*k.z*c;
  // A jamb can conceal an open door from an oblique approach.
  if(z>r.doorZ&&v<r.doorZ){
    const cut=x+(u-x)*(z-r.doorZ)/(z-v);
    if(Math.abs(cut)>r.half+.01)return null;
  }
  const [a,b]=outside(r,u,v);
  const point=cam.project([a,r.floor+k.y,b]);
  if(!point)return null;
  const [px,py,depth]=point;
  const size=height*.5*k.radius/(depth*cam.lens[1]);
  if(px< -size||py< -size||px>width+size||py>height+size)return null;
  return {x:px,y:py,size};
}

export function hitsKnob(target,x,y,touch=false){
  if(!target)return false;
  // CSS pixels, independent of framebuffer resolution and device pixel ratio.
  const radius=Math.max(touch?29:20,Math.min(85,target.size*1.6+(touch?10:6)));
  return Math.hypot(x-target.x,y-target.y)<=radius;
}

export class Visit{
  constructor(owner,upload){
    this.owner=owner;this.upload=upload;
    this.room=null;this.inside=false;this.near=false;this.reach=0;
    this.opening=false;this.progress=0;this.blocks=[];
  }
  get moving(){return this.progress!==(this.opening?1:0)}
  get open(){return this.opening&&this.progress===1}
  get swing(){return smooth(0,1,this.progress)*Math.PI/2}
  get state(){
    if(!this.room)return '';
    if(this.moving)return this.opening?'opening':'closing';
    return this.open?'open':'closed';
  }
  get target(){
    const p=this.owner;
    return this.moving?null:knobTarget(this.room,this.swing,p.cam,p.canvas.clientWidth,p.canvas.clientHeight);
  }
  sync(){
    const p=this.owner;
    const r=p.mode==='walk'?choose(p.world.props.rooms,...p.foot):null;
    if(this.room!==r){
      if(!r||this.room?.id!==r.id||this.room.key!==r.key){
        this.progress=0;this.opening=false;
      }
      this.room=r;
      if(r){
        const {mesh,blocks}=buildInterior(r);
        this.blocks=blocks;
        this.upload(mesh);
      }else{this.blocks=[];this.upload(null)}
    }
    this.inside=!!r&&contains(r,...p.foot);
    this.near=!!r&&atDoor(r,...p.foot);
    this.reach=0;
    if(r){
      const [x,z]=local(r,...p.foot);
      this.reach=this.inside?1:1-smooth(.90,1.95,Math.hypot(x,z-r.doorZ));
    }
  }
  step(dt){
    if(this.moving)this.progress=Math.min(1,Math.max(0,this.progress+(this.opening?1:-1)*dt/.42));
  }
  toggle(){
    if(!this.room||this.moving)return false;
    if(inSwing(this.room,...this.owner.foot)){
      this.owner.blocked?.();
      return false;
    }
    this.opening=!this.opening;
    this.owner.notify();
    return true;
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
  porch(r){
    const p=this.owner;
    p.foot=outside(r,0,r.doorZ+1.91);p.yaw=r.yaw;p.pitch=-.19;
    p.keys.clear();p.stick=[0,0];
    p.update('walk',r.tower?'hill':'village');
  }
}
