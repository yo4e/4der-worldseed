// Worldseed｜4der向け実験プロトタイプ · vegetation in world metres. All randomness is local to a plant.
// Kind 1 follows the wind. Kind 5 also carries corners of a cutout leaf spray.
import { birchForm, birchParts } from './birch.mjs';

const { sin, cos, hypot, abs, max, min, PI, imul } = Math;
const TAU = PI * 2;
const stone = 6, wood = 7;
const exclusion = { port: 5, hill: 6, village: 10, garden: 7 };
const foliage = {
  spring: [0x90b958, 0x71aa67, 0xb1ce64, 0x69a878, 0xa2bc4b],
  summer: [0x64a351, 0x418865, 0x86ab4b, 0x3f9066, 0x9fbd50],
  autumn: [0xd4692e, 0xeab03b, 0xc55332, 0xb99231, 0xef8d36],
  winter: [0xa5bfc1, 0x84a6af, 0xc6d8d8, 0x9ebabc, 0xafc8c8]
};
const wildflowers = {
  spring: [0xfff8d6, 0xffc94f, 0xf4868c, 0xa59bdc, 0xef637a],
  summer: [0xfff7da, 0xffc02a, 0xf4643c, 0x948bdb, 0xc679bd],
  autumn: [0xf7e6a4, 0xfab42f, 0xce5928, 0xac687a, 0xe89931],
  winter: [0xe7f5f5, 0x95b2b5, 0xda6560, 0xbd745b, 0xf9fafa]
};

function scramble(n) {
  n = imul(n ^ (n >>> 16), 0x7feb352d);
  n = imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}
function random(seed, id) {
  let n = seed ^ imul(id + 1, 0x9e3779b9);
  return () => scramble(n += 0x6d2b79f5) / 4294967296;
}
const pick = (list, r) => list[Math.floor(r * list.length)];
const add = ([x, y, z], dx, dy, dz) => [x + dx, y + dy, z + dz];
const offset = (p, a, r, h) => add(p, cos(a) * r, h, sin(a) * r);
const mix = (a, b, t) => [a[0] + t*(b[0]-a[0]), a[1] + t*(b[1]-a[1]), a[2] + t*(b[2]-a[2])];
function tint(a, b, t) {
  t=min(1,max(0,t));
  const channel = k => Math.round((a>>k & 255)*(1-t) + (b>>k & 255)*t);
  return channel(16)<<16 | channel(8)<<8 | channel(0);
}
const shade = (color, t) => tint(color, 0x162f40, t);
const sun = (color, t) => tint(color, 0xfff0b8, t);

// One jittered point per cell. An independent weight per cell makes any
// density a subset of denser stands, even when the maximum count is reached.
function candidates(island, seed, cells, domain, visit) {
  const phase = (seed % 131) * 0.31;
  const spacing = 132 / cells;
  const hill = island.sites.hill, sea = island.stats?.seaView;
  const dx = sea && hill ? sea.x-hill.x : 0, dz = sea && hill ? sea.z-hill.z : 0;
  const span = dx*dx + dz*dz;
  for (let i = 0; i < cells*cells; i++) {
    const id = scramble(seed ^ imul(i + 1, domain));
    const r = random(id, 0);
    const x = (i % cells + 0.14 + 0.72*r()) * spacing - 66;
    const z = (Math.floor(i / cells) + 0.14 + 0.72*r()) * spacing - 66;
    const y = island.height(x, z);
    if (!(y > -0.38)) continue;
    const road = island.road(x, z);
    if (road < 1.48) continue;
    // The curve of the road, building sites, and the terrain solver's line
    // from the hill to the sea share one conservative horizontal clearance.
    let margin = road - 2;
    for (const name in exclusion) {
      const site = island.sites[name];
      if (site) margin = min(margin, hypot(x - site.x, z - site.z) - exclusion[name]);
    }
    if (span > 0) {
      const t = min(1,max(0,((x-hill.x)*dx + (z-hill.z)*dz)/span));
      margin = min(margin, hypot(x-hill.x-t*dx, z-hill.z-t*dz) - .55);
    }
    const patch = 0.5 + 0.22*sin(x*0.22 + z*0.13 + phase) +
      0.18*cos(z*0.27 - phase) + 0.1*sin(x*0.47 - z*0.41);
    visit({ id, x, y, z, road, margin, patch }, r);
  }
}
function slope(island, { x, z }) {
  return hypot(island.height(x+0.5, z) - island.height(x-0.5, z),
    island.height(x, z+0.5) - island.height(x, z-0.5));
}

export function woodland(island, {seed, density}) {
  const pool = [];
  candidates(island, seed, 39, 0x13bafe35, (p, r) => {
    if (p.y < 0.64 || p.margin < 0.3 || p.road < 2.3 || slope(island, p) > 0.86) return;
    // Leave sunny clearings. Evergreens are more frequent above the village.
    if (r() > 0.45 + p.patch * 0.64) return;
    const choice = r();
    const species = choice < min(0.54, 0.14 + p.y*0.034) ? 'fir'
      : choice > 0.85 ? 'cypress' : 'crown';
    const h = (3.4 + 3.2*r()) * (species === 'crown' ? 0.83 : 1);
    const width = h * (species === 'crown' ? 0.33 : species === 'fir' ? 0.21 : 0.105) * (0.84 + 0.29*r());
    // Enclose inclined trunks, the longest offshoots, petals and wind.
    const reach = species==='crown' ? 1.65*width + .107*h + .3 : 1.12*width + .08*h + .08;
    if (p.margin < reach) return;
    pool.push({ id:p.id, x:p.x, y:p.y, z:p.z, h, width, species, priority:r(), threshold:r() });
  });
  return pool.sort((a,b) => a.priority - b.priority).slice(0, 204).filter(t => t.threshold < density);
}

// Rings share vertices along the axis, so a crooked branch has no open elbows.
function tube(mesh, path, start, end, color, sides = 4, kind = 0) {
  let last;
  const first = path[0], tip = path.at(-1);
  const vertical = abs(tip[1] - first[1]) > hypot(tip[0] - first[0], tip[2] - first[2]);
  for (let i = 0; i < path.length; i++) {
    const a = path[max(i-1,0)], b = path[min(i+1,path.length-1)];
    const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2], d = hypot(dx,dy,dz) || 1;
    const ux = vertical ? dy : -dz, uy = vertical ? -dx : 0, uz = vertical ? 0 : dx;
    const l = hypot(ux,uy,uz) || 1;
    const vx = (uy*dz-uz*dy)/d, vy = (uz*dx-ux*dz)/d, vz = (ux*dy-uy*dx)/d;
    const radius = (start + (end - start)*i/(path.length-1)) / l;
    const ring = [];
    for (let j = 0; j < sides; j++) {
      const theta = TAU*j/sides, c = cos(theta)*radius, s = sin(theta)*radius;
      ring.push(add(path[i], c*ux+s*vx, c*uy+s*vy, c*uz+s*vz));
    }
    if (last) for (let j = 0; j < sides; j++) {
      const k = (j+1)%sides;
      mesh.tri(last[j], ring[j], last[k], color, kind, wood);
      mesh.tri(last[k], ring[j], ring[k], color, kind, wood);
    }
    last = ring;
  }
}

// Offset rings produce broken silhouettes, a cooler underside and a lit crown.
function cluster(mesh, center, w, h, d, color, r, snow = false, kind = 1, n = 5) {
  const top = add(center, w*(r()-.5)*.53, h, d*(r()-.5)*.43);
  const base = add(center, 0, -.84*h, 0);
  const lower = [], upper = [], phase = TAU*r();
  for (let j = 0; j < n; j++) {
    const a = phase + TAU*j/n, b = a + 1.8/n;
    const f = 0.86 + 0.25*r(), g = 0.62 + 0.25*r();
    lower.push(add(center, w*f*cos(a), h*(-.23+.27*r()), d*f*sin(a)));
    upper.push(add(center, w*g*cos(b), h*(.39+.28*r()), d*g*sin(b)));
  }
  const finish = kind===0 ? stone : 0;
  const bottom = shade(color, 0.32);
  const cap = snow ? 0xf2f7f8 : sun(color, 0.18);
  for (let j = 0; j < n; j++) {
    const k = (j+1)%n;
    mesh.tri(base, lower[j], lower[k], bottom, kind, finish);
    mesh.tri(lower[j], upper[j], lower[k], shade(color, .11*r()), kind, finish);
    mesh.tri(lower[k], upper[j], upper[k], snow ? 0xc8dcdf : color, kind, finish);
    mesh.tri(top, upper[k], upper[j], cap, kind, finish);
  }
}

// A folded leaf, needle spray, or long grass blade.
function leaf(mesh, p, a, length, rise, width, color) {
  const tip = offset(p, a, length, rise);
  const mid = add(mix(p,tip,.46), 0, .13*length, 0);
  const side = offset(mid, a + PI/2, width, 0);
  const other = offset(mid, a - PI/2, width, .07*width);
  mesh.tri(p, side, tip, color, 1);
  mesh.tri(p, tip, other, sun(color, .14), 1);
}

// Sprays are anchored in the tree, never billboarded towards the camera. The
// low two bits of the spare vertex byte give u and v, the rest select a layer.
function spray(mesh,p,tip,width,roll,color,layer) {
  const dx=tip[0]-p[0],dy=tip[1]-p[1],dz=tip[2]-p[2];
  const span=hypot(dx,dz),len=hypot(span,dy);
  if(span<1e-7)return;
  const u=.5*width*cos(roll)/span,v=.5*width*sin(roll)/len;
  const x=-dz*u-dx*dy*v/span,y=span*v,z=dx*u-dz*dy*v/span;
  const a=add(p,-x,-y,-z),b=add(p,x,y,z);
  const c=add(tip,-x,-y,-z),d=add(tip,x,y,z);
  const k=layer*4;
  mesh.tri(a,b,d,color,5,[k,k+1,k+3]);
  mesh.tri(a,d,c,color,5,[k,k+3,k+2]);
}

// Fork each of the original crown axes into twigs. Shoots alternate along
// a twig rather than radiating from a single point, even at the coarsest LOD.
function canopy(mesh,p,w,h,d,color,r,forks,snow=false) {
  const phase=TAU*r();
  for(let j=0;j<forks;j++){
    const t=(j+r())/forks,up=1.08*t-.44;
    const a=phase+j*2.4+.42*r();
    const radial=(.32+.30*r())*Math.sqrt(1-up*up);
    const end=add(p,w*cos(a)*radial,h*up,d*sin(a)*radial);
    const radius=.012*min(w+h,1.1);
    mesh.tri(add(p,radius,0,0),add(p,-radius,0,0),end,0x6e5037,0,wood);
    mesh.tri(add(p,0,0,radius),add(p,0,0,-radius),end,0x7d5d48,0,wood);
    for(let i=0;i<3;i++){
      const q=mix(p,end,.26+i*.34+.06*r());
      const angle=a+(i===2?.62*(r()-.5):(i===1?-1:1)*(.75+r()));
      const side=.38+.29*r(),rise=(r()-.46)*.79+.43*up;
      const tip=add(q,w*cos(angle)*side,h*rise,d*sin(angle)*side);
      const green=shade(color,.12+.23*(1-t)-.17*r());
      const hue=snow&&t>.56?0xe7eef2:sun(green,.11*t+.09*r());
      spray(mesh,q,tip,(w+d)*(.26+.13*r()),PI*r(),hue,r()<.5?0:1);
    }
  }
}

function conifer(mesh,tree,season,lean,bark,color) {
  const {x,y,z,h,width,id,species}=tree;
  const cypress=species==='cypress',r=random(id,31);
  const axis=u=>[x+lean*u,y+h*u,z];
  tube(mesh,[axis(.61),axis(1)],h*.019,.005,bark,4);
  const levels=cypress?13:11;
  for(let j=0;j<levels;j++){
    const t=j/levels,phase=r()*TAU;
    const tier=cypress?.09+t*.83:.28+t*.66;
    const span=width*(cypress?.44+.51*sin(.33+t*PI):1-.89*t);
    const count=cypress?7:10-Math.floor(t*5);
    for(let i=0;i<count;i++){
      const a=phase+TAU*(i+.44*r())/count;
      const p=axis(tier+(r()-.5)*.061);
      const rise=h*(cypress?.12+.092*r():-.067+.14*t+.042*r());
      const reach=span*(.76+.28*r());
      const tip=offset(p,a,reach,rise);
      const green=tint(color,0x385634,.33);
      const lit=sun(green,(season==='spring'?.10:.04)+.09*t+.09*r());
      const hue=season==='winter'&&r()<.70?0xe6eff2:lit;
      // Two differently inclined sprays keep the branches legible from
      // above and below, with daylight passing through the outer needles.
      const w=span*.92+.06;
      spray(mesh,p,tip,w,(r()-.5)*1.28,hue,cypress?3:2);
      const end=offset(p,a+.19,reach*.89,rise+h*.044);
      spray(mesh,p,end,w*.83,.82+1.56*r(),shade(lit,.19),cypress?3:2);
    }
  }
}

function evergreen(mesh, tree, season, realistic) {
  const { id, x, y, z, h, width, species } = tree;
  const r = random(id, 1), winter = season === 'winter';
  const base = [x,y,z], lean = (r()-.5)*.14*h;
  const bark = pick([0x7e5840, 0x664634, 0x855c47], r());
  const color = pick([0x275e51, 0x316b54, 0x49805a, 0x3c7465, 0x58894e], r());
  tube(mesh, [add(base,0,-.32,0), add(base,lean*.6,h*.64,0)], h*.034,h*.019,bark);
  if(realistic)return conifer(mesh,tree,season,lean,bark,color);
  if (species === 'cypress') {
    const tint = shade(color, .06);
    cluster(mesh, add(base,lean*.55,.54*h,0), width, h*.46, width*.83, tint, r, winter);
    cluster(mesh, add(base,lean,.77*h,0), width*.71, h*.31, width*.63, color, r, winter);
    return;
  }
  // Each skirt has low points, notches, a visible underside and a snow line.
  for (let tier = 0; tier < 4; tier++) {
    const t = tier / 3, radius = width*(1 - .52*t);
    const ring = add(base, lean*(.2 + .55*t), (.24+.49*t)*h, 0);
    const top = add(ring, lean*.26, h*(.36-.07*t), 0);
    const rim = [], shoulder = [], phase = r()*TAU;
    const green = season === 'spring' ? sun(color,.09+.08*t) : sun(color,.105*t);
    for (let j = 0; j < 10; j++) {
      const notch = j%2, angle = phase+TAU*j/10;
      const end = offset(ring, angle, radius*(1.06 - notch*.29 - .12*r()),
        h*(.05*notch - .04*r()));
      rim.push(end);
      shoulder.push(mix(end, top, .15+.24*r()));
    }
    for (let j = 0; j < 10; j++) {
      const k = (j+1)%10;
      mesh.tri(add(ring,0,-h*.042,0), rim[j], rim[k], shade(green,.22), 1);
      if (winter) {
        mesh.tri(rim[j], shoulder[j], rim[k], green, 1);
        mesh.tri(rim[k], shoulder[j], shoulder[k], 0xd0e5ed, 1);
        mesh.tri(top, shoulder[k], shoulder[j], 0xf5fafc, 1);
      } else {
        mesh.tri(top, rim[k], rim[j], j%2 ? green : shade(green,.08), 1);
      }
    }
  }
}

function broadleaf(mesh, tree, season, realistic) {
  const { id, x, y, z, h, width } = tree;
  const r = random(id,2);
  const blossom = r() < .31 && season === 'spring';
  const winter = season === 'winter';
  const color = blossom ? pick([0xe997a7,0xeeb2b8,0xffc6ab],r()) : pick(foliage[season], r());
  const bark = pick([0x74503c,0x825a48,0x80624c,0x624d40], r());
  const base = [x,y-.23,z], joint = add(base,(r()-.5)*h*.15, h*.42, (r()-.5)*h*.15);
  const angle = r()*TAU;
  tube(mesh,[base,joint], h*.042,h*.027,bark,5);
  for (let i = 0; i < 4; i++) {
    const a = angle+i*2.4;
    const p = offset(joint, a, width*(i===3?.13:.48+.23*r()), h*(.21+i*.068));
    const q = mix(joint, p, .66);
    const crown = random(id, 200+i);
    tube(mesh, [joint, p], h*.023, h*.01, bark, 3);
    if (winter) {
      for (let j=0; j<2; j++) {
        const tip = offset(p, a+(j?1:-1), width*.41, (.14+.15*crown())*h);
        tube(mesh, [p, tip], h*.009, h*.002, shade(bark,.15), 3);
      }
      if(realistic) {
        for(let j=0;j<4;j++){
          const tip=offset(p,a+2.4*j,width*(.19+.27*crown()),h*(.06+.18*crown()));
          tube(mesh,[p,tip],h*.006,.004,bark,3);
          tube(mesh,[mix(p,tip,.49),offset(tip,a+2.4*j+2,width*.17,0)],.014,.003,bark,3);
        }
        tube(mesh,[add(joint,0,h*.021,0),add(p,0,h*.009,0)],h*.012,h*.006,0xe6eef0,3);
      }else cluster(mesh, q, .41*width, .11*h, .34*width, color, crown, true, 1, 4);
    } else {
      const k = .62 + .22*crown();
      const height=h*(.18+.12*crown());
      if(realistic){
        const hue=season==='summer'?tint(color,0x849238,.42):color;
        canopy(mesh,p,width*k,height,width*(1.42-k),sun(hue,.034*i),crown,9);
      }else cluster(mesh,p,width*k,height,width*(1.42-k),sun(color,.04*i),crown);
      if (blossom) leaf(mesh, offset(p,a,width*k*.77,h*.09), a,.33,.11,.16,0xfff5da);
    }
  }
}

// Patch colors deliberately repeat over several metres instead of changing
// randomly per blossom. Crossed heads read at eye level and from the sky.
function flower(mesh, base, height, radius, a, color, detail = false) {
  const tip = offset(base, a, height*.22, height);
  const stalk = offset(base, a + PI/2, detail ? .013 : .024, 0);
  mesh.tri(base, stalk, tip, 0x497639, 1);
  mesh.tri(offset(base, a, .018, 0), base, tip, 0x648742, 1);
  if (detail) {
    const mid = mix(base,tip,.52);
    leaf(mesh, mid, a+2, .11, .08, .036, 0x568434);
    leaf(mesh, mid, a-1, .09, .06, .032, 0x72a241);
    for (let i = 0; i < 5; i++) {
      const angle = a + i*TAU/5;
      const edge = offset(tip, angle, radius, .36*radius);
      const m = mix(tip,edge,.63);
      mesh.tri(tip, offset(m,angle+PI/2,radius*.39,0), edge, color, 1);
      mesh.tri(tip, edge, offset(m,angle-PI/2,radius*.39,0), sun(color,.24), 1);
    }
    mesh.tri(offset(tip,a,radius*.34,.018), offset(tip,a+2,radius*.34,.018),
      offset(tip,a+4,radius*.34,.018),0xffbd25,1);
  } else {
    const center = add(tip,0,.56*radius,0);
    for (let i = 0; i < 4; i++) {
      const angle = a+i*PI/2;
      mesh.tri(center, offset(tip,angle,radius,0), offset(tip,angle+PI/2,radius,0), color, 1);
    }
  }
}
function meadow(mesh, island, recipe, detail, realistic) {
  const { season, seed } = recipe, winter = season === 'winter';
  const stats = { rocks:0, shrubs:0, grass:0, flowers:0 };
  const points = [];
  candidates(island, seed, 85, 0x1f123bb5, (p,r) => {
    p.priority = r();
    points.push(p);
  });
  // Limit each layer after shuffling, never by distance from the origin.
  points.sort((a,b)=>a.priority-b.priority);
  for (const p of points) {
    const { x, y, z, road, patch, margin, id } = p;
    const r = random(id, 3);
    const bank = y < .82, steep = !bank && slope(island,p) > .68;
    if ((bank || steep || r() < .027) && stats.rocks < 168 && r() < .54) {
      const w = .30 + r()**2*(bank || steep ? 1.20 : .57);
      if (margin < w*1.5) continue;
      const h = w*(.39 + r()*.55);
      const color = pick([0x89827f,0xafa89c,0xbcb5a8,0x847f79,0x908e94,0xbeac96],r());
      cluster(mesh, [x,y+.16*h,z], w,h,w*(.59+.39*r()), color, r, winter,0,6);
      if (r() < .61) {
        const a = r()*TAU, rx = x + w*cos(a), rz = z + w*sin(a);
        cluster(mesh,[rx,island.height(rx,rz),rz],w*.42,h*.54,w*.4,shade(color,.13),r,winter,0,4);
      }
      stats.rocks++;
      continue;
    }
    if (bank || steep || margin < 0) continue;
    if (margin > 1.5 && stats.shrubs < 143 && r() < .04 + .11*patch) {
      const w = .44 + .52*r(), h = w*(.49 + .62*r());
      const c = pick(foliage[season], r());
      if(realistic){
        canopy(mesh,[x,y+h*.31,z],w,h,w*.87,shade(c,.21),r,6,winter);
        canopy(mesh,[x+w*.66,y+.13*h,z],w*.67,h*.64,w*.61,c,r,4,winter);
      }else{
        cluster(mesh, [x,y+h*.31,z], w,h,w*.87,shade(c,.21),r,winter);
        cluster(mesh, [x+w*.66,y+.13*h,z], w*.67,h*.64,w*.61,c,r,winter,1,4);
      }
      stats.shrubs++;
      continue;
    }
    const base = [x,y-.047,z], phase = r()*TAU;
    if (stats.grass < 1090 && r() < (winter ? .19 : .77)) {
      const g = winter ? 0xa78062 : season==='autumn' ? 0xce9d42 : 0x73963f;
      const height = .12 + .31*r();
      for (let j = 0; j < 6; j++) {
        const a = phase+j*2.4, p0 = offset(base,a,.34*r(),0);
        p0[1] = island.height(p0[0],p0[2]) - .065;
        const top = offset(p0,a,.10+.13*r(),height*(.66+.55*r()));
        const width=(.043+.04*r())*(realistic?.42:1);
        mesh.tri(p0,offset(p0,a+PI/2,width,0),top,sun(g,.47*r()),1);
      }
      stats.grass++;
    }
    if (winter || stats.flowers >= 790 || r() > .13 + (road < 3.4 ? .36 : .24*patch)) continue;
    const color = pick(wildflowers[season], min(.999,patch));
    const n = r() < .57 ? 2 : 3;
    for (let j = 0; j < n; j++) {
      const q = offset(base, phase+j*2.4, .13+.17*r(), 0);
      q[1] = island.height(q[0],q[2])-.04;
      flower(mesh,q,.26+.28*r(),(.075+.064*r())*(realistic?.64:1),phase+j, j===2 ? 0xffefb5 : color,realistic);
      stats.flowers++;
    }
  }
  // A smaller ring of taller flowers borders the garden, keeping the bench clear.
  const garden = island.sites.garden;
  if (garden && !winter) {
    for (let i=0; i<72; i++) {
      const r = random(seed, 5100+i);
      const a = i*2.4, d = 3.75 + 2.5*r();
      const x = garden.x+cos(a)*d, z = garden.z+sin(a)*d;
      if (island.road(x,z)<1.8 || island.height(x,z)<.61) continue;
      if (abs(x-garden.x)<1.8 && abs(z-garden.z-3)<.78) continue;
      const color = pick(wildflowers[season],r());
      for (let j=0; j<3; j++) {
        const q = offset([x,0,z],j*2+a,.13+.14*r(),0);
        q[1] = island.height(q[0],q[2])-.045;
        flower(mesh,q,.28+.27*r(),(.065+.04*r())*(realistic?.76:1),j+a,j===2 ? 0xfff3bf : color,detail||realistic);
        stats.flowers++;
      }
    }
  }
  return stats;
}

// A birch uses its original stem radius and axis, with thin horizontal
// lenticels placed on the actual polygon faces rather than on a cylinder.
function birchStem(mesh, tree, form, detail, realistic) {
  const { x, y, z, yaw = 0, seed } = tree;
  const c = cos(yaw), s = sin(yaw);
  const root = add([x,y,z],0,.1,0);
  function center(h) {
    const [u,v,w] = form.axis(h);
    return add(root, c*u+s*w, v, c*w-s*u);
  }
  const rows = detail ? 34 : 14, sides = detail ? 15 : 8;
  let last;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, h = -.25 + 8.62*t**1.33;
    const onAxis = center(h), radius = form.radius(h);
    const ring = [];
    for (let j=0; j<sides; j++) {
      const a = TAU*j/sides - yaw;
      const swell = (.041 + .11*Math.exp(-max(0,h)*3.1))*cos(a*5+.32*h);
      ring.push(offset(onAxis, a, radius*(1+swell), 0));
    }
    if (last) for (let j=0; j<sides; j++) {
      const r = random(seed, 12000+i*64+j);
      const k = (j+1)%sides, a=last[j], b=last[k], d=ring[j], e=ring[k];
      const base = realistic ? tint(0x918275,0xeee8d7,(h+.09)*1.25+.12*sin(j*5+h*3))
        : i/rows < .17 ? 0xb7ab97 : 0xeee8d7;
      const bark = shade(base, .035*r());
      mesh.tri(a,d,b,bark,0,wood);
      mesh.tri(b,d,e,bark,0,wood);
      if (r() > (detail ? .5 : .69) || t > .86) continue;
      const v = .15+.62*r(), u = .03+.18*r(), wide = .4+.35*r();
      const band = .027 + .055*r();
      const outward = TAU*(j+.5)/sides - yaw;
      const point = (u,v) => offset(mix(mix(a,b,u),mix(d,e,u),v),outward,.003,0);
      const pigment = r() < .35 ? 0x494144 : 0x827468;
      mesh.tri(point(u,v),point(u+wide*.17,v+band),point(u+wide,v-band*.18),pigment,0,wood);
      if (detail) mesh.tri(point(u,v),point(u+wide,v-band*.18),
        point(u+wide*.69,v-.57*band),shade(pigment,.14),0,wood);
    }
    last = ring;
  }
  for (let i=0; i<7; i++) {
    const a = i*TAU/7 - yaw;
    if(realistic){
      const r=random(seed,17400+i);
      const bend=a+(r()-.5)*.56;
      const shoulder=offset(root,bend,.22,.11+.12*r());
      const middle=offset(root,a,.32+.08*r(),.02+r()*.049);
      const length=.58+.26*r();
      tube(mesh,[center(.36+.23*r()),shoulder,middle,offset(root,bend,length,-.12)],
        .095+.031*r(),.018,tint(0x90806a,0xc1b795,r()*.48),detail?7:4);
      if(detail)tube(mesh,[middle,offset(root,a+.36,length*.84,-.084)],.047,.008,0x897c65,4);
      continue;
    }
    tube(mesh,[center(.37),offset(root,a,.29,.06),offset(root,a+.27,.79,-.21)],
      .115,.015,0xa29a87,detail ? 6 : 3);
  }
}

// Five petals surround a small gold heart. The same flower is bright at
// arm's length and reads as a highlight against a pink canopy in the air.
function blossom(mesh, p, phase, size, color) {
  const center = add(p,0,size*.13,0);
  for (let k=0; k<5; k++) {
    const a = phase+k*TAU/5;
    const outer = offset(p,a,size,size*(.25+.6*cos(a+phase)));
    mesh.tri(center, offset(outer,a+PI/2,size*.42,0),
      offset(outer,a-PI/2,size*.42,0), color, 1);
  }
  mesh.tri(offset(center,phase,.29*size,.004),offset(center,phase+2,.29*size,.004),
    offset(center,phase+4,.29*size,.004),0xffae45,1);
}

// Close to the garden, roll and taper the individual leaves on the sprigs
// within reach of the visitor. No change to the saved bough or its petioles.
function birchLeaf(mesh,p,a,l,rise,w,color) {
  const tip=offset(p,a,l,rise),roll=.65*sin(9*a);
  let left,right;
  for(const [u,radius] of [[.16,.66],[.4,1],[.73,.61]]){
    const mid=add(mix(p,tip,u),0,l*.16*sin(PI*u),0);
    const w1=radius*w*.79,y=w1*roll;
    const b=offset(mid,a+PI/2,w1,y),c=offset(mid,a-PI/2,w1,-y);
    if(!left)mesh.tri(p,b,c,shade(color,.17),1);
    else{
      mesh.tri(left,right,b,color,1);
      mesh.tri(right,b,c,sun(color,u*.18),1);
    }
    left=b;right=c;
  }
  mesh.tri(left,right,tip,sun(color,.17),1);
}

function sprig(mesh, p, a, length, color, r, flowering, bare, realistic) {
  const middle = offset(p, a, length*.54, length*(.27*r()-.11));
  const tip = offset(p, a+.18, length, length*(.31*r()-.62));
  tube(mesh, [p,middle,tip], .0085,.002,0x775848,3,1);
  for (let k=0; k<6; k++) {
    const q = k < 2 ? mix(p,middle,.25+.36*k) : mix(middle,tip,(k-2)*.33);
    const dir = a + (k%2 ? 1 : -1)*(.51+1.08*r());
    const l = .087 + r()*.085;
    const blade=realistic?birchLeaf:leaf;
    if (!bare) blade(mesh, q, dir, l,-l*(.19+.49*r()), l*.42, sun(color,.21*r()));
    if (flowering && k === 5) blossom(mesh, q, dir, .087, r()>.45 ? 0xfff2df : 0xffc2c5);
    if (bare && k === 4) leaf(mesh, q, dir, .039, .074, .014, 0x985331);
  }
}

// Branchmark's 7 + 29×8 control points are used at both levels of detail.
// The larger leaf masses have their own streams, so extra twigs never
// displace an existing crown, an adjacent tree, or a saved note.
function gardenTree(mesh, tree, season, detail, realistic) {
  const parts = birchParts(tree);
  const form = birchForm(tree.seed, tree);
  const winter = season === 'winter', flowering = !!tree.bloom, bare = winter && !flowering;
  const palette = !flowering ? foliage[season] : winter ? [0xd44751,0xbb3942,0xf05a62]
    : [0xe690a1,0xffb29d,0xf9bdbe,0xe394aa,0xf4a3a4];
  const hue = pick(palette, random(tree.seed,440)());
  const top = form.stature*8.4;
  birchStem(mesh,tree,form,detail,realistic);
  for (let i=0; i<parts.length; i++) {
    const path = parts[i].path;
    const r = random(tree.seed, 2300+i);
    const thickness = i === 0 ? .053 : max(.023, .026*form.bough(i-1).extent);
    tube(mesh,path,thickness,.004,0x9b8670,detail ? 6 : 3);
    const dir = Math.atan2(path.at(-1)[2]-path[0][2], path.at(-1)[0]-path[0][0]);
    // Leave the low branch in view. Its small shoots hang beside the trail.
    for (let j=0; j<3; j++) {
      const p = path[i === 0 ? j*2+2 : j*2+3];
      const a = dir+(j%2 ? 1 : -1)*(.54+.92*r());
      const size = i === 0 ? .14 : (.37+.28*r()) * min(1.1,max(.78,top/8.4));
      const q = offset(p, a, .78*size, size*(.07+.53*r()));
      const tone = tint(hue,pick(palette,r()),.49);
      const leafColor = flowering ? 0x79a558 : tone;
      tube(mesh,[p,q],.017,.006,0x80624c,3);
      if (!bare) {
        const crown=random(tree.seed,3700+i*8+j);
        if(realistic){
          const hue=season==='summer'&&!flowering?tint(tone,0x99a537,.43):tone;
          canopy(mesh,q,size,size*.86,size*.96,hue,crown,6,winter);
        }else cluster(mesh,q,size,size*.86,size*.96,tone,crown,winter);
        if (flowering) blossom(mesh, offset(q,a,size*.83,.42*size),a,.107,0xffe2d0);
      } else {
        tube(mesh,[add(p,0,.012,0),add(q,0,.013,0)],.01,.005,0xe9f5f6,3);
        const fork = offset(q,a+.21,.43,.28);
        tube(mesh,[q,fork],.012,.004,0x866654,3);
      }
      const count = detail ? (i === 0 ? 6 : 3) : (i === 0 ? 2 : 0);
      for (let k=0; k<count; k++) {
        const t = random(tree.seed, 6000+i*32+j*8+k);
        const angle = a + k*2.4;
        const origin = realistic?mix(p,q,.55+.45*t()):
          offset(q,angle,bare ? 0 : size*.76,bare ? 0 : size*.08);
        sprig(mesh, origin, angle, .24+.22*t(), leafColor,t,flowering,bare,realistic);
      }
    }
  }
  // A final lateral at arm's reach shares the two fixed leaf origins of
  // the reference birch. The fine version adds surrounding twiglets.
  const [x,y,z] = form.habit([1.255,1.628,1.014]);
  const a = tree.yaw ?? 0;
  const node = [tree.x+cos(a)*x+sin(a)*z, tree.y+.1+y, tree.z-sin(a)*x+cos(a)*z];
  const start = parts[0].path[4], elbow = mix(start,node,.63);
  elbow[1] += .13;
  tube(mesh,[start,elbow,node],.018,.004,0x85644c,detail ? 6 : 3);
  if (!bare) {
    const blade=realistic?birchLeaf:leaf;
    blade(mesh,node,PI-a,.072,-.093,.031,0x81a753);
    blade(mesh,node,-.22-a,.081,-.064,.027,0x99b755);
    if (flowering) blossom(mesh,node,a,.059,0xffcfb0);
  }
}

/** Appends triangles. The detail mesh replaces the overview mesh. */
export function vegetation(mesh, island, recipe, trees, detail = false, realistic = false) {
  const stand = woodland(island,recipe);
  for (const t of stand) {
    if (t.species === 'crown') broadleaf(mesh,t,recipe.season,realistic);
    else evergreen(mesh,t,recipe.season,realistic);
  }
  const understory = meadow(mesh,island,recipe,detail,realistic);
  for (const t of trees) gardenTree(mesh,t,recipe.season,detail,realistic);
  return { count:stand.length, gardenTrees:trees.length, ...understory };
}
