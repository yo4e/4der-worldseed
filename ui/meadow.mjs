// Small clumps rooted in the same elevation and road fields as the walker.
// These are only a surface treatment, never new world objects or collisions.
import {Mesh,tint,smooth} from '../lib/geometry.mjs';
import {woodland} from '../lib/vegetation.mjs';

function stream(seed){
  let n=seed;
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}

// Layer 4 = short turf, 5 = tall blades, 6 = oats, 7 = daisies. The lower
// edge of the atlas is v=0. Each tuft is drawn once, in the browser.
export function paintGrass(g,layer){
  const rnd=stream(99+layer);
  const ellipse=(x,y,a,b,angle,color)=>{
    g.fillStyle=color;
    g.beginPath();g.ellipse(x,y,a,b,angle,0,2*Math.PI);g.fill();
  };
  for(let i=0;i<66;i++){
    const x=45+rnd()*160,dx=(x-126)*.34+(rnd()-.41)*56;
    const y=(.36+.61*rnd())*(layer===4?196:226)*(1-.66*Math.abs(x-126)/125);
    const w=1.1+2*rnd(),h=x+dx*.23;
    const grad=g.createLinearGradient(0,4,0,y);
    grad.addColorStop(0,'#36391a');
    grad.addColorStop(.48,rnd()<.36?'#708234':'#86963d');
    grad.addColorStop(1,['#d9c06b','#c0c866','#829341','#d9d781','#aec149'][i%5]);
    g.fillStyle=grad;g.beginPath();g.moveTo(x-w,0);
    g.quadraticCurveTo(h-w,.66*y,x+dx,y);
    g.quadraticCurveTo(h+w,.61*y,x+w,0);g.fill();
  }
  const wheat=layer===6;
  for(let i=0;i<(wheat?7:layer===7?6:0);i++){
    const x=34+160*rnd(),y=121+108*rnd(),u=x+rnd()*48;
    g.strokeStyle='#a6a559';g.lineWidth=1.7;
    g.beginPath();g.moveTo(x,0);g.quadraticCurveTo(x-11,y*.71,u,y);g.stroke();
    if(wheat){
      for(let j=0;j<9;j++)ellipse(u+(j%2?2:-2)-j*.86,y-j*2.8,1.6,5.8,
        j%2?.64:.08,j%3?'#cbb16a':'#f7db90');
    }else{
      for(let j=0;j<9;j++){
        const a=j*.698;
        ellipse(u+6*Math.cos(a),y+4*Math.sin(a),5.1,2.2,a,'#fffbea');
      }
      ellipse(u,y,4.3,3.7,0,'#ffc035');
    }
  }
}

// In Low-poly, a few of the same cells carry bold, folded leaves.
function tuft(mesh,x,y,z,h,angle,autumn){
  for(let i=0;i<5;i++){
    const a=angle+2.4*i,l=.21*h*(1+i*.49),s=Math.sin(a),c=Math.cos(a);
    const tip=[x+l*c,y+h*(.76-.085*i),z+l*s];
    const base=[x+.11*c,y-.062,z+.11*s],w=.16*h;
    const left=[base[0]+s*w,y-.035,base[2]-c*w];
    const right=[base[0]-s*w,y-.035,base[2]+c*w];
    const fold=[base[0]+c*w*.62,y-.034,base[2]+s*w*.62];
    const paint=autumn?0xaa7627:0x41823f;
    mesh.tri(left,fold,tip,tint(paint,0xd7da55,.13*i),1);
    mesh.tri(fold,right,tip,tint(paint,0x25432e,.10*i),1);
  }
}

export function meadowMesh({island,props,positions,book},realistic=true){
  const {seed,season}=book.recipe;
  if(season==='winter')return new Mesh(1);
  const {height,road,sites:{garden,hill,port}}=island;
  const homes=props.homes.map(h=>({...h,c:Math.cos(h.yaw),s:Math.sin(h.yaw)}));
  const works=Object.values(positions);
  function tended(x,z){
    if(Math.abs(x-port.x)<1.8&&z>port.z-1.1&&z<port.z+8.6)return true;
    if(Math.abs(x-garden.x)<2.63&&Math.abs(z-garden.z-3)<.94)return true;
    if(Math.hypot(x-hill.x,z-hill.z)<2.92)return true;
    for(const h of homes){
      const u=x-h.x,v=z-h.z;
      if(Math.abs(u*h.c-v*h.s)<h.width/2+.52&&
         Math.abs(u*h.s+v*h.c-.41)<h.depth/2+.82)return true;
    }
    return works.some(([a,,b])=>Math.abs(x-a)<2.6&&Math.abs(z-b)<2.6);
  }
  const mesh=new Mesh(realistic?68000:6500),step=.39;
  const green=season==='autumn'?0xffb67f:season==='spring'?0xc8f4c2:0xafce9e;
  for(let j=0;j<340;j++)for(let i=0;i<340;i++){
    // Separate streams per cell keep a new work from shifting distant blades.
    const key=seed^Math.imul(i+j*340,0x9e3779b9);
    if(!realistic&&(key>>>26)!==0)continue;
    const r=stream(key);
    const x=(i+r()-170)*step,z=(j+r()-170)*step,y=height(x,z);
    if(y<.68||tended(x,z))continue;
    const path=road(x,z);
    if(path<.94+r()*.37)continue;
    const patch=.52+.20*Math.sin(.87*x+.44*z)+.19*Math.cos(.35*x-.82*z)+.09*Math.cos(2.7*z+x);
    if(r()>.62+.55*patch)continue;
    const a=r()*Math.PI,rad=.26+.18*r(),dx=rad*Math.cos(a),dz=rad*Math.sin(a);
    const y0=height(x-dx,z-dz),y1=height(x+dx,z+dz);
    if(Math.abs(y1-y0)>.39)continue;
    const type=patch<.29?4:r()<.125?7:r()<.19?6:5;
    const k=4*type;
    const h=(.18+.29*r()+.19*patch)*Math.min(1,.5+(path-.94)*1.3);
    if(!realistic){
      tuft(mesh,x,y,z,h*1.11,a,season==='autumn');
      continue;
    }
    const col=tint(green,0xffe7bb,.39*patch);
    const p=[x-dx,y0-.075,z-dz],q=[x+dx,y1-.075,z+dz];
    const b=[p[0]+.05,p[1]+h,p[2]-.04],c=[q[0]+.05,q[1]+h,q[2]-.04];
    mesh.tri(p,q,c,col,5,[k,k+1,k+3]);mesh.tri(p,c,b,col,5,[k,k+3,k+2]);
  }
  return mesh;
}

// Soft contact under the current lots and tree roots. This small overhead
// mask affects diffuse skylight, independent of the moving cast shadows.
export function contactMap({island,book,trees,props}){
  const n=512,pixels=new Uint8Array(n*n).fill(255),scale=n/136;
  function stamp(x,z,rx,rz,yaw,spread,amount){
    const c=Math.cos(yaw),s=Math.sin(yaw),extent=Math.hypot(rx,rz)+spread;
    const x0=Math.max(0,Math.floor((x-extent+68)*scale)),x1=Math.min(n,Math.ceil((x+extent+68)*scale));
    const z0=Math.max(0,Math.floor((z-extent+68)*scale)),z1=Math.min(n,Math.ceil((z+extent+68)*scale));
    for(let i=x0;i<x1;i++)for(let j=z0;j<z1;j++){
      const u=(i+.5)/scale-68-x,v=(j+.5)/scale-68-z;
      const a=Math.max(0,Math.abs(c*u-s*v)-rx),b=Math.max(0,Math.abs(s*u+c*v)-rz);
      pixels[j*n+i]*=1-amount*(1-smooth(0,spread,Math.hypot(a,b)));
    }
  }
  for(const t of [...woodland(island,book.recipe),...trees]){
    stamp(t.x,t.z,0,0,0,t.width?1.5*t.width:3,.18);
    stamp(t.x,t.z,0,0,0,.75,.51);
  }
  for(const h of props.homes)stamp(h.x,h.z,h.width/2,h.depth/2,h.yaw,1.17,.48);
  const tower=props.rooms.find(r=>r.tower);
  if(tower)stamp(tower.x,tower.z,.77,.77,0,2.4,.52);
  const g=island.sites.garden;
  stamp(g.x,g.z+3,1.81,.34,0,.72,.37);
  return {n,pixels};
}
