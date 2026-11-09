import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Original procedural interim art, authored here. C2's finished factory takes
 * priority in view.js. No external textures, copyrighted photos, or cube proxies.
 * These readable silhouettes are an integration fallback, not approved C2 art.
 */
export function createRitualProp({ itemId, assets = {}, quality = 'medium' }) {
  const root = new THREE.Group(); root.name = `ritual-fallback:${itemId}`;
  const owned = new Set(); const sides = quality === 'low' ? 10 : 20;
  const material = (color, roughness = .65, metalness = 0) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness }); owned.add(m); return m; };
  const metal = material(0x555d60, .3, .7), bronze = material(0x947044, .4, .6), wood = material(0x532b20), ceramic = material(0xe2d8bc, .3), green = material(0x317a39), cream = material(0xf5deb0), red = material(0xce4b31);
  const add = (g, m, x = 0, y = 0, z = 0) => { owned.add(g); const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); return mesh; };
  const cyl = (rt, rb, h, m, x = 0, y = 0, z = 0) => add(new THREE.CylinderGeometry(rt, rb, h, sides), m, x, y, z);
  const ring = (r, tube, m, x = 0, y = 0, z = 0) => { const mesh = add(new THREE.TorusGeometry(r, tube, 6, sides), m, x, y, z); mesh.rotation.x = Math.PI / 2; return mesh; };
  const ball = (r, m, x, y, z, sy = 1) => { const mesh = add(new THREE.SphereGeometry(r, 10, 7), m, x, y, z); mesh.scale.y = sy; return mesh; };
  const leg = (x, z, height = .86) => { cyl(.045, .065, height, wood, x, height / 2, z); ring(.055, .012, bronze, x, .12, z); ring(.048, .01, bronze, x, height - .12, z); };
  switch (itemId) {
    case 'altar_table': {
      // Rounded slab, four turned legs, apron and decorative medallions.
      const top = cyl(.8, .8, .08, wood, 0, .92); top.scale.set(1, 1, .58);
      const edge = ring(.77, .022, bronze, 0, .96); edge.scale.y = .58;
      for (const x of [-.56, .56]) for (const z of [-.27, .27]) leg(x, z);
      for (const z of [-.32, .32]) { const apron = cyl(.065, .065, 1.15, wood, 0, .78, z); apron.rotation.z = Math.PI / 2; }
      for (const x of [-.35, 0, .35]) ball(.065, bronze, x, .78, .36, .7);
      break;
    }
    case 'stove_frame':
      cyl(.32, .25, .28, metal, 0, .22); cyl(.26, .26, .03, material(0x211d1a), 0, .375); ring(.31, .035, metal, 0, .38);
      for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; cyl(.025, .035, .25, metal, Math.cos(a) * .24, .12, Math.sin(a) * .24); const support = cyl(.02, .02, .22, metal, Math.cos(a) * .19, .41, Math.sin(a) * .19); support.rotation.z = Math.PI / 2; support.rotation.y = -a; }
      break;
    case 'pot':
      cyl(.29, .22, .3, metal, 0, .17); ring(.29, .018, metal, 0, .325); cyl(.275, .275, .015, material(0xb08328), 0, .31);
      for (const x of [-.34, .34]) { const handle = ring(.075, .018, metal, x, .24); handle.rotation.x = 0; }
      break;
    case 'firewood':
      for (let i = 0; i < 5; i++) { const log = cyl(.04, .05, .48, wood, (i % 3 - 1) * .08, .05 + Math.floor(i / 3) * .07, 0); log.rotation.x = Math.PI / 2; log.rotation.z = (i % 2) * .25; }
      break;
    case 'charcoal':
      for (let i = 0; i < 7; i++) ball(.065, material(0x22201c), Math.cos(i * 2.4) * .12, .06 + (i % 2) * .06, Math.sin(i * 2.4) * .12, .8);
      break;
    case 'incense': {
      const existing = assets.censer?.clone?.(true);
      if (existing) { root.add(existing); existing.scale.setScalar(.2); }
      else { cyl(.12, .065, .12, bronze, 0, .08); ring(.12, .012, bronze, 0, .14); for (const x of [-.12, .12]) { const handle = ring(.04, .012, bronze, x, .1); handle.rotation.x = 0; } }
      for (let i = -1; i <= 1; i++) { cyl(.003, .003, .32, wood, i * .025, .29); ball(.007, red, i * .025, .453, 0); }
      break;
    }
    case 'candles':
      for (const x of [-.1, .1]) { cyl(.065, .08, .035, bronze, x, .02); cyl(.025, .025, .22, red, x, .14); const flame = ball(.018, material(0xffcb63), x, .27, 0, 1.7); flame.material.emissive.setHex(0xd8751b); }
      break;
    case 'flowers':
      cyl(.065, .045, .18, ceramic, 0, .09); ring(.063, .008, bronze, 0, .18);
      for (let i = 0; i < 5; i++) { const a = i * 2.4, x = Math.cos(a) * .09, z = Math.sin(a) * .09, y = .29 + (i % 2) * .07; cyl(.004, .004, y, green, x, y / 2, z); for (let j = 0; j < 6; j++) ball(.025, cream, x + Math.cos(j) * .025, y, z + Math.sin(j) * .025, .6); ball(.018, bronze, x, y + .01, z); }
      break;
    case 'offering_plate':
    case 'bowl_set':
      cyl(.25, .19, .025, ceramic, 0, .02); ring(.23, .015, ceramic, 0, .035); ring(.18, .005, bronze, 0, .037); break;
    case 'banh_bao':
      cyl(.19, .19, .012, ceramic, 0, .01);
      for (const x of [-.065, .065]) { ball(.075, ceramic, x, .075, 0, .85); for (let j = 0; j < 7; j++) { const pleat = ring(.027 + j * .003, .003, cream, x, .119 - j * .002); pleat.scale.set(1, 1, .8); } ball(.012, cream, x, .14, 0); }
      break;
    case 'mi_quang':
      cyl(.22, .12, .12, ceramic, 0, .065); ring(.22, .012, ceramic, 0, .125); cyl(.20, .20, .008, material(0xa36d27), 0, .095); // deliberately shallow broth
      for (let i = 0; i < 14; i++) { const noodle = ring(.055 + (i % 4) * .016, .008, cream, Math.sin(i * 2) * .09, .11 + (i % 3) * .006, Math.cos(i) * .07); noodle.scale.y = .6; }
      for (let i = 0; i < 3; i++) { const shrimp = add(new THREE.TorusGeometry(.032, .014, 6, 10, Math.PI * 1.6), material(0xe99165), -.08 + i * .07, .14, .04); shrimp.rotation.x = -Math.PI / 2; ball(.035, material(0xa57054), -.09 + i * .06, .14, -.08, .35); }
      for (let i = 0; i < 7; i++) { const leaf = ball(.03, green, Math.cos(i * 2.4) * .15, .14, Math.sin(i * 2.4) * .12, .2); leaf.rotation.z = i; ball(.01, bronze, Math.sin(i) * .1, .15, Math.cos(i) * .07, .6); }
      { const cracker = cyl(.095, .095, .008, cream, .15, .19, -.05); cracker.rotation.z = -.7; for (let i = 0; i < 7; i++) ball(.004, bronze, .14 + Math.sin(i) * .04, .2 + Math.sin(i) * .02, -.05 + Math.cos(i) * .05); }
      break;
    default: throw new Error(`No ritual silhouette for ${itemId}`);
  }
  // Static fallback props are batched by material, rather than one draw per
  // noodle/flower petal. Borrowed licensed GLB children remain asset-owned.
  const batches = new Map();
  for (const mesh of [...root.children]) if (mesh.isMesh) {
    mesh.updateMatrix();
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    const group = batches.get(mesh.material) ?? [];
    group.push(geometry); batches.set(mesh.material, group);
    root.remove(mesh); owned.delete(mesh.geometry); mesh.geometry.dispose();
  }
  for (const [mat, geometries] of batches) {
    const geometry = mergeGeometries(geometries, false);
    for (const g of geometries) g.dispose();
    if (geometry) add(geometry, mat);
  }
  let disposed = false;
  return { root, interim: true, dispose() { if (disposed) return; disposed = true; root.removeFromParent(); for (const resource of owned) resource.dispose(); } };
}
