// XYZ float32, normal snorm8, finish uint8, RGB + material uint8. Still 20 B/vertex.
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const mul=(a,t)=>a.map(v=>v*t);
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=([x,y,z],[i,j,k])=>[y*k-z*j,z*i-x*k,x*j-y*i];
export const unit=a=>mul(a,1/(Math.hypot(...a)||1));
export const clamp=(t,a=0,b=1)=>Math.min(b,Math.max(a,t));
export const mix=(a,b,t)=>a+(b-a)*t;
export const lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
export function smooth(a,b,v){
  const t=clamp((v-a)/(b-a));
  return t*t*(3-2*t);
}
export function rgb(v) {
  const n = typeof v==='string' ? parseInt(v.slice(1),16) : v;
  return [(n>>16)&255,(n>>8)&255,n&255];
}
export function tint(a,b,t) {
  const [x,y,z]=lerp(rgb(a),rgb(b),clamp(t));
  return Math.round(x)*65536+Math.round(y)*256+Math.round(z);
}
export class Mesh {
  constructor(capacity=4096) {
    this.size=0;
    this.resize(capacity*60);
  }
  resize(bytes){
    const old=this.data;
    this.data = new Uint8Array(bytes);
    if(old)this.data.set(old);
    this.floats=new Float32Array(this.data.buffer);
  }
  tri(a,b,c,color,kind=0,finish=0){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
    const l=Math.sqrt(x*x+y*y+z*z);
    if (!Number.isFinite(l)) throw new Error('形状の座標が不正です');
    if(l<1e-10)return;
    if(this.size>=400000)throw new Error('形状の上限を超えました');
    const start = this.size++*60;
    if(start+60>this.data.length)this.resize(this.data.length*2);
    const f=this.floats,d=this.data,inv=127/l;
    const r=Math.round(x*inv),g=Math.round(y*inv),m=Math.round(z*inv);
    const col=typeof color==='string'?parseInt(color.slice(1),16):color;
    for(let i=0;i<3;i++){
      const v=i===0?a:i===1?b:c, j=start+i*20,k=j>>2;
      f[k]=v[0];f[k+1]=v[1];f[k+2]=v[2];
      d[j+12]=r;d[j+13]=g;d[j+14]=m;
      d[j+15]=typeof finish==='number'?finish:finish[i];
      d[j+16]=col>>16;d[j+17]=col>>8;d[j+18]=col;d[j+19]=kind;
    }
  }
  get bytes(){return this.data.subarray(0,this.size*60)}
}

const palettes={
  spring: [0x8dbc68,0xc4d878,0x418765,0xf4ddad,0xefd398,0x94887c],
  summer: [0x6bae58,0xb4ce61,0x337d52,0xfbe3ae,0xe4c585,0x878683],
  autumn: [0xbe9e51,0xe1bc60,0x8d793e,0xffdfa0,0xf1cb89,0x887566],
  winter: [0xe8f1f8,0xfffdfa,0x9dc1d2,0xd0e4e8,0xb6cbd7,0x818791]
};

export function ground(island,recipe){
  const n=216, resolution=n+1, side=136, delta=side/n;
  const mesh=new Mesh(2*n*n), grid=[],tex=new Uint8Array(resolution*resolution*2);
  const {height,road}=island;
  const [grass,lime,dark,beach,path,rock]=palettes[recipe.season];
  const field=(x,z)=>Math.sin(.16*x+.24*z+Math.sin(z*.42))*.4+Math.sin(.48*x-.31*z)*.22+Math.cos(z*.96+x*.11)*.09;
  const seed=recipe.seed;
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=i*delta-68,z=j*delta-68,y=height(x,z);
    tex[(j*resolution+i)*2+1]=Math.round(clamp(road(x,z)/4)*255);
    tex[(j*resolution+i)*2]=Math.round(clamp(.5+y/12)*255);
    grid.push([x,y,z]);
  }
  function face(a,b,c){
    const h=(a[1]+b[1]+c[1])/3;
    if(h<-.3)return;
    const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3;
    const r=Math.sin(x*414+z*132+seed*.039)*43758.545;
    const grain=r-Math.floor(r)-.5;
    const slope=Math.hypot(a[1]-b[1],a[1]-c[1])/delta;
    const noise=field(x,z);
    const col=tint(grass,lime,.32+noise*.63+grain*.14);
    let t=tint(col,dark,smooth(.25,1.6,slope)*.77);
    t=tint(t,rock,smooth(.62,1.13,slope+grain*.21));
    t=tint(t,beach,1-smooth(.42,.98,h+noise*.17+grain*.11+slope*.28));
    mesh.tri(a,b,c,t,3);
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*resolution+i,a=grid[k],b=grid[k+1],c=grid[k+resolution],d=grid[k+resolution+1];
    if((i^j)&1){face(a,c,b);face(d,b,c)}else{face(c,d,a);face(b,a,d)}
  }
  // Shade the very same triangles with continuous normals. Take derivatives
  // before packing the height texture, which saturates above six metres.
  const slopes=new Uint8Array(resolution*resolution*2);
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const k=j*resolution+i;
    const dx=grid[i?k-1:k][1]-grid[i<n?k+1:k][1];
    const dz=grid[j?k-resolution:k][1]-grid[j<n?k+resolution:k][1];
    const inv=127/Math.hypot(dx,2*delta,dz);
    slopes[2*k]=128+Math.round(dx*inv);
    slopes[2*k+1]=128+Math.round(dz*inv);
  }
  return {mesh,tex,resolution,slopes};
}
