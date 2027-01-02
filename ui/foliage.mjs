// Four original, seeded sprays. Each is drawn once, then shared by all the
// trees. The shadow map samples the same silhouettes as the colour pass.
export const foliageVS=`
out vec3 sprigUV;
void setFoliage(float code){
  sprigUV=vec3(mod(code,2.),mod(floor(code*.5),2.),floor(code*.25));
}
`;

export const foliageFS=`
in vec3 sprigUV;
uniform highp sampler2DArray sprigs;
vec4 sampleFoliage(){
  bool tree=sprigUV.z<4.;
  vec4 texel=texture(sprigs,sprigUV,tree?-.7:-1.08);
  // Narrow, widely spaced twigs near the eye. Ease the cutout only as
  // individual leaves become smaller than a pixel in a distant crown.
  float cover=tree?mix(1.04,1.76,smoothstep(.075,.47,length(fwidth(sprigUV.xy)))):1.05;
  // Un-premultiply after filtering, so fine leaves don't acquire black edges.
  return vec4(1.32*texel.rgb/max(.12,texel.a),texel.a*cover);
}
`;

function paintSpray(ctx,layer){
  // Draw from heel to tip in texture coordinates, with the heel at v=0.
  let seed=1597+layer;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const tint=l=>`rgb(${Math.round(l*1.02)},${Math.round(l)},${Math.round(l*.88)})`;
  function stem(x,y,u,v,r,l){
    ctx.lineWidth=r;ctx.strokeStyle=tint(l);
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
  }
  function leaf(x,y,angle,len,width,shade){
    ctx.save();
    ctx.translate(x,y);ctx.rotate(angle);
    // Two asymmetric halves meet along the midrib.
    for(const side of [-1,1]){
      const w=side*width;
      ctx.fillStyle=tint(shade+(side===1?13:-9));
      ctx.beginPath();ctx.moveTo(0,0);
      ctx.bezierCurveTo(len*.21,w,len*.5,w,len,0);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.lineCap='round';
  // The two deciduous sprays have different sizes and density of leaf.
  const needles=layer>=2, slim=layer===3;
  const levels=needles?14:layer===0?9:7;
  let x=128,y=1;
  for(let j=0;j<levels;j++){
    const t=j/levels, nx=x+(rand()-.49)*10, ny=10+(j+1)*204/levels;
    stem(x,y,nx,ny,(1-t)*3+.9,107+60*t);
    for(const side of [-1,1]){
      const span=Math.sin(Math.PI*(.08+.87*t))**.64;
      const dx=side*(.63+.32*rand())*span*(slim?82:103);
      const dy=(.48+.50*rand())*(slim?82:61)*(1-.63*t);
      const length=Math.hypot(dx,dy), angle=Math.atan2(dy,dx);
      const start=x+(nx-x)*rand(), base=y+(ny-y)*rand()*.78;
      const count=Math.ceil(length/(needles?4.5:layer===0?12:15));
      let lastX=start,lastY=base;
      for(let k=1;k<=count;k++){
        const u=k/count;
        const px=start+u*dx,py=base+dy*u*(.67+.33*u);
        stem(lastX,lastY,px,py,(1-u)*1.5+.7,126+36*u);
        for(const s of [-1,1]){
          const rot=angle+s*(.48+.66*rand());
          const tone=107+rand()*81+u*36+t*34;
          if(needles){
            const l=(slim?23:16)*(.75+.56*rand())*(1-.44*u);
            stem(px,py,px+l*Math.cos(rot),py+l*Math.sin(rot),1.8+rand(),tone);
          }else{
            const l=(layer===0?18:24)*(.68+.65*rand());
            leaf(px,py,rot,l,l*(.34+.21*rand()),tone);
          }
        }
        lastX=px;lastY=py;
      }
      leaf(lastX,lastY,angle,needles?12:19,needles?2:6,211+31*rand());
    }
    x=nx;y=ny;
  }
  leaf(x,y,1.65,31,needles?3:10,211);
}

export function bindFoliage(gl,unit,meadow){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const target=gl.TEXTURE_2D_ARRAY;
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(target,gl.createTexture());
  const layers=meadow?8:4;
  gl.texStorage3D(target,9,gl.RGBA8,256,256,layers);
  for(let layer=0;layer<layers;layer++){
    ctx.clearRect(0,0,256,256);
    ctx.save();
    if(layer<4)paintSpray(ctx,layer);
    else meadow(ctx,layer);
    ctx.restore();
    const data=ctx.getImageData(0,0,256,256).data;
    for(let i=0;i<data.length;i+=4){
      const a=data[i+3]/255;
      data[i]*=a;data[i+1]*=a;data[i+2]*=a;
    }
    gl.texSubImage3D(target,0,0,0,layer,256,256,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
  }
  gl.generateMipmap(target);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  for(const dim of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,dim,gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
}
