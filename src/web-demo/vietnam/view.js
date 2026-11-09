import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { eventPose, STREET_BUDGET } from './events.js';

// One vertex-coloured draw per rigid assembly. All resources belong to this view.
export function createStreetView({ scene, anchors, heightAt = () => 0, quality = 'low', reducedMotion = false, includeStreetFurniture = false, previewActors = false }) {
  const root = new THREE.Group(); root.name = 'Vietnam street life'; scene.add(root);
  const resources = new Set(), material = new THREE.MeshLambertMaterial({ vertexColors: true }); resources.add(material);
  const matrix = new THREE.Matrix4(), quat = new THREE.Quaternion();
  function assembly(parts) {
    const geos = parts.map(([shape, size, pos, color, rot = [0, 0, 0]]) => {
      const g = shape === 'sphere' ? new THREE.SphereGeometry(1, 8, 5) : shape === 'cylinder' ? new THREE.CylinderGeometry(1, 1, 1, 8) : new THREE.BoxGeometry(1, 1, 1);
      matrix.compose(new THREE.Vector3(...pos), quat.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)); g.applyMatrix4(matrix);
      const rgb = new THREE.Color(color), colors = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) { colors[i] = rgb.r; colors[i + 1] = rgb.g; colors[i + 2] = rgb.b; }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); return g;
    });
    const merged = mergeGeometries(geos); geos.forEach(g => g.dispose()); resources.add(merged);
    return new THREE.Mesh(merged, material);
  }
  const box = (size, pos, color, rot) => ['box', size, pos, color, rot];
  function stool(x = 0, z = 0) {
    return [box([.4, .08, .4], [x, .42, z], 0x3c6a9c), ...[-1, 1].flatMap(a => [-1, 1].map(b => box([.055, .4, .055], [x + a * .14, .2, z + b * .14], 0x315a8b)))];
  }
  function person(shirt, prop = false) {
    const p = new THREE.Group();
    const body = assembly([
      box([.43, .63, .25], [0, 1.12, 0], shirt),
      ['sphere', [.17, .21, .17], [0, 1.65, 0], 0xb7967d],
      box([.38, .08, .31], [0, 1.85, -.01], 0x383b42),
      box([.12, .53, .14], [-.29, 1.13, .02], shirt, [0, 0, -.2]),
      box([.12, .53, .14], [.29, 1.13, .02], shirt, [0, 0, .2]),
    ]); p.add(body);
    const legs = [-1, 1].map(side => {
      const leg = assembly([box([.15, .72, .18], [0, -.36, 0], 0x303744), box([.18, .1, .28], [0, -.72, .06], 0x20252b)]);
      leg.position.set(side * .12, .8, 0); p.add(leg); return leg;
    });
    let stick;
    if (prop) {
      stick = assembly([box([.045, 2.15, .045], [0, 1.2, 0], 0x746956), box([.16, .3, .12], [0, 2.38, 0], 0xc9c7c0)]);
      // Clearly blunt cloth-wrapped stage prop. No weapon interaction/collider.
      stick.position.set(.36, 0, 0); p.add(stick);
    }
    return { root: p, body, legs, stick };
  }
  const bao = new THREE.Group(), seller = person(0x627c85); bao.add(seller.root); seller.root.position.z = -.9;
  const cart = assembly([
    box([1.05, .64, 1.1], [0, .72, .1], 0xaab4b5), box([1.12, .06, 1.18], [0, 1.07, .1], 0xd6d9cc),
    ['cylinder', [.38, .46, .38], [0, 1.32, .1], 0xbfc9ca], ['cylinder', [.42, .06, .42], [0, 1.57, .1], 0xe1e2d7],
    ...[-.57, .57].map(x => ['cylinder', [.25, .08, .25], [x, .28, .1], 0x252e35, [0, 0, Math.PI / 2]]),
    ...[-.4, .4].map(x => box([.04, .04, .85], [x, .96, -.75], 0x7b888e)),
    box([.75, .28, .03], [0, .82, .67], 0xd5d7c5),
  ]); bao.add(cart); root.add(bao);
  const rowdy = new THREE.Group(); root.add(rowdy);
  const lads = [0x58738a, 0x6f657e, 0x56786a].map((c, i) => {
    const p = person(c, i === 0); p.root.position.set((i - 1) * .85, 0, i % 2 * .6);
    p.carried = assembly(stool()); p.carried.position.set(0, .66, .4); p.carried.visible = false; p.root.add(p.carried);
    rowdy.add(p.root); return p;
  });
  const rest = new THREE.Group(); root.add(rest);
  const sitters = previewActors ? [person(0x647b8c), person(0x777369)] : [];
  sitters.forEach((p, i) => { p.root.position.set(i ? .65 : -.65, -.42, .5); p.legs.forEach(l => l.rotation.x = -1.05); if (previewActors) rest.add(p.root); });
  const props = new THREE.Group(); root.add(props);
  const stoolMesh = assembly([...stool(-.65, .5), ...stool(.65, .5), ...stool(0, -1.2)]); props.add(stoolMesh);
  // Parked step-through scooter, no engine/brand and no blocking collision.
  const scooter = assembly([
    box([.38, .22, 1.25], [0, .54, 0], 0x52787b), box([.45, .13, .7], [0, .89, -.22], 0x303743),
    box([.45, .7, .16], [0, .76, .52], 0x6d8986), box([.7, .05, .07], [0, 1.17, .48], 0xa9b3b0),
    ...[-.59, .59].map(z => ['cylinder', [.25, .12, .25], [0, .25, z], 0x26313a, [0, 0, Math.PI / 2]]),
  ]); scooter.position.set(-2.2, 0, -1.7); scooter.rotation.y = .3; props.add(scooter);
  const stack = assembly([0, 1, 2].flatMap(i => stool(0, 0).map(p => [p[0], p[1], [p[2][0], p[2][1] + i * .13, p[2][2]], p[3]])));
  rowdy.add(stack); stack.position.set(1.65, 0, -.7);
  function ground(group, x, z) { group.position.set(x, heightAt(x, z), z); }
  ground(props, ...anchors.rest); ground(rowdy, ...anchors.rowdy); ground(rest, ...anchors.rest);
  const cord = assembly([box([4, .025, .025], [0, 2.1, -1.5], 0xb0b8ac)]); rowdy.add(cord);
  function update(event, now, listener) {
    bao.visible = rowdy.visible = rest.visible = false;
    const maxDist = quality === 'low' ? STREET_BUDGET.renderDistanceLow : STREET_BUDGET.renderDistanceHigh;
    props.visible = includeStreetFurniture && (!listener || Math.hypot(listener.x - anchors.rest[0], listener.z - anchors.rest[1]) < maxDist);
    if (!event) return;
    const pose = eventPose(event, now);
    if (!pose || pose.progress >= 1 || (listener && Math.hypot(listener.x - pose.x, listener.z - pose.z) > maxDist)) return;
    const group = { bao, rowdy, rest }[event.kind]; group.visible = true; ground(group, pose.x, pose.z);
    if (event.kind === 'bao') {
      group.rotation.y = pose.yaw;
      seller.legs.forEach((l, i) => l.rotation.x = reducedMotion ? 0 : Math.sin(pose.age * 5 + i * Math.PI) * .22);
      cart.rotation.z = reducedMotion ? 0 : Math.sin(pose.age * 8) * .008;
    } else if (event.kind === 'rowdy') {
      let placed = 0;
      lads.forEach((p, i) => {
        const embarrassed = pose.age >= 5;
        const helping = Math.max(0, Math.min(1, (pose.age - 8 - i * 1.2) / 1.2));
        p.root.rotation.y = embarrassed ? -.5 + i * .45 : .25 - i * .3;
        p.body.rotation.x = embarrassed ? Math.min(.3, (pose.age - 5) * .3) : -.08;
        p.legs.forEach(l => l.rotation.x = 0);
        p.root.position.x = (i - 1) * .85 + helping * .4;
        p.root.position.z = i % 2 * .6 + helping * -.3;
        p.carried.visible = helping > .05 && helping < .92;
        p.carried.rotation.z = reducedMotion ? 0 : Math.sin(helping * Math.PI) * .15;
        if (helping >= .92) placed++;
        if (p.stick) { p.stick.rotation.z = pose.age >= 8 ? -1.25 : embarrassed ? -.08 : .28; p.stick.rotation.x = embarrassed ? -.48 : 0; }
      });
      stack.scale.y = .36 + placed * .22;
    } else {
      sitters.forEach((p, i) => p.root.rotation.z = reducedMotion ? 0 : Math.sin(pose.age * 13 + i) * .012);
    }
  }
  update(null, 0);
  return {
    root, update,
    dispose() { root.removeFromParent(); resources.forEach(r => r.dispose()); resources.clear(); root.clear(); },
  };
}
