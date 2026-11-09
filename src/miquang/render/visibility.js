// Apply once at creation/replacement of a closed facade/roof shell, including
// each LOD's renderable children. Do not override gameplay visibility, layers,
// side/collision data or Three's native frustum. No invisible collision walls.
export function preserveFacadeVisibility(root) {
  let count = 0;
  root.traverse(o => {
    if (o.isMesh || o.isLine || o.isSprite) {
      o.userData.keepVisible = true;
      count++;
    }
  });
  return count;
}
