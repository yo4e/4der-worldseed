import { birchForm } from '../vendor/petite/birch-form.mjs';

export { birchForm };

const version = 'petite-birch/2f920a0';

/** Resolve the 30 canonical branch paths in world metres, before mesh LOD. */
export function birchParts(tree, space = 'lake') {
  const { id: object, seed, h, individual, x, y, z, yaw = 0 } = tree;
  if (![space, object].every(s => typeof s === 'string' && s.trim() && s.length <= 2048)) {
    throw new TypeError('Expected nonempty space and tree.id strings of at most 2048 code units');
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError('Expected tree.seed to be a uint32');
  }
  if (typeof individual !== 'boolean' || !Number.isFinite(h) || h <= 0) {
    throw new TypeError('Expected boolean tree.individual and positive finite tree.h');
  }
  if (![x, y, z, yaw].every(Number.isFinite)) {
    throw new TypeError('Expected finite tree.x, tree.y, tree.z and tree.yaw');
  }

  // Preserve the inputs, even where the generator clamps or ignores height.
  const shape = JSON.stringify([seed, h, individual]);
  const form = birchForm(seed, { h, individual });
  const c = Math.cos(yaw), s = Math.sin(yaw);
  function world([px, py, pz]) {
    return [x + (c * px + s * pz), y + 0.1 + py, z + (c * pz - s * px)];
  }
  function branch(part, points) {
    const path = points.map(world);
    return { space, object, part, version, shape, path };
  }
  const parts = [branch('main', form.main)];
  for (let i = 0; i < 29; i++) parts.push(branch('bough/' + i, form.bough(i).points));
  return parts;
}
