import {add,sub,mul,unit,lerp,clamp,smooth} from '../lib/geometry.mjs';
import {allowed,local,roomFloor} from '../lib/rooms.mjs';
import {scrollIntent} from './scroll.mjs';
import {Visit,hitsKnob} from './visit.mjs';
import {camera} from './render.mjs';

export function floor(world,x,z){
  const p=world.props.pier;
  if(p && Math.abs(x-p.x)<p.halfWidth && z>=p.minZ && z<=p.maxZ)return p.y;
  const land=world.island.height(x,z);
  for(const r of world.props.rooms??[]){
    if(Math.abs(x-r.x)>3||Math.abs(z-r.z)>3)continue;
    const y=roomFloor(r,x,z,land);
    if(y!==land)return y;
  }
  return land;
}
export function clear(world,x,z,visit=null){
  const {hill,garden}=world.island.sites;
  const active=visit?.room;
  if(active&&!visit.open){
    // Stop a forward approach where the handle is still in view. A visitor
    // already closer can always back away or move sideways.
    const [u,v]=local(active,x,z);
    if(Math.abs(u)<.55&&v>active.doorZ&&v<active.doorZ+1.13&&
       v<local(active,...visit.owner.foot)[1]-1e-7)return false;
  }
  if(active&&!allowed(active,visit.blocks,x,z,visit.open))return false;
  const tower=world.props.rooms?.find(r=>r.tower)??hill;
  if(!active?.tower&&Math.hypot(x-tower.x,z-tower.z)<2.29)return false;
  if(Math.abs(x-garden.x)<1.55&&Math.abs(z-garden.z-3)<.6)return false;
  for(const t of world.trees)if(Math.hypot(t.x-x,t.z-z)<.38)return false;
  for(const h of world.props.homes){
    if(active?.id===h.id)continue;
    const dx=x-h.x,dz=z-h.z,c=Math.cos(h.yaw),s=Math.sin(h.yaw);
    if(Math.abs(dx*c-dz*s)<h.width/2+.18&&Math.abs(dx*s+dz*c)<h.depth/2+.18)return false;
  }
  return true;
}

export function trail(points) {
  const p=[points[0]];
  for(let i=1;i<points.length;i++) if(Math.hypot(...sub(points[i],p.at(-1)))>.001)p.push(points[i]);
  const lengths=[0];
  for(let i=1;i<p.length;i++)lengths.push(lengths[i-1]+Math.hypot(...sub(p[i-1],p[i])));
  const total=lengths.at(-1);
  function at(d){
    if(d<=0)return p[0];if(d>=total)return p.at(-1);
    const i=lengths.findIndex(v=>v>=d);
    return lerp(p[i-1],p[i],(d-lengths[i-1])/(lengths[i]-lengths[i-1]));
  }
  return {total,at};
}

export class Explorer{
  constructor(canvas,notify,upload=()=>{}){
    this.visit=new Visit(this,upload);
    this.canvas=canvas;
    this.keys=new Set();
    this.stick=[0,0];
    this.notify=notify;
    this.mode='orbit';
    this.bind();
  }
  attach(world,reset=false){
    const old=this.world;this.world=world;
    if(!old||reset)this.home();
    else if(this.visit.reattach(old))return;
    else if(old.island!==world.island){
      if(this.mode==='tour')this.tour(this.site);
      else if(this.mode==='walk')this.walk(this.site||'port');
      else if(this.site)this.focus(this.site);
      else this.home();
    }
  }
  update(mode,site){
    this.mode=mode;this.site=site;this.visit.sync();this.notify();
  }
  home(){
    // Keep a long southern tip and its harbour clear of the command bar.
    const {x,z}=this.world.island.sites.port;
    const reach=clamp((z+.17*x-20)/22);
    this.center=[0,2,13*reach];this.yaw=.17;this.pitch=.56;
    this.radius=1+.125*reach;
    this.update('orbit',null);
  }
  focus(site){
    const p=this.world.island.sites[site];
    const [h,r,yaw,tilt]=({hill:[4.9,20,.27,.12],village:[2,18,.22,.43],port:[1.2,15,.03,.34],garden:[2.5,11,.03,.13]})[site];
    this.center=[p.x,p.y+h,p.z+(site==='port'?2:site==='garden'?-1.1:0)];
    this.radius=r;this.yaw=yaw;this.pitch=tilt;
    this.update('orbit',site);
  }
  walk(site='port'){
    const {port,hill,village,garden}=this.world.island.sites;
    const p={port,hill,village,garden}[site];
    const start={port:[0,6],hill:[.6,3.92],village:[0,.2],garden:[0,1.9]}[site];
    this.foot=[p.x+start[0],p.z+start[1]];
    this.yaw=site==='hill'?.14:site==='port'?Math.sign(port.x-hill.x)*.18:0;this.pitch=site==='hill'?.44:site==='garden'?.08:-.039;
    if(site==='port'&&!this.world.props.pier)this.foot=[p.x,p.z];
    this.update('walk',site);
  }
  tour(site){
    if(site==='port')site='village';
    this.path=trail(this.world.island.routes[site]);
    this.distance=0;this.paused=false;
    this.update('tour',site);
  }
  disembark(){
    if(this.mode!=='tour')return;
    const {eye,forwardV:f}=this.cam;
    this.foot=[eye[0],eye[2]];
    this.yaw=Math.atan2(-f[0],-f[2]);this.pitch=Math.asin(f[1]);
    this.update('walk',this.site);
  }
  move(dt){
    const k=code=>+(this.keys.has('Key'+code)||this.keys.has('Arrow'+({W:'Up',A:'Left',S:'Down',D:'Right'})[code]));
    const f=k('W')-k('S')-this.stick[1],r=k('D')-k('A')+this.stick[0];
    this.visit.step(dt);
    if(!f&&!r)return;
    if(this.mode==='tour')this.disembark();
    if(this.mode!=='walk')this.walk(this.site||'port');
    const a=this.yaw,speed=(this.keys.has('ShiftLeft')?6:3.65-this.visit.reach*1.93)*dt/Math.max(1,Math.hypot(f,r));
    const dx=(Math.cos(a)*r-Math.sin(a)*f)*speed,dz=(-Math.sin(a)*r-Math.cos(a)*f)*speed;
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.052));
    for(let i=0;i<steps;i++){
      this.visit.sync();
      const [x,z]=this.foot,h=floor(this.world,x,z);
      const a=dx/steps,b=dz/steps;
      // Slide along the building's own axes. Sliding on global X/Z can
      // deflect a straight approach to a rotated door into the jamb.
      const {c,s}=this.visit.room??{c:1,s:0};
      const u=a*c-b*s,v=a*s+b*c;
      for(const [nx,nz] of [[x+a,z+b],[x+u*c,z-u*s],[x+v*s,z+v*c]]){
        if(Math.abs(x-nx)+Math.abs(z-nz)<1e-8)continue;
        const next=floor(this.world,nx,nz);
        if(next>.01&&Math.abs(next-h)<.25+1.2*Math.hypot(x-nx,z-nz)&&clear(this.world,nx,nz,this.visit)){
          this.foot=[nx,nz];break;
        }
      }
    }
  }
  frame(dt){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    const aspect=w/h;
    this.move(dt);
    this.visit.sync();
    let eye,aim,fov=.82;
    const c=Math.cos(this.pitch),s=Math.sin(this.pitch);
    const axis=[Math.sin(this.yaw)*c,s,Math.cos(this.yaw)*c];
    if(this.mode==='orbit'){
      const r=this.site?this.radius*Math.max(1,Math.min(1.55,1/aspect)):
        this.radius*Math.max(104,141/aspect);
      aim=this.center;
      eye=add(aim,mul(axis,r));
      eye[1]=Math.max(eye[1],this.world.island.height(eye[0],eye[2])+1.35,1.45);
    }else if(this.mode==='walk'){
      const [x,z]=this.foot;
      const reach=this.visit.reach;
      eye=[x,floor(this.world,x,z)+1.63-.18*reach,z];
      aim=add(eye,[-axis[0],s,-axis[2]]);
      fov=1.11+reach*(aspect<1? .46:.19);
    }else{
      const end=Math.max(1,this.path.total-(this.site==='hill'?3.9:1.4));
      if(!this.paused)this.distance=Math.min(end,this.distance+dt*3.8);
      const d=this.distance;
      const [x,,z]=this.path.at(d), [tx,ty,tz]=this.path.at(d+4.8);
      const offset=this.site==='hill'?3.2:this.site==='garden'?1.7:1.44;
      eye=[x,this.world.island.height(x,z)+1.66,z];
      aim=[tx,ty+1.45+smooth(end-6,end,d)*(offset-1.45),tz];
      fov=1.08;
      this.fraction=d/end;
    }
    this.cam=camera(eye,aim,w,h,fov);
    if(this.mode==='tour'&&this.fraction>=1)this.disembark();
    return this.cam;
  }
  zoom(scale){
    if(this.mode!=='orbit')return;
    this.radius=this.site?clamp(this.radius*scale,4,100):clamp(this.radius*scale,.12,1.72);
    this.notify();
  }
  bind(){
    const canvas=this.canvas,pointers=new Map();
    const pinch=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
    const hit=e=>{
      const rect=canvas.getBoundingClientRect();
      return hitsKnob(this.visit.target,e.clientX-rect.left,e.clientY-rect.top,e.pointerType!=='mouse');
    };
    const cancel=e=>pointers.delete(e.pointerId);
    canvas.onpointercancel=canvas.onlostpointercapture=cancel;
    canvas.onpointerup=e=>{
      const p=pointers.get(e.pointerId);
      cancel(e);
      if(p?.door&&!p.drag&&p.door===this.visit.room&&
          Math.hypot(e.clientX-p.ox,e.clientY-p.oy)<=p.slop&&hit(e)){
        this.visit.toggle();canvas.style.cursor='';
      }
    };
    canvas.onpointerdown=e=>{
      canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
      for(const p of pointers.values())p.door=null;
      const door=!pointers.size&&e.button===0&&hit(e)?this.visit.room:null;
      pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY,
        door,slop:e.pointerType==='mouse'?5:11,drag:false});
    };
    canvas.onpointermove=e=>{
      if(!pointers.has(e.pointerId)){
        if(e.pointerType==='mouse')canvas.style.cursor=hit(e)?'pointer':'';
        return;
      }
      const p=pointers.get(e.pointerId);
      if(p.door&&!p.drag&&Math.hypot(e.clientX-p.ox,e.clientY-p.oy)<=p.slop)return;
      p.drag=true;canvas.style.cursor='';
      const before=pointers.size===2?pinch():0;
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      p.x=e.clientX;p.y=e.clientY;
      if(before){this.zoom(before/Math.max(1,pinch()));return}
      if(this.mode==='tour')this.disembark();
      const orbit=this.mode==='orbit';
      const factor=(e.pointerType==='touch'?.006:.0042);
      this.yaw-=dx*factor;
      this.pitch=clamp(this.pitch+dy*factor*(orbit?1:-1),orbit?.067:-1.34,1.41);
    };
    let last;
    canvas.addEventListener('wheel',e=>{
      last=scrollIntent(e,last);
      if(last.axis==='x'){
        e.preventDefault();
        if(!last.turn)return;
        if(this.mode==='tour')this.disembark();
        this.yaw-=last.turn;
        canvas.style.cursor='';
      }else if(this.mode==='orbit'&&last.axis==='y'){
        e.preventDefault();this.zoom(last.zoom);
      }
    },{passive:false});
    window.addEventListener('keydown',e=>{
      if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||document.querySelector('dialog[open]'))return;
      if(e.code==='Escape')this.home();
      if(e.code==='KeyE'&&!e.repeat&&(this.visit.near||this.visit.inside)){
        e.preventDefault();this.visit.toggle();
      }
      if(/^(Key[WASD]|Arrow(Left|Right|Up|Down)|ShiftLeft)$/.test(e.code)){this.keys.add(e.code);e.preventDefault()}
    });
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>{pointers.clear();this.keys.clear();this.stick=[0,0]});
  }
}
