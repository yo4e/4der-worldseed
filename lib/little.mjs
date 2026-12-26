// Little L 1 bridge. The pinned upstream modules and their license are in vendor/little-l.
import { World, compile, parse } from '../vendor/little-l/src/language.mjs';
import { Batch, camera, dot, sub } from '../vendor/little-l/src/space.mjs';
export { Renderer } from '../vendor/little-l/src/renderer.mjs';
export { World, compile };

// Expanded nodes have numeric parents. A new sibling can change every later
// index. Recover the defining 'use' names from syntax while walking by ID.
function describe(source, scene, compare = false) {
  const { items } = parse(source);
  const context = [];
  const shapes = new Map();
  for (const [i, n] of scene.nodes.entries()) {
    const parent = context[n.parent];
    const name = n.id.slice(n.id.lastIndexOf('/') + 1);
    const syntax = n.kind === 'copy' ? parent.syntax : items.get((parent?.prefix ?? '') + name);
    const prefix = (syntax.ref ?? syntax.path) + '/';
    // Ordered scales retain which level owns each scale. The binding already
    // includes the full expanded ID, including repeat indices and all parents.
    const scale = n.scale?.some(x => x !== 1) ? n.scale : null;
    const origin = [...(parent?.origin ?? []), [n.kind, syntax.ref ?? null, scale]];
    const state = { syntax, prefix, origin };
    if (compare) {
      // Motion and visibility on a parent affect every descendant. Compare
      // the authored motion, not one frame where two animations may coincide.
      state.pose = [...(parent?.pose ?? []),
        [n.at, n.rot, n.spin, n.bob, n.sway, n.hidden, n.near]];
    }
    context.push(state);
    if (!n.mat) continue;
    const shape = JSON.stringify([origin, n.a]);
    const signature = compare
      ? JSON.stringify([shape, state.pose, n.mat[0].toLowerCase(), n.mat[1]]) : null;
    shapes.set(n.id, { index: i, shape, signature });
  }
  return shapes;
}

// Keep one prepared scene when sampling animation. Distance culling is a
// display decision. An explicit hide, including on a parent, holds a note.
export function prepareLittle(source, space = 'harbor') {
  if (typeof space !== 'string' || !space.trim() || space.length > 2048)
    throw new TypeError('Invalid Little L space');
  const scene = compile(source);
  const shapes = describe(source, scene);
  const nodes = scene.nodes.map(n => n.near ? { ...n, near: undefined } : n);
  const batch = new Batch({ ...scene, nodes });
  const view = scene.settings.view;
  const cam = camera(view.slice(0, 3), view.slice(3));
  function at(seconds = 0) {
    if (!Number.isFinite(seconds)) throw new TypeError('Invalid Little L time');
    batch.update(seconds, cam, 1, 1);
    const parts = [];
    for (const [object, { index, shape }] of shapes) {
      if (batch.mask[index]) continue;
      const point = Array.from(batch.transforms[index].subarray(9, 12));
      if (!point.every(Number.isFinite)) throw new RangeError('Invalid Little L transform');
      parts.push({ space, object, part: 'origin', version: 'little-l/1', shape, path: [point] });
    }
    return parts;
  }
  return { scene, at };
}

export function littleParts(source, space = 'harbor', seconds = 0) {
  return prepareLittle(source, space).at(seconds);
}

// Same perspective as the pinned Classic mesh shader. CSS origin at top left.
// No depth readback: an in-frame position can be hidden behind another shape.
export function projectLittle(point, view, width, height) {
  if (![width, height].every(n => Number.isFinite(n) && n > 0)) return null;
  const cam = camera(view.slice(0, 3), view.slice(3, 6));
  const delta = sub(point, cam.eye);
  const depth = dot(delta, cam.f);
  if (!(depth >= .04 && depth <= 550)) return null;
  const scale = 2.12 * height / (2 * depth);
  const x = width / 2 + dot(delta, cam.r) * scale;
  const y = height / 2 - dot(delta, cam.u) * scale;
  return x >= 0 && x <= width && y >= 0 && y <= height ? [x, y] : null;
}

// Run the candidate atomically in a disposable upstream World. Count actual
// expanded primitives, not operations, groups, definitions or GPU instances.
export function previewLittle(source, patch, revision = 0) {
  if (!Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER)
    throw new RangeError('Invalid Little L revision');
  const world = new World(source);
  world.revision = revision;
  const original = world.scene;
  const next = world.apply(patch);
  const before = describe(source, original, true);
  const after = describe(next.source, world.scene, true);
  const changed = [], removed = [], added = [];
  for (const [id, previous] of before) {
    if (!after.has(id)) removed.push(id);
    else if (previous.signature !== after.get(id).signature) changed.push(id);
  }
  for (const id of after.keys()) if (!before.has(id)) added.push(id);
  const settings = ['seed', 'sky', 'sun', 'view', 'ground'].filter(key =>
    JSON.stringify(original.settings[key]) !== JSON.stringify(world.scene.settings[key]));
  return { ...next, changed, removed, added, settings };
}

// Produce a native patch and verify its effect before returning it. Preserve
// existing movement, visibility and inline comments on the single edit line.
export function tintLittle(source, id, color, revision = 0) {
  if (typeof color !== 'string' || !/^#[\da-f]{6}$/i.test(color))
    throw new TypeError('Expected #rrggbb');
  if (typeof id !== 'string' || !compile(source).nodes.some(n => n.id === id && n.mat))
    throw new Error('Expected an expanded shape ID');
  const { items, lines } = parse(source);
  const key = '@edit/' + id;
  const old = items.get(key);
  let code = 'edit ' + id + ' tint ' + color;
  if (old) {
    const line = lines[old.start];
    const comment = line.indexOf('//');
    const end = comment === -1 ? line.length : comment;
    code = old.tint ? line.replace(old.tint, color) :
      line.slice(0, end).trimEnd() + ' tint ' + color + (comment < 0 ? '' : ' ' + line.slice(end));
  }
  const patch = { base: revision, ops: [{ op: old ? 'set' : 'add', path: old ? key : '', code }] };
  const check = previewLittle(source, patch, revision);
  if (check.added.length || check.removed.length || check.settings.length ||
      check.changed.some(other => other !== id)) throw new Error('Unexpected Little L tint scope');
  return patch;
}
