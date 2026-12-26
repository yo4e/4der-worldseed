// Fit a single stroke to 68 metres. Preserve extrema and add the most distant
// remaining samples first. Nothing about pointer pressure or timing is kept.
export function stroke(points){
  if(!Array.isArray(points)||points.length<2||points.length>4096)
    throw Error('枠の中に一本の線を引いてください');
  const lo=[0,0],hi=[0,0];
  for(const [i,p] of points.entries()){
    if(!Array.isArray(p)||p.length!==2||!p.every(v=>Number.isFinite(v)&&Math.abs(v)<1e7))
      throw Error('線の座標を確認してください');
    for(let k=0;k<2;k++){
      if(p[k]<points[lo[k]][k])lo[k]=i;
      if(p[k]>points[hi[k]][k])hi[k]=i;
    }
  }
  const spans=lo.map((a,k)=>points[hi[k]][k]-points[a][k]);
  const width=Math.max(...spans);
  if(width<1e-6)throw Error('もう少し長く線を引いてください');
  // Quantize first so a saved line used again as stroke input does not lose bends.
  const xy=points.map(p=>p.map((v,k)=>Math.round((v-points[lo[k]][k]-spans[k]/2)*68/width)||0));
  const indices=[...new Set([0,...lo,...hi,points.length-1])].sort((a,b)=>a-b);
  while(indices.length<24){
    let split=-1,worst=1;
    for(let j=1;j<indices.length;j++){
      const a=indices[j-1],b=indices[j];
      const [x,z]=xy[a],dx=xy[b][0]-x,dz=xy[b][1]-z,sq=dx*dx+dz*dz;
      for(let i=a+1;i<b;i++){
        const u=xy[i][0]-x,v=xy[i][1]-z;
        const t=sq?Math.max(0,Math.min(1,(dx*u+dz*v)/sq)):0;
        const err=(u-t*dx)**2+(v-t*dz)**2;
        if(err>worst){worst=err;split=i}
      }
    }
    if(split<0)break;
    indices.push(split);indices.sort((a,b)=>a-b);
  }
  const line=[];
  for(const i of indices){
    const [x,z]=xy[i];
    if(x!==line.at(-1)?.[0]||z!==line.at(-1)?.[1])line.push([x,z]);
  }
  return line;
}

export const shapes={
  '三日月':stroke([[30,-34],[7,-32],[-12,-22],[-21,-10],[-24,1],[-20,15],[-9,26],[8,32],[27,34]]),
  '輪':stroke(Array.from({length:21},(_,i)=>[Math.round(32*Math.cos(i*Math.PI/10)),Math.round(30*Math.sin(i*Math.PI/10))])),
  'うねり':stroke([[-34,20],[-32,3],[-24,-14],[-15,-18],[-6,-11],[3,10],[12,18],[21,15],[30,2],[34,-20]]),
  '星':stroke(Array.from({length:11},(_,i)=>{const angle=i*Math.PI/5,r=i%2?15:35;return [r*Math.sin(angle),-r*Math.cos(angle)]}))
};
