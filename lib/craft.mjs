// A workshop is a local Little L body. Worldseed owns the wrapping group,
// location and seed. No custom interpreter or JS from the supplied text.
import { parse } from '../vendor/little-l/src/language.mjs';
import { buildings, drawBuildings } from './buildings.mjs';

export const samples = Object.freeze({
  lantern: `rod foot paint .34 .26 .16
rod pole timber .062 .048 1.26 at 0 .14 0
orb paper lamp .43 .48 .43 at 0 1.52 0
rod base red .25 .32 .092 at 0 1.038 0
hoop belt red .427 .032 at 0 1.52 0
rod cap red .32 .24 .092 at 0 1.91 0
hoop handle brass .155 .029 at 0 2.126 0 rot 90 0 0`,
  kiosk: `// 海辺の製図机
rod staff wood .055 .046 2.75 at 0 0 -.25
rod tip brass .095 .035 .2 at 0 2.69 -.25
group shade at 0 2.28 -.25
  ring blue 6 1.08
    tri cloth #198a9f 0 .46 -1.08 -.29 0 0 .29 0 0
    box band #127788 .58 .136 .049 at 0 -.057 0
  end
  ring white 6 1.08 rot 0 30 0
    tri cloth #fff2c8 0 .46 -1.08 -.29 0 0 .29 0 0
    box band #ffdf9b .58 .136 .049 at 0 -.057 0
  end
end
box desk oak 1.74 .12 .86 at 0 .88 0
row trestles 2 1.34 0 0 at -.67 0 0
  box leg paint .126 .86 .62 at 0 .43 0
  box foot timber .25 .09 .75 at 0 .045 0
end
box rail wood 1.4 .098 .1 at 0 .32 -.16
box paper sail .68 .012 .42 at 0 .954 .13 rot 0 -7 0
box chart #66adbb .36 .008 .202 at -.12 .965 .125 rot 0 -7 0
box pencil red .024 .025 .373 at .252 .976 .113 rot 0 22 0
rod cup red .12 .14 .23 at .62 .946 .04
rod tea timber .112 .112 .015 at .62 1.168 .04
hoop handle red .069 .022 at .766 1.093 .04 rot 90 0 0
box atlas paint .377 .09 .45 at -.59 .993 .046 rot 0 16 0
box pages cream .331 .104 .412 at -.59 1.086 .046 rot 0 16 0
box cover paint .377 .021 .45 at -.59 1.147 .046 rot 0 16 0`,
  sculpture: `// 潮の花
rod plinth #204467 .61 .53 .25
rod band brass .55 .53 .063 at 0 .25 0
rod stem #216376 .24 .102 1.546 at 0 .302 0
group flower at 0 1.846 0 rot 68 -12 0
  hoop halo brass 1.031 .042
  ring outer 8 .683
    orb petal #19a6a5 .211 .135 .545 rot 14 -22 0
  end
  ring inner 8 .465 rot 0 22.5 0
    orb petal #ff6548 .141 .123 .376 at 0 .176 0 rot 16 -28 0
  end
  hoop heart brass .297 .056 at 0 .241 0
  orb sun lamp .287 .218 .287 at 0 .298 0
end`
});

export const craftLimits = Object.freeze({bytes:8000,triangles:8000,width:3,depth:3,height:5});
const sites = ['port','village','hill','garden'];
const encoder = new TextEncoder();
const rounded = x => Math.round(x*10000)/10000;

// Test the body with a real wrapper. The final line we supplied must close
// *that* group. An extra end followed by a new, balanced group is not safe.
function wrap(id,text) {
  if (typeof text !== 'string' || text.length>craftLimits.bytes ||
      encoder.encode(text).length>craftLimits.bytes || !text.trim())
    throw new RangeError('作品の本文は 1〜8,000 B です');
  const local = text.replace(/\r\n?/g,'\n');
  const syntax = parse('little 1\ngroup '+id+'\n'+local+'\nend');
  if (syntax.items.get(id).end !== syntax.lines.length-1)
    throw new Error('作品のグループの外へ出ることはできません');
  return at => '\ngroup '+id+' at '+at.join(' ')+'\n'+local+'\nend\n';
}

// Reuse the actual triangle emitter for exact lower extents in the island
// rendering, including scaled, rotated, repeated and nested drawing commands.
function measure(declarations,group) {
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  let count=0;
  const sink={tri(a,b,c) {
    if (++count>craftLimits.triangles) throw new RangeError('作品は 8,000 三角形以内です');
    for (const p of [a,b,c]) for (let j=0;j<3;j++) {
      min[j]=Math.min(min[j],p[j]);
      max[j]=Math.max(max[j],p[j]);
    }
  }};
  drawBuildings(sink,sink,declarations+group([0,0,0]));
  if (!count) throw new Error('作品に図形が一つ以上必要です');
  const [w,h,d]=max.map((x,i)=>x-min[i]);
  if (w>craftLimits.width+1e-5 || d>craftLimits.depth+1e-5 || h>craftLimits.height+1e-5)
    throw new RangeError('作品の設置枠は幅 3 m、奥行 3 m、高さ 5 m です');
  return {halfX:w/2,halfZ:d/2,ox:(min[0]+max[0])/2,oz:(min[2]+max[2])/2,bottom:min[1]};
}

// Read only the existing declarations and the orientation of the three houses.
// Keeping the same seed AND expanded ID is important for scatter and ~ values.
function context(source) {
  const {items,lines,settings}=parse(source);
  const declarations=['little 1','seed '+settings.seed];
  const homes=[];
  for (const node of items.values()) {
    if (node.kind==='mat'||node.kind==='def')
      declarations.push(...lines.slice(node.start,node.end+1));
    if (node.kind==='group' && /^village\/[^/]+$/.test(node.path)) {
      const [x,,z]=node.opts.at??[0,0,0];
      const yaw=(node.opts.rot?.[1]??0)*Math.PI/180;
      homes.push({x,z,c:Math.cos(yaw),s:Math.sin(yaw)});
    }
  }
  return {homes,declarations:declarations.join('\n')+'\n'};
}

function place(island,key,size,homes) {
  const {x:cx,z:cz}=island.sites[key];
  const {halfX:a,halfZ:b,ox,oz,bottom}=size;
  const [aimX,aimZ,radius]={
    port:[3.09,1.81,4.8], village:[1.96,2.09,8.8],
    garden:[3.77,3.22,6.8], hill:[3.57,.44,4.8]
  }[key];
  const extent=Math.hypot(a,b);
  // Candidate centres on a 25 cm lattice. First reject intersections with
  // built-in structures, then rank by route clearance, slope and visibility.
  const reach=Math.floor(radius*4);
  let best=Infinity, location;
  for(let i=-reach;i<=reach;i++) for(let j=-reach;j<=reach;j++) {
    const dx=i/4, dz=j/4;
    if(Math.hypot(dx,dz)>radius-.12) continue;
    const x=cx+dx,z=cz+dz;
    const area=(u,v)=>Math.hypot(Math.max(0,Math.abs(dx-u)-a),Math.max(0,Math.abs(dz-v)-b));
    if(key==='hill' && (area(0,0)<2.34 || (dz+b>1.88 && dz-b<2.65))) continue;
    if(key==='port' && ((Math.abs(dx)<1.58+a && dz+b>-.85) || dz+b>4.55)) continue;
    if(key==='garden' && ((Math.abs(dx)<2.47+a && Math.abs(dz-3)<.71+b) ||
      area(-4,-1)<1.26 || area(0,-1.6)<1.26 || area(4,-.7)<1.26)) continue;
    if(key==='village' && homes.some(h=>{
      const u=(x-h.x)*h.c-(z-h.z)*h.s, v=(x-h.x)*h.s+(z-h.z)*h.c;
      const sx=a*Math.abs(h.c)+b*Math.abs(h.s), sz=a*Math.abs(h.s)+b*Math.abs(h.c);
      return Math.abs(u)<2.37+sx && v>-2.02-sz && v<2.61+sz;
    })) continue;
    const preferred=Math.hypot(Math.abs(dx)-aimX,dz-aimZ);
    const roadGap=island.road(x,z)-extent;
    const out=Math.max(0,Math.hypot(Math.abs(dx)+a,Math.abs(dz)+b)-radius+.12);
    const price=preferred+.015*(dx<0)+14*out+80*Math.max(0,.97-roadGap);
    if(price>=best) continue;
    let low=Infinity,high=-Infinity;
    for (const u of [-a,0,a]) for (const v of [-b,0,b]) {
      const y=island.height(x+u,z+v);
      low=Math.min(low,y); high=Math.max(high,y);
    }
    const total=price+100*(high-low);
    if(low>.14 && total<best) {
      best=total;
      // Frame the work over its real footprint, even if the author drew the
      // entire object away from the local origin.
      const y=island.height(x,z);
      location={position:[x,y,z],origin:[x-ox,y-bottom,z-oz].map(rounded)};
    }
  }
  if(!location) throw new Error('作品を置く平地がありません。幅や奥行きを小さくしてください');
  return location;
}

export function craftLayer(island,crafts={},original) {
  if (!crafts || typeof crafts!=='object' || Array.isArray(crafts) ||
      Object.keys(crafts).some(key=>!sites.includes(key)))
    throw new TypeError('工房の場所は port、village、hill、garden から選んでください');
  const positions={};
  let source='';
  if(!Object.keys(crafts).length) return {source,positions};
  const base=original??buildings(island,{seed:1,season:'summer',landmark:'mill',roof:'clay'});
  const {declarations,homes}=context(base);
  for (const key of sites) {
    if (!Object.hasOwn(crafts,key)) continue;
    const group=wrap('craft'+key[0].toUpperCase()+key.slice(1),crafts[key]);
    const size=measure(declarations,group);
    const {position,origin}=place(island,key,size,homes);
    positions[key]=position;
    source+=group(origin);
  }
  return {source,positions};
}
