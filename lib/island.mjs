// Worldseed · island terrain and footpaths, in metres. +Y is up, +Z faces the harbour.
const R = 68, N = R * 4 + 1; // 0.5 m height lattice
const radii = {port:4, village:8, hill:4, garden:6};
const grade = 0.3, margin = 0.8;
const clamp = (n,a,b) => Math.max(a, Math.min(n,b));
const mix = (a,b,t) => a + t * (b-a);
const length = (x,z) => Math.sqrt(x*x + z*z);
const dist = (a,b) => length(a.x-b.x, a.z-b.z);
const ix = (x,z) => ((z+R)*N + x+R)*2;
function fade(a,b,x) {
  const t = clamp((x-a)/(b-a), 0, 1);
  return t*t*(3-2*t);
}
function read(h,x,z) {
  if (!(Math.abs(x)<R && Math.abs(z)<R)) return -4;
  const u = (x+R)*2, v = (z+R)*2, i = u|0, j = v|0, k = j*N+i;
  return mix(mix(h[k], h[k+1], u-i), mix(h[k+N], h[k+N+1], u-i), v-j);
}

// The UI fits a stroke once. Saved recipes contain these integer coordinates
// so that loading, sharing and changing the seed never rescale the drawing.
export function validateInk(ink) {
  if (!Array.isArray(ink) || ink.length<2 || ink.length>24)
    throw new RangeError('手描きの線は2〜24点で指定してください');
  const copy=[];
  let left=34, right=-34, back=34, front=-34;
  for (const point of ink) {
    if (!Array.isArray(point) || point.length!==2 ||
        !Number.isInteger(point[0]) || !Number.isInteger(point[1]) ||
        Math.max(Math.abs(point[0]),Math.abs(point[1]))>34)
      throw new RangeError('手描きの各点は −34〜34 の整数の組 [x,z] で指定してください');
    const [x,z]=point, previous=copy.at(-1);
    if (previous && previous[0]===x && previous[1]===z)
      throw new RangeError('隣り合う点は別の座標にしてください');
    left=Math.min(left,x); right=Math.max(right,x);
    back=Math.min(back,z); front=Math.max(front,z);
    copy.push([x||0,z||0]);
  }
  if (Math.max(right-left,front-back)!==68 || Math.abs(left+right)>1 || Math.abs(back+front)>1)
    throw new RangeError('手描きの線は外接矩形の中心を原点に合わせ、長辺を68にしてください');
  return copy;
}

function randomStream(seed) {
  let state = seed;
  return () => {
    let n = state = (state + 0x9e3779b9) | 0;
    n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
    n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
    return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
  };
}
function valueNoise(seed) {
  const next = randomStream(seed);
  const values = Float32Array.from({length:4096}, () => 2*next()-1);
  return (x,z) => {
    const i = Math.floor(x), j = Math.floor(z);
    const a = i&63, b = (i+1)&63, c = (j&63)*64, d = ((j+1)&63)*64;
    const t = x-i, u = t*t*(3-2*t), v = z-j;
    return mix(mix(values[c+a], values[c+b], u), mix(values[d+a], values[d+b], u), v*v*(3-2*v));
  };
}

// The ellipse gives a signed shore field (positive inside), not an exact distance.
function oval(x,z,cx,cz,w,h) {
  return Math.min(w,h) * (1 - length((x-cx)/w, (z-cz)/h));
}
function join(a,b,k=5) {
  const t = Math.max(0, k-Math.abs(a-b));
  return Math.max(a,b) + t*t/(4*k);
}
function coast(seed, form, relief) {
  const rng = randomStream(seed ^ 0x4e4156), noise = valueNoise(seed);
  const side = rng()<0.5 ? 1 : -1;
  const sx = 0.94+0.12*rng(), sz = 0.94+0.12*rng(), tilt = rng()*0.32-0.16;
  const hook = rng()*8-4, summit = 14+15*rng(), ridgeZ = -19-7*rng();
  const peaks = [[summit,ridgeZ,13,15],[-22,-16,14,12],[-5,-28,16,11]];
  const rocks = [];
  for (let i=0; i<6; i++) {
    const x = (i%2 ? 1 : -1)*(47+11*rng()), z = i%3*30-37+10*rng();
    rocks.push([x,z,4+5*rng(),5+6*rng(),1.2+3*rng()]);
  }
  const h = new Float32Array(N*N);
  for (let k=0; k<h.length; k++) {
    const x = (k%N)*0.5-R, z = (k/N|0)*0.5-R;
    const rough = noise(x*0.23, z*0.23);
    const u = side*x/sx + tilt*z + 4*noise(x/17,z/17) + rough;
    const v = z/sz + 3.6*noise(z/13+19,x/13) + noise(x/5,z/5-4);
    let shore;
    if (form==='bay') {
      shore = join(oval(u,v,0,-6,42,35), oval(u,v,24,13,16,24));
      shore = join(shore, oval(u,v,-24,10,15,24));
      shore = Math.min(shore, -oval(u,v,hook,33,15,22));
    } else if (form==='lagoon') {
      shore = Math.min(oval(u,v,0,0,43,39), -oval(u,v,10,hook,13,16));
    } else if (form==='cape') {
      shore = join(oval(u,v,-4,-10,37,32), oval(u,v,9,13,16,24), 8);
      shore = join(shore, oval(u,v,15+hook,31,10,17));
    } else {
      shore = join(oval(u,v,-10,-4,32,39), oval(u,v,17,2,23,32), 7);
      shore = join(shore, oval(u,v,19,-21,18,22));
    }
    let y = Math.max(-4, shore*0.52);
    if (shore>0) {
      // Rolling lowlands in front, high ground behind, with a traversable saddle.
      let mountain = 0;
      for (const [px,pz,w,d] of peaks) {
        const r = length((u-px)/w,(v-pz)/d);
        mountain += Math.exp(-r*r);
      }
      if (form==='ridge') mountain += 0.93*Math.exp(-(((u+12-0.48*v)/8)**2+(v/21)**2));
      const strength = form==='ridge' ? 9.4 : form==='lagoon' ? 5.9 : 7.7;
      const detail = 1.05*noise(x/10,z/10) + 0.44*rough + 0.15*noise(x/1.7,z/1.7);
      const bulk = Math.max(0.2, 0.9 + strength*mountain + detail*(1+0.65*mountain));
      y = Math.min(1.12, y*0.68) + fade(0,8,shore)*(0.45 + bulk*relief);
    }
    if (y>11) y=11+13*Math.tanh((y-11)/13);
    if (Math.abs(x)>33) {
      for (const [rx,rz,w,d,t] of rocks) {
        const rise = oval(x+rough,z+rough,rx,rz,w,d);
        y = Math.max(y, rise<0 ? rise*0.8 : rise*t/Math.min(w,d));
      }
    }
    const edge = Math.max(Math.abs(x),Math.abs(z));
    h[k] = mix(y,-4,fade(61,68,edge));
  }
  return {h,side};
}

// Each segment contributes a strip and two round caps. Use the closest
// segment, not a sum: tracing back over a line must not raise the ground.
function strokeCoast(seed,relief,ink) {
  const d2 = new Float32Array(N*N).fill(24*24);
  for (let i=1; i<ink.length; i++) {
    let [x,z]=ink[i-1], [u,v]=ink[i];
    // Use the same floating-point order when the stroke is traced backwards.
    if (x>u || (x===u && z>v)) { [x,u]=[u,x]; [z,v]=[v,z]; }
    const dx=u-x, dz=v-z, scale=1/(dx*dx+dz*dz);
    // Beyond 24 m even the widest strip is below the floor of the sea.
    for (let j=Math.min(z,v)-24; j<=Math.max(z,v)+24; j+=.5) {
      let k=ix(x-24,j);
      for (let a=x-24; a<=u+24; a+=.5,k++) {
        const t=clamp(((a-x)*dx+(j-z)*dz)*scale,0,1);
        const p=a-x-dx*t, q=j-z-dz*t;
        d2[k]=Math.min(d2[k],p*p+q*q);
      }
    }
  }
  const noise=valueNoise(seed), rng=randomStream(seed ^ 0x4e4156);
  const front=Math.max(...ink.map(p=>p[1]));
  const tip=Math.min(...ink.filter(p=>p[1]===front).map(p=>p[0]));
  const vertical=front-Math.min(...ink.map(p=>p[1]))===68;
  const h=new Float32Array(N*N).fill(-4);
  for (let k=0; k<h.length; k++) {
    if (d2[k]>=24*24) continue;
    const x=(k%N)*.5-R, z=(k/N|0)*.5-R;
    const fine=noise(x/4,z/4);
    const width=12+2.55*noise(x/14,z/14)+1.15*fine+.5*noise(x/1.9,z/1.9);
    const shore=width-Math.sqrt(d2[k]);
    let y=Math.max(-4,shore*.52);
    if (shore>0) {
      const highland=fade(front+6,-front-6,z);
      const ridges=.5+.5*noise(x/17+6,z/15-8);
      const detail=noise(x/8,z/8)+.53*fine+.18*noise(x/1.6,z/1.6);
      const bulk=Math.max(.2,1+detail+(.24+.76*highland)*(1.8+10*ridges*ridges));
      y=Math.min(1.12,y*.68)+fade(0,10,shore)*(.45+bulk*relief);
    }
    h[k]=y>11 ? 11+13*Math.tanh((y-11)/13) : y;
  }
  // Only the site preferences vary in handedness, never the coordinates.
  return {h,side:rng()<.5?1:-1,stroke:{front,tip,vertical,d2}};
}

// A ray must reach an actual patch of sea with unobstructed samples in front.
function sight(h,site) {
  for (let j=0; j<64; j++) {
    const angle = Math.atan2(site.z,site.x) + j*2.399963229728653;
    const ux = Math.cos(angle), uz = Math.sin(angle);
    const eye = site.y + 1.6;
    let horizon = -Infinity;
    for (let i=1; i<=200; i++) {
      const d = i*0.5, x=site.x+d*ux, z=site.z+d*uz;
      if (Math.abs(x)>=67 || Math.abs(z)>=67) break;
      const y = read(h,x,z);
      if (d>=9 && y < -0.5 && length(x,z)>42 && horizon < -eye/d) return {x,z};
      // Include a little clearance over the terrain between ray samples.
      horizon = Math.max(horizon, (Math.max(0,y+0.18)-eye)/d);
      if (horizon>=0) break;
    }
  }
  return null;
}

// If greedy choices crowded out the last plot, fit the three plots together.
// The long axis spans [-34,34]. Slice across it and use the nearest part of
// the actual stroke, even if it bends or doubles back. Moving a slice to
// ±36 m only extends two metres beyond an endpoint.
function fitStrip(stroke,port,portCount) {
  const {vertical,d2}=stroke;
  const axis=vertical ? port.z : port.x;
  const sign=axis<0 ? -1 : 1, p=Math.abs(axis);
  const sites={port}, counts={port:portCount};
  // Minimum projected separations from the port: village 19, garden 16,
  // hill 36. Other pairs are at least 20 m apart. Subtract the pad radii
  // and each height difference fits the common 0.30 grade budget.
  const slices=[
    ['village',p<3 ? 36 : -16,2.6],
    ['garden',p<3 ? -16 : p<20 ? 36 : 4,2.2],
    ['hill',-36,4.4]
  ];
  for (const [name,t,level] of slices) {
    let best=Infinity;
    counts[name]=0;
    for (let i=-34;i<=34;i++) {
      const x=vertical ? i : sign*t, z=vertical ? sign*t : i;
      const distance=d2[ix(x,z)];
      if (distance>4) continue;
      counts[name]++;
      if (distance<best) {
        best=distance;
        sites[name]={x,y:Math.fround(level),z};
      }
    }
  }
  return {sites,counts,packed:true};
}

function chooseSites(h,seed,form,side,stroke) {
  const rng = randomStream(seed ^ 0x544f574e);
  const sites = {}, counts = {};
  const front = stroke ? stroke.front+7 : form==='bay' ? 6 : form==='cape' ? 41 : 29;
  const portX = side*(form==='cape' ? 15 : form==='bay' ? 0 : rng()*24-12);
  const villageX = form==='lagoon' ? -11*side : rng()*14-7;
  const prefs = {
    port:[portX,front], village:[villageX,form==='bay' ? -8 : 3+7*rng()],
    hill:[side*(15+10*rng()),-20-8*rng()], garden:[-side*(19+7*rng()),rng()*16-4]
  };
  // On a narrow strip, fit the larger plots before picking the altitude
  // of the hill. A summit chosen first may leave no gentle way to the garden.
  const order=stroke ? ['port','village','garden','hill'] : Object.keys(radii);
  for (const name of order) {
    const [px,pz] = prefs[name], radius = radii[name], pad = radius+margin;
    const harbour = name==='port', step = harbour ? 1 : 2;
    let best = Infinity, choice;
    counts[name] = 0;
    // Hand-drawn islands may be very narrow or lie entirely along a diagonal.
    // Place the port in front of the stroke, keeping the pier clear of the ink.
    const minZ=harbour ? stroke ? stroke.front+3 : 1 : -36;
    const maxZ=harbour ? 48 : stroke ? 36 : 28;
    const span=harbour && !stroke ? 26 : 36;
    for (let z=minZ; z<=maxZ; z+=step) {
      if (!stroke && name==='hill' && z> -9) continue;
      for (let x=-span; x<=span; x+=step) {
        const y = h[ix(x,z)];
        if (y<0.45) continue;
        if (harbour && (h[ix(x,z+7)]>0 || h[ix(x,z+4)]<0)) continue;
        if (!stroke) {
          if (name==='garden' && Math.abs(x)<12) continue;
          if (name==='hill' && Math.abs(x)<9) continue;
          if (name==='village' && Math.abs(x)>20) continue;
        }
        let low = name==='hill' ? 4.4 : 1.3, high = name==='hill' ? 14 : name==='garden' ? 5.3 : 4.3;
        let penalty = 0;
        for (const [other,s] of Object.entries(sites)) {
          const room = length(x-s.x,z-s.z) - pad - radii[other] - margin;
          if (room<4) { penalty=Infinity; break; }
          low = Math.max(low, s.y-grade*room);
          high = Math.min(high, s.y+grade*room);
          if (other==='port' && Math.abs(x-s.x)<radius+5 && z>s.z) penalty=Infinity;
          if (other==='hill' && s.x*x>0 && !stroke) penalty+=8;
        }
        if (!Number.isFinite(penalty) || low>high) continue;
        const level = harbour ? 1 : clamp(y,low,high);
        let rough = 0;
        for (let i=0; i<12; i++) {
          const a = (Math.PI/6)*i;
          const yh = read(h, x+radius*Math.cos(a), z+radius*Math.sin(a));
          rough += Math.abs(yh-level);
          if (yh<0.2) penalty+=3;
        }
        if (harbour) {
          for (let w=-4; w<=4; w+=2) for (let k=z+7; k<56; k++) {
            if (h[ix(x+w,k)]>0) { penalty+=8; break; }
          }
        }
        const aim = length(x-px,z-pz);
        let score = penalty + aim*(harbour ? 0.22 : 0.13) + rough/12 + Math.abs(y-level)*0.85;
        if (stroke && !harbour) score+=.4*Math.max(0,Math.sqrt(stroke.d2[ix(x,z)])+radius-10);
        if (name==='hill') {
          score -= 1.07*level;
          if (score<best && !sight(h,{x,y:level,z})) score+=10;
        }
        counts[name]++;
        if (score<best) { best=score; choice={x,y:Math.fround(level),z}; }
      }
    }
    if (!choice && stroke) {
      if (!harbour) return fitStrip(stroke,sites.port,counts.port);
      // A tip has at least 7.8 m of land in front before grading.
      choice={x:stroke.tip,y:1,z:stroke.front+6};
      counts.port=1;
    }
    if (!choice) throw new Error('No site for '+name);
    sites[name] = choice;
  }
  return {sites,counts};
}

function terraces(h,sites) {
  for (const [name,{x,y,z}] of Object.entries(sites)) {
    const r = radii[name]+margin;
    const reach = Math.ceil(r+5.5);
    for (let a=x-reach; a<=x+reach; a+=0.5) {
      for (let b=z-reach; b<=z+reach; b+=0.5) {
        const i = ix(a,b), d=length(a-x,b-z);
        h[i] = mix(y,h[i],fade(r,r+5.5,d));
      }
    }
  }
}

// Plan on a 1 m grid. A small binary heap stores (cost, cell index) pairs.
const G = 111, half = 55;
const cell = (x,z) => x+half+(z+half)*G;
function search(h,sites,goal,used,allowFill=false) {
  const costs = new Float64Array(G*G).fill(Infinity);
  const prev = new Int32Array(G*G).fill(-1);
  const weights = new Float32Array(G*G);
  const heights = new Float32Array(G*G);
  const start = cell(sites.port.x, sites.port.z), end = cell(sites[goal].x, sites[goal].z);
  for (let j=1; j<G-1; j++) for (let i=1; i<G-1; i++) {
    const x=i-half, z=j-half, k=i+j*G, y=h[ix(x,z)];
    // The pier and its approach stay clear when the cove curves around them.
    if (z>=sites.port.z+2 && Math.abs(x-sites.port.x)<9) continue;
    if (y<0.12 && !allowFill) continue;
    heights[k] = y;
    let cost = (used[k] ? 0.49 : 1) + 4*Math.max(0, 0.92-y)**2;
    if (y<0.12) cost+=150;
    for (const name of ['village','hill','garden']) {
      if (name===goal) continue;
      const s=sites[name], d=length(x-s.x,z-s.z);
      cost += 7*fade(radii[name]+1,radii[name]*0.55,d);
    }
    if (goal==='garden') {
      // Leave the centre open for the arrival, approaching beside the bench.
      const dx=x-sites.garden.x, dz=z-sites.garden.z;
      cost += 11*fade(3.1,1,length(dx,dz-3));
      cost += 7*fade(1.8,0.7,length(dx+4,dz+1));
      cost += 7*fade(1.6,0.7,length(dx,dz+1.6));
      cost += 7*fade(1.8,0.7,length(dx-4,dz+0.7));
    }
    weights[k] = cost;
  }
  const queue = [], steps = [-G,-1,1,G,-G-1,-G+1,G-1,G+1];
  function push(item) {
    let i = queue.length;
    while (i>0) {
      const p=(i-1)>>1;
      if (queue[p][0]<=item[0]) break;
      queue[i]=queue[p]; i=p;
    }
    queue[i]=item;
  }
  function pop() {
    const first = queue[0], last = queue.pop();
    if (queue.length) {
      let i=0;
      while (2*i+1 < queue.length) {
        let child=2*i+1;
        if (child+1<queue.length && queue[child+1][0]<queue[child][0]) child++;
        if (queue[child][0]>=last[0]) break;
        queue[i]=queue[child]; i=child;
      }
      queue[i]=last;
    }
    return first;
  }
  costs[start]=0;
  push([0,start]);
  while (queue.length) {
    const [score,k]=pop();
    if (score>costs[k]) continue;
    if (k===end) {
      const path=[];
      for (let i=k; i!==-1; i=prev[i]) {
        path.push({x:i%G-half,z:Math.floor(i/G)-half});
        used[i]=1;
      }
      return {path:path.reverse(), fill:allowFill};
    }
    for (let j=0; j<8; j++) {
      const m=k+steps[j];
      if (!weights[m]) continue;
      const d=j<4 ? 1 : Math.SQRT2, slope=(heights[m]-heights[k])/d;
      const cost = score + d*((weights[k]+weights[m])*0.5 + 6*slope*slope);
      if (cost<costs[m]) { costs[m]=cost; prev[m]=k; push([cost,m]); }
    }
  }
  if (!allowFill) return search(h,sites,goal,used,true);
  throw new Error('Could not connect '+goal);
}

function smoothPath(path) {
  for (let n=0; n<5; n++) {
    path = path.map((p,i) => {
      if (i===0 || i===path.length-1) return p;
      const a=path[i-1], b=path[i+1];
      return {x:(a.x+2*p.x+b.x)/4, z:(a.z+2*p.z+b.z)/4};
    });
  }
  return path;
}

// Spatial bins only discard segments guaranteed to be more than 10 m away.
function roadDistance(paths) {
  const bins = Array.from({length:17*17}, () => []);
  const bin = x => Math.floor((x+R)/8);
  for (const path of paths) for (let i=1; i<path.length; i++) {
    const a=path[i-1], b=path[i], dx=b.x-a.x, dz=b.z-a.z;
    const seg={x:a.x,z:a.z,dx,dz,scale:1/(dx*dx+dz*dz)};
    if (!Number.isFinite(seg.scale)) continue;
    const x0=bin(Math.min(a.x,b.x)-10), x1=bin(Math.max(a.x,b.x)+10);
    const z0=bin(Math.min(a.z,b.z)-10), z1=bin(Math.max(a.z,b.z)+10);
    for (let j=z0; j<=z1; j++) for (let k=x0; k<=x1; k++) bins[j*17+k].push(seg);
  }
  return (x,z) => {
    if (!(Math.abs(x)<R && Math.abs(z)<R)) return 10;
    let best=100;
    for (const s of bins[bin(z)*17+bin(x)]) {
      const dx=x-s.x, dz=z-s.z;
      const u=clamp((dx*s.dx+dz*s.dz)*s.scale,0,1);
      const a=dx-u*s.dx, b=dz-u*s.dz;
      best=Math.min(best,a*a+b*b);
    }
    return Math.sqrt(best);
  };
}

// Keep roads on a single continuous surface, even at shared sections and junctions.
// Each sample casts an upper and lower cone with a common slope. Their midline
// reconciles conflicting requests. Site discs are hard limits on each request.
function gradeRoads(h,sites,paths,road) {
  const pads = Object.entries(sites).map(([name,s]) => ({...s,r:radii[name]+margin}));
  const samples=[];
  for (const path of paths) {
    for (const p of path) {
      let y=Math.max(0.88,read(h,p.x,p.z));
      for (const s of pads) {
        const rise=grade*Math.max(0,dist(s,p)-s.r);
        y=clamp(y,s.y-rise,s.y+rise);
      }
      samples.push({...p,y,r:0});
    }
  }
  samples.push(...pads);
  const {port}=sites;
  for (let k=0; k<h.length; k++) {
    const x=k%N*0.5-R, z=Math.floor(k/N)*0.5-R;
    const d=road(x,z);
    if (d<4.5) {
      let upper=Infinity, lower=-Infinity;
      for (const s of samples) {
        const limit=grade*Math.max(0,length(x-s.x,z-s.z)-s.r);
        upper=Math.min(upper,s.y+limit);
        lower=Math.max(lower,s.y-limit);
      }
      h[k]=mix(0.5*(upper+lower),h[k],fade(1.65,4.5,d));
    }
    for (const s of pads) {
      const dx=x-s.x, dz=z-s.z;
      if (dx*dx+dz*dz<=s.r*s.r) h[k]=s.y;
    }
    // Keep a clear channel for the pier, without clipping the rest of the coast.
    const left=Math.abs(x-port.x), out=z-port.z;
    if (left<8 && out>4.5) {
      const floor=Math.max(-2.4, 1-(out-4.5));
      h[k]=mix(h[k],Math.min(h[k],floor),fade(8,5,left));
    }
  }
}

export function generateIsland({seed,form,relief,ink}) {
  if (!Number.isInteger(seed) || seed<0 || seed>2147483647) throw new RangeError('Invalid seed');
  if (!['bay','ridge','lagoon','cape','sketch'].includes(form)) throw new RangeError('Invalid form');
  if (!Number.isFinite(relief) || relief<0.5 || relief>1.6) throw new RangeError('Invalid relief');
  const {h,side,stroke}=form==='sketch' ? strokeCoast(seed,relief,validateInk(ink)) : coast(seed,form,relief);
  const {sites,counts,packed}=chooseSites(h,seed,form,side,stroke);
  terraces(h,sites);
  const paths={}, used=new Uint8Array(G*G), filled=[];
  for (const goal of ['village','hill','garden']) {
    const planned=search(h,sites,goal,used);
    if (planned.fill) filled.push(goal);
    paths[goal]=smoothPath(planned.path);
  }
  const height=(x,z)=>read(h,x,z);
  const lines=Object.values(paths), road=roadDistance(lines);
  gradeRoads(h,sites,lines,road);
  const routes={};
  for (const [goal,path] of Object.entries(paths)) routes[goal]=path.map(({x,z})=>[x,height(x,z),z]);
  const stats={candidates:counts,seaView:sight(h,sites.hill),filled};
  if (stroke) stats.packed=!!packed;
  return {height,road,sites,routes,stats};
}
