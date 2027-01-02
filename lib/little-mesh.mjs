// Fixed-time Little L 1 → flat triangles for the island shader.
// The Little L compiler, transformations and material numbers are upstream.
import {entrances,roomTag} from './rooms.mjs';
import { compile } from '../vendor/little-l/src/language.mjs';
import { Batch, camera } from '../vendor/little-l/src/space.mjs';

export const buildingLimits = Object.freeze({ triangles: 60000, axis: 2000 });
const tau = 2 * Math.PI;
const rotorID = 'hill/rotor';
const vector = (m, x, y, z) => [
  m[9]  + m[0]*x + m[3]*y + m[6]*z,
  m[10] + m[1]*x + m[4]*y + m[7]*z,
  m[11] + m[2]*x + m[5]*y + m[8]*z
];
const size = (m, j) => Math.hypot(m[j], m[j+1], m[j+2]);

function dimensions(n) {
  const [a,b,c] = n.a;
  if (n.kind === 'box') return [a/2,b/2,c/2];
  if (n.kind === 'orb') return [a,b,c];
  if (n.kind === 'rod') return [Math.max(a,b),c,Math.max(a,b)];
  if (n.kind === 'hoop') return [a+b,b,a+b];
  return [0,1,2].map(j => Math.max(Math.abs(n.a[j]), Math.abs(n.a[j+3]), Math.abs(n.a[j+6])));
}

function measure(node, m) {
  const d = dimensions(node);
  const bound = d.map((_,k) => d[0]*Math.abs(m[k]) + d[1]*Math.abs(m[3+k]) + d[2]*Math.abs(m[6+k]));
  if (bound.some((b,k) => !(Math.abs(m[9+k]) + b <= buildingLimits.axis)))
    throw new RangeError('建物の座標の上限を超えました ' + node.id);
  const r = Math.max(d[0],d[2]) * node.maxScale;
  const sides = r >= 1.15 ? 24 : r >= .48 ? 16 : r >= .2 ? 12 : r >= .075 ? 8 : 6;
  const bands = node.kind === 'hoop' ? (r >= .5 ? 6 : 5) : Math.max(3, sides/2);
  const cost = {box:12, tri:1, rod:sides*(node.a[1] ? 4 : 2),
    orb:2*sides*(bands-1), hoop:2*sides*bands};
  return { sides, bands, triangles:cost[node.kind], bound };
}

// Finish is independent of the Little L paint and of the hinged-door bits.
// A user's colour edit still supplies the underlying pigment.
function finishOf(n){
  if(/^(village\/[^/]+\/(wall|front|back)|hill\/wall)$/.test(n.id))return 1;
  if(/^village\/.+\/roof[RL]\/roof$/.test(n.id))return 3;
  if(/^port\/deck\[\d+\]\/plank$/.test(n.id))return 8;
  if(/\/(panel|door)$/.test(n.id))return 9;
  if(/\/chimney$/.test(n.id))return 4;
  return [0,4,2,0,5,0][n.mat[1]]??0;
}

function emit(mesh, n, m, { sides, bands }, tag) {
  const [a,b,c] = n.a;
  const point = (x,y,z) => vector(m,x,y,z);
  const kind = tag&&/\/(knob|handle)$/.test(n.id) ? 7 : n.mat[1] === 5 ? 2 : /^village\/.+\/pane$/.test(n.id) && n.mat[0].toLowerCase()==='#315964' ? 4 : /\/(flag|pennant)$/.test(n.id) ? 1 : 0;
  const paint = parseInt(n.mat[0].slice(1),16);
  const finish=finishOf(n);
  const tri = (u,v,w) => mesh.tri(u,v,w,paint,kind+tag,finish);
  function quad(u,v,w,q) { tri(u,v,w); tri(u,w,q); }
  if (n.kind === 'tri') {
    tri(point(a,b,c),point(...n.a.slice(3,6)),point(...n.a.slice(6,9)));
    return;
  }
  if (n.kind === 'box') {
    const p = Array.from({length:8},(_,i) =>
      point((i&1?a:-a)/2,(i&2?b:-b)/2,(i&4?c:-c)/2));
    quad(p[4],p[5],p[7],p[6]); quad(p[1],p[0],p[2],p[3]);
    quad(p[5],p[1],p[3],p[7]); quad(p[0],p[4],p[6],p[2]);
    quad(p[2],p[6],p[7],p[3]); quad(p[0],p[1],p[5],p[4]);
    return;
  }
  // The same strip joins two latitudes on an ellipsoid, a frustum, or a torus.
  function ring(rx,y,rz=rx) {
    return Array.from({length:sides},(_,i) =>
      point(rx*Math.sin(tau*i/sides), y, rz*Math.cos(tau*i/sides)));
  }
  function join(lo,hi) {
    for (let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      quad(lo[i],lo[j],hi[j],hi[i]);
    }
  }
  function fan(row,y,up) {
    const center=point(0,y,0);
    for (let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      if (up) tri(center,row[i],row[j]); else tri(center,row[j],row[i]);
    }
  }
  if (n.kind === 'rod') {
    const lo=ring(a,0);
    fan(lo,0,false);
    if (b === 0) fan(lo,c,true);
    else {
      const hi=ring(b,c);
      join(lo,hi);
      fan(hi,c,true);
    }
    return;
  }
  if (n.kind === 'orb') {
    let prev;
    for (let j=1;j<bands;j++) {
      const t=Math.PI*(j/bands-.5);
      const row=ring(a*Math.cos(t),b*Math.sin(t),c*Math.cos(t));
      if (prev) join(prev,row); else fan(row,-b,false);
      prev=row;
    }
    fan(prev,b,true);
    return;
  }
  const first=ring(a+b,0);
  let prev=first;
  for (let j=1;j<bands;j++) {
    const t=tau*j/bands;
    const row=ring(a+b*Math.cos(t),b*Math.sin(t));
    join(prev,row);
    prev=row;
  }
  join(prev,first);
}

export function drawBuildings(mesh, rotorMesh, source) {
  const scene = compile(source);
  const nodes = scene.nodes.map(n => n.near ? {...n, near:undefined} : n);
  const batch = new Batch({...scene,nodes});
  batch.update(0,camera([0,5,10],[0,0,0]),1,1);
  const jobs = [], homes = [], warnings = new Set();
  let pivot=null, spin=0, triangles=0, rotorTriangles=0;
  let minX=Infinity, maxX=-Infinity, minZ=Infinity, maxZ=-Infinity, top=-Infinity, pierZ;
  // Estimate the full cost and extents before submitting even one triangle.
  for (const [i,n] of scene.nodes.entries()) {
    if (batch.mask[i]) continue;
    const m=batch.transforms[i];
    if (n.near) warnings.add('near は島では常時表示');
    if (n.sway || n.bob || (n.spin && n.id!==rotorID))
      warnings.add('風車以外の動きは時刻 0 で固定');
    if (n.id===rotorID) {
      pivot=vector(m,0,0,0);
      spin=n.spin?.[2] ?? 0;
      if (n.spin?.[0] || n.spin?.[1]) warnings.add('羽根は世界の Z 軸で回転');
    }
    if (n.id==='port') pierZ=m[11];
    if (!n.mat) continue;
    const stats=measure(n,m);
    triangles+=stats.triangles;
    if (triangles>buildingLimits.triangles) throw new RangeError('建物が60,000三角形を超えます');
    const rotates = n.id.startsWith(rotorID+'/');
    if (rotates) rotorTriangles+=stats.triangles;
    jobs.push([rotates?rotorMesh:mesh,n,m,stats]);
    if (n.kind==='box' && /^village\/[^/]+\/wall$/.test(n.id)) {
      homes.push({
        id:n.id.slice(0,-5), x:m[9], y:m[10]-stats.bound[1], z:m[11],
        yaw:Math.atan2(-m[2],m[0]), width:n.a[0]*size(m,0), depth:n.a[2]*size(m,6)
      });
    }
    if (n.kind==='box' && /^port\/deck\[\d+\]\/plank$/.test(n.id)) {
      minX=Math.min(minX,m[9]-stats.bound[0]); maxX=Math.max(maxX,m[9]+stats.bound[0]);
      minZ=Math.min(minZ,m[11]-stats.bound[2]); maxZ=Math.max(maxZ,m[11]+stats.bound[2]);
      top=Math.max(top,m[10]+stats.bound[1]);
    }
  }
  const pier=Number.isFinite(top) ? {
    x:(minX+maxX)/2,y:top,z:pierZ,minZ,maxZ,halfWidth:(maxX-minX)/2
  } : null;
  const rooms=entrances(jobs);
  for (const job of jobs) emit(...job,roomTag(rooms,job[1].id));
  return { pivot, spin, homes, rooms, pier, triangles, rotorTriangles, warnings:[...warnings] };
}
