// One on-demand, world-space mesh. X points to the right from the doorway,
// Z towards the street, Y from the finished floor. No model or texture downloads.
import {Mesh,cross,unit,sub} from './geometry.mjs';
import {outside} from './rooms.mjs';
import {homeFurnish} from './home-furnish.mjs';
import {towerFurnish} from './tower-furnish.mjs';

const tau=Math.PI*2, oak=0xad683b, dark=0x683b29, trim=0xf8e4bc;
const panel=[0xe6c594,0xbad7cc,0xf6cead,0xefe1bf];
const wood=[0xb97946,0xc68b57,0xc1814d,0xb97e49];
// Drawing hints occupy a separate byte from the door and collision tags.
// Each board's grain follows its longest axis in room space.
export const roomFinish=Object.freeze({
  WOOD_X:10,WOOD_Y:11,WOOD_Z:12,PLASTER:13,FABRIC:14,
  GOUACHE:15,GLAZE:16,SEEDS:17,STUDIO_TABLE:18,CANVAS:19
});
const timber=new Set([oak,dark,...wood,0xb98457,0x537770,0x955739,
  0x663c2f,0xa45b36,0xd88c4e,0x643a29,0xb36835,0xe9a759]);
function surface(col,k,x,y,z){
  if(k===0)return col===oak||col===trim?2:1; // Exposed sill or stucco.
  if(!timber.has(col))return 0;
  return y>Math.max(x,z)?roomFinish.WOOD_Y:x>z?roomFinish.WOOD_X:roomFinish.WOOD_Z;
}
function tools(r){
  const mesh=new Mesh(r.tower?4096:5050),blocks=[];
  const xyz=([x,y,z])=>{const [a,b]=outside(r,x,z);return [a,y+r.floor,b]};
  const tri=(a,b,c,col,k=6,finish=0)=>mesh.tri(xyz(a),xyz(b),xyz(c),col,k,finish);
  const quad=(a,b,c,d,col,k,finish)=>{tri(a,b,c,col,k,finish);tri(c,d,a,col,k,finish)};
  function solid(p,col,k,finish){
    for(const [a,b,c,d] of [[4,5,7,6],[1,0,2,3],[5,1,3,7],[0,4,6,2],[2,6,7,3],[0,1,5,4]])
      quad(p[a],p[b],p[c],p[d],col,k,finish);
  }
  function box(x,y,z,w,h,d,col,yaw=0,k=6,finish){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const p=Array.from({length:8},(_,i)=>{
      const dx=(i&1?w:-w)/2,dz=(i&4?d:-d)/2;
      return [x+c*dx+s*dz,y+(i&2?h:-h)/2,z-s*dx+c*dz];
    });
    solid(p,col,k,finish??surface(col,k,Math.abs(c)*w+Math.abs(s)*d,h,Math.abs(s)*w+Math.abs(c)*d));
  }
  function beam(a,b,radius,col,k=6){
    const t=unit(sub(b,a)),u=unit(cross(t,Math.abs(t[1])>.95?[1,0,0]:[0,1,0])),v=cross(t,u);
    solid(Array.from({length:8},(_,i)=>(i&4?b:a).map((n,j)=>
      n+radius*((i&1?1:-1)*u[j]+(i&2?1:-1)*v[j]))),col,k,surface(col,k,...t.map(Math.abs)));
  }
  function rod(x,y,z,b,t,h,col,k=6,n=10,finish=0){
    const ring=(i,r,h)=>[x+r*Math.sin(i*tau/n),y+h,z+r*Math.cos(i*tau/n)];
    for(let i=0;i<n;i++){
      const a=ring(i,b,0),q=ring(i+1,b,0),p=ring(i+1,t,h),d=ring(i,t,h);
      quad(a,q,p,d,col,k,finish);tri([x,y,z],q,a,col,k,finish);tri([x,y+h,z],d,p,col,k,finish);
    }
  }
  function orb(x,y,z,w,h,d,col,k=6){
    const at=(i,j)=>{
      const a=i*tau/8,t=j*tau/8;
      return [x+w*Math.sin(a)*Math.cos(t),y+h*Math.sin(t),z+d*Math.cos(a)*Math.cos(t)];
    };
    for(let i=0;i<8;i++)for(let j=-2;j<2;j++)
      quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),col,k);
  }
  const block=(x,z,w,d,yaw=0)=>blocks.push({x,z,w,d,c:Math.cos(yaw),s:Math.sin(yaw)});
  return {mesh,blocks,box,beam,rod,orb,tri,quad,block,finish:roomFinish};
}

function house(r,t){
  const {box}=t;
  const paint=panel[r.index-1];
  // Detach the infill in the ground-floor windows. The original shutters,
  // bars and flowerboxes stay put, including any individual tint edits.
  const ceiling=2.40,wallTop=r.h-.17;
  function wall(yaw,distance,width,openings){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    function slab(a,b,bottom,top,depth=.12,inset=0,color=r.color,kind=0){
      if(top<=bottom||b<=a)return;
      const x=(a+b)/2,z=distance-inset;
      box(x*c+z*s,(bottom+top)/2,z*c-x*s,b-a,top-bottom,depth,color,yaw,kind,
        kind===6&&color===paint?roomFinish.PLASTER:undefined);
    }
    function section(a,b,low,high){
      slab(a,b,low,high);
      const y=Math.min(ceiling,high);
      slab(a,b,low,y,.016,.065,paint,6);
      if(low<.1){
        slab(a,b,low,.15,.036,.08,dark,6);
        slab(a,b,.15,.575,.023,.077,r.index===2?0x537770:0xb98457,6);
        slab(a,b,.56,.61,.05,.088,oak,6);
      }
      if(high>2.32)slab(a,b,2.30,2.40,.06,.085,dark,6);
    }
    let left=-width/2;
    for(const center of openings){
      const door=yaw===0&&center===0,rad=door?.43:.34;
      const a=center-rad,b=center+rad,low=door?0:.755,high=door?1.88:1.635;
      section(left,a,-.018,wallTop);
      if(!door)section(a,b,-.018,low);
      section(a,b,high,wallTop);
      for(const x of [a-.034,b+.034]){
        slab(x-.035,x+.035,low-.05,high+.053,.224,0,door?r.frame:trim);
        slab(x-.046,x+.046,low-.07,high+.076,.054,.103,dark,6);
      }
      slab(a-.09,b+.09,high,high+.075,.231,0,door?r.frame:trim);
      slab(a-.10,b+.10,high+.009,high+.097,.054,.104,oak,6);
      if(!door)slab(a-.115,b+.115,low-.064,low,.35,.04,oak,6);
      left=b;
    }
    section(left,width/2,-.018,wallTop);
  }
  wall(0,1.54,4,[-1.25,0,1.25]);
  wall(Math.PI,1.54,4,[-1.012,1.012]);
  wall(Math.PI/2,1.94,2.96,[.03]);
  wall(-Math.PI/2,1.94,2.96,[-.03]);
  for(let j=0;j<16;j++)box(-1.875+j*.25,-.012,.025,.248,.024,3.17,wood[j%4]);
  box(0,ceiling+.034,0,3.82,.068,3.02,0xf5deb0,0,6,roomFinish.PLASTER);
  for(const z of [-1.33,0,1.33])box(0,ceiling-.045,z,3.8,.106,.12,dark);
  for(const x of [-1.83,1.83])for(const z of [-1.43,1.43])
    box(x,1.2,z,.103,2.4,.104,oak);
  homeFurnish(r,t);
}

function tower(r,t){
  const {rod,box,quad}=t,ceil=2.50,R=r.radius;
  // Loft the outer frustum around four real openings. The inner lining
  // remains cylindrical to leave usable space for the room's furniture.
  const radius=y=>r.foot+(.13+y)*(r.head-r.foot)/r.h;
  const at=(a,y,d)=>[Math.sin(a)*d,y,Math.cos(a)*d];
  const paint=({mill:0xe3bd86,beacon:0xc0d9cf,observatory:0x415878})[r.key];
  function segment(a,b,y,h){
    if(h<=y)return;
    quad(at(a,y,radius(y)),at(b,y,radius(y)),at(b,h,radius(h)),at(a,h,radius(h)),r.color,0,1);
    const top=Math.min(h,ceil);
    if(top<=y)return;
    quad(at(a,y,R),at(a,top,R),at(b,top,R),at(b,y,R),paint,6,roomFinish.PLASTER);
    for(const [v,w,d,col] of [[-.01,.16,.042,dark],[.16,.64,.024,0x955739],[.64,.692,.041,oak],[2.34,2.47,.046,dark]]){
      if(y>w||top<v)continue;
      quad(at(a,v,R-d),at(a,w,R-d),at(b,w,R-d),at(b,v,R-d),col);
    }
  }
  const face=r.h-.13;
  for(let i=0;i<4;i++){
    const yaw=i*tau/4,rad=i?.34:.48,angle=Math.asin(rad/R);
    const a=yaw-angle,b=yaw+angle,low=i?1.06:0,high=i?1.94:1.88;
    const end=yaw+tau/4-Math.asin((i===3?.48:.34)/R);
    const step=(end-b)/6;
    for(let j=0;j<6;j++)segment(b+j*step,b+(j+1)*step,-.01,face);
    for(let j=0;j<3;j++){
      const l=a+j*2*angle/3,u=l+2*angle/3;
      if(i)segment(l,u,-.01,low);
      segment(l,u,high,face);
      for(const y of i?[low,high]:[high])
        quad(at(l,y,R),at(u,y,R),at(u,y,radius(y)),at(l,y,radius(y)),oak);
    }
    const trimColor=i?oak:r.frame;
    for(const v of [a,b]){
      quad(at(v,low,R),at(v,high,R),at(v,high,radius(high)),at(v,low,radius(low)),trimColor);
    }
    const frame=(x,y,w,h,d,z,color)=>{
      const c=Math.cos(yaw),s=Math.sin(yaw);
      box(c*x+s*z,y,c*z-s*x,w,h,d,color,yaw);
    };
    const z=Math.sqrt(R*R-rad*rad);
    for(const sign of [-1,1])frame(sign*(rad+.035),(low+high)/2,.083,high-low+.06,.12,z,trimColor);
    frame(0,high+.025,2*rad+.20,.115,.15,z,trimColor);
    if(i){
      frame(0,low-.033,2*rad+.23,.075,.24,z,oak);
      frame(0,1.5,.038,.91,.042,z+.044,trim);
      frame(0,1.52,.69,.05,.05,z+.044,trim);
    }else{
      for(const sign of [-1,1])frame(sign*.536,.938,.128,1.896,r.foot-z+.033,(r.foot+z)/2,r.frame);
      frame(0,1.941,1.21,.132,r.foot-z+.03,(r.foot+z)/2,r.frame);
    }
  }
  rod(0,-.88,0,r.foot+.149,r.foot+.08,.857,0xa7967b,0,24);
  rod(0,-.025,0,r.foot+.073,r.foot+.073,.025,0xb47a49,6,32);
  for(let j=-7;j<=7;j++){
    const x=j*.22,d=R*R-x*x;
    if(d>.01)box(x,.0001,0,.008,.001,2*Math.sqrt(d),0x74452d);
  }
  rod(0,ceil,0,R+.02,R+.02,.04,r.key==='observatory'?0x27394e:0xe7c895,6,32);
  towerFurnish(r,t);
}

export function buildInterior(room){
  const t=tools(room);
  if(room.tower)tower(room,t);else house(room,t);
  // Mirror the evaluated Little L knob onto the inside of the moving leaf.
  // Both knobs turn with the original door. No change to the exported source.
  if(room.knob){
    const {x,y,z,radius:d,color}=room.knob;
    t.orb(x,y,room.doorZ-z,d,d,d,color,room.index*16+8+7);
  }
  if(t.mesh.size>6500)throw Error('室内の描画上限を超えました');
  return {mesh:t.mesh,blocks:t.blocks};
}
