// Candidate search is independent of the renderer, the saved edits and the note list.
import { generateIsland } from './island.mjs';
import { recipe } from './recipe.mjs';

export const wishNames = Object.freeze({
  coast:'海辺の村', quiet:'静かな庭', trail:'長い散歩', close:'近所の庭', view:'高い丘'
});

const phrases = {
  coast:/海辺|海沿い|海岸沿い|浜辺|海(?:岸)?の(?:そば|近く)|海(?:岸)?(?:から|に|が|まで)?近|\b(?:coast|seaside)\b/i,
  quiet:/静か|静けさ|しずか|ひっそり|人里離|離れた庭|庭.{0,6}(?:離す|離し|離れ|遠く)|\bquiet\b/i,
  trail:/長(?:い|く|めの).{0,4}(?:散歩|散策|歩|道)|(?:散歩|散策|道).{0,4}長|たくさん歩|遠回り|\btrail\b/i,
  close:/近所の庭|近くの庭|すぐ会える|村と庭.{0,4}近|庭と村.{0,4}近|村のそば|村の近く|村(?:に|から)近|庭(?:が|に|から)近|\bclose\b/i,
  view:/高い丘|高台|丘(?:が|の|を)?高|見晴らし|眺め[のが][い良]|\bview\b/i
};

export function readWishes(text) {
  const input=text.normalize('NFKC');
  return Object.keys(phrases).filter(key=>phrases[key].test(input));
}

// Flood only sea-connected samples. An inland lake must not win the seaside search.
// The island uses a 0.5 m lattice and bilinear interpolation, so the crossing on
// each lattice edge is found by linear interpolation of its two elevations.
function shoreDistance(height,village) {
  const radius=68, width=4*radius+1, size=width*width;
  const levels=new Float32Array(size), visited=new Uint8Array(size), queue=new Int32Array(size);
  for (let i=0;i<size;i++) levels[i]=height((i%width)/2-radius,Math.floor(i/width)/2-radius);
  // Every point of the outer border lies below sea level.
  visited[0]=1;
  let start=0, end=1, best=Infinity;
  const dx=[-1,1,0,0], dz=[0,0,-1,1];
  while (start<end) {
    const i=queue[start++], x=i%width, z=Math.floor(i/width);
    for (let a=0; a<4; a++) {
      const u=x+dx[a], v=z+dz[a];
      if (u<0||u>=width||v<0||v>=width) continue;
      const j=u+v*width;
      if (visited[j]) continue;
      if (levels[j]<=0) {
        visited[j]=1;
        queue[end++]=j;
      } else {
        const f=levels[i]/(levels[i]-levels[j]);
        const east=(x+f*dx[a])/2-radius-village.x, south=(z+f*dz[a])/2-radius-village.z;
        best=Math.min(best,east*east+south*south);
      }
    }
  }
  return Math.sqrt(best);
}

const horizontal=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function measureIsland({height,sites,routes}) {
  const {village,garden,port,hill}=sites;
  const close=horizontal(village,garden), quiet=Math.min(close,horizontal(port,garden));
  let trail=0;
  for (let i=1;i<routes.hill.length;i++) {
    const [x,y,z]=routes.hill[i], [a,b,c]=routes.hill[i-1];
    trail+=Math.hypot(x-a,y-b,z-c);
  }
  return {coast:shoreDistance(height,village),quiet,trail,close,view:hill.y};
}

// Pairs in metres, from least to most desirable. Absolute scales keep a score
// comparable across searches with the same wishes, regardless of the sample.
const scales = {coast:[40,10], quiet:[15,45], trail:[25,105], close:[50,19], view:[4,14]};

function evaluate(input,seed,wishes) {
  const metrics=measureIsland(generateIsland({...input, seed}));
  let total=0, lowest=1, raw=0;
  for (const key of wishes) {
    const [a,b]=scales[key];
    const value=(metrics[key]-a)/(b-a);
    const bounded=Math.max(0,Math.min(1,value));
    total+=bounded;
    lowest=Math.min(lowest,bounded);
    raw+=value;
  }
  const score=(lowest+total/wishes.length)/2;
  return {result:{seed,metrics,score},raw};
}

export function searchIslands(input,wishes,count=16) {
  const settings=recipe(input);
  if (!Array.isArray(wishes) || wishes.length<1 || wishes.length>3) {
    throw new RangeError('希望を1〜3個選んでください');
  }
  const selected=Object.keys(scales).filter(k=>wishes.includes(k));
  if (selected.length!==wishes.length) throw new TypeError('希望の名前または重複を確認してください');
  if (!Number.isSafeInteger(count) || count<1 || count>128) {
    throw new RangeError('探索数は1〜128の整数で指定してください');
  }
  const current=evaluate(settings,settings.seed,selected).result;
  const alternatives=[];
  // Adjacent seed numbers are a repeatable sampling rule. They do not imply
  // visual similarity. Wrap around at the edges of Little L's seed range.
  for (let i=1;i<count;i++) {
    const delta=i%2 ? (i+1)/2 : -i/2;
    const seed=(settings.seed+delta)&0x7fffffff;
    alternatives.push(evaluate(settings,seed,selected));
  }
  alternatives.sort((a,b)=>b.result.score-a.result.score || b.raw-a.raw || a.result.seed-b.result.seed);
  return {current,best:alternatives.slice(0,3).map(a=>a.result)};
}
