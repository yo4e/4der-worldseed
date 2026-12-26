// MIT · 4der Branchmark. No browser, generator or storage dependency.
// The host owns the vocabulary. Never infer identity from an array index or proximity.
function checkRef(value) {
  for (const k of ['space', 'object', 'part', 'version', 'shape']) {
    const s = value?.[k];
    if (typeof s !== 'string' || !s.trim() || s.length > (k === 'shape' ? 16384 : 2048)) {
      throw new TypeError('Invalid anchor ' + k);
    }
  }
}

function checkRatio(u) {
  if (!Number.isFinite(u) || u < 0 || u > 1) throw new RangeError('u must be in [0, 1]');
}

function checkPath(path) {
  if (!Array.isArray(path) || !path.length) throw new TypeError('Expected a point or polyline');
  for (const p of path) {
    if (!Array.isArray(p) || p.length !== 3 || !Number.isFinite(p[0]) ||
        !Number.isFinite(p[1]) || !Number.isFinite(p[2])) throw new TypeError('Invalid XYZ');
  }
}

// Constant or coincident points are legitimate anchors too.
export function along(path, u) {
  checkPath(path);
  checkRatio(u);
  const d = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
  let total = 0;
  for (let i = 1; i < path.length; i++) total += d(path[i-1], path[i]);
  if (!Number.isFinite(total)) throw new RangeError('Path length overflow');
  if (!u || !total) return [...path[0]];
  if (u === 1) return [...path.at(-1)];
  let left = total * u;
  for (let i = 1; i < path.length; i++) {
    const a = path[i-1], b = path[i], segment = d(a,b);
    if (segment && left <= segment) return a.map((x,j) => x + (b[j]-x) * (left / segment));
    left -= segment;
  }
  return [...path.at(-1)];
}

export function bind(descriptor, u = 0) {
  checkRef(descriptor);
  checkPath(descriptor.path);
  checkRatio(u);
  const {space,object,part,version,shape} = descriptor;
  return {space,object,part,version,shape,u};
}

const key = p => JSON.stringify([p.space, p.object, p.part]);

// One index per frame/snapshot. Copy only geometry and identity fields, never the original scene.
export function createResolver(parts) {
  const index = new Map();
  for (const p of parts) {
    const ref = bind(p);
    const k = key(ref);
    index.set(k, index.has(k) ? null : {...ref, path:p.path.map(v => [...v])});
  }
  return target => {
    checkRef(target);
    checkRatio(target.u);
    const p = index.get(key(target));
    if (p === undefined) return {status:'missing',point:null};
    if (p === null) return {status:'ambiguous',point:null};
    if (p.version !== target.version) return {status:'version',point:null};
    if (p.shape !== target.shape) return {status:'shape',point:null};
    return {status:'attached',point:along(p.path,target.u)};
  };
}

export const resolve = (target, parts) => createResolver(parts)(target);

// Compare bindings without passing note bodies. Return each reason, even when no position exists.
export function audit(targets, before, after, epsilon = 1e-6) {
  if (!Number.isFinite(epsilon) || epsilon < 0) throw new RangeError('Invalid tolerance');
  const a = createResolver(before), b = createResolver(after);
  return targets.map(target => {
    const from = a(target), to = b(target);
    const distance = from.point && to.point ?
      Math.hypot(...from.point.map((v,i)=>v-to.point[i])) : null;
    if (distance !== null && !Number.isFinite(distance)) throw new RangeError("Distance overflow");
    const change = !to.point ? 'held' : !from.point ? 'restored' :
      distance > epsilon ? 'moved' : 'kept';
    return {from,to,change,distance};
  });
}
