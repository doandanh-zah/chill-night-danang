import { CITY, bounds } from './geography.js';

// Curated volumes, separate from the adapted ODbL database. The roof outline
// comes from OSM; elevations and museum room volumes are visual approximations.
export const APEC = CITY.buildings.find((b) => b.id === 'way/1247733893');
export const APEC_BOUNDS = bounds(APEC.points);
export const APEC_CENTER = [(APEC_BOUNDS.x0 + APEC_BOUNDS.x1) / 2, (APEC_BOUNDS.z0 + APEC_BOUNDS.z1) / 2];
export const APEC_SUPPORTS = [
  [-13, -9],
  [13, -9],
  [-13, 9],
  [13, 9],
].map(([x, z]) => [APEC_CENTER[0] + x, APEC_CENTER[1] + z]);
export function rectangle(x, z, width, depth, angle = 0) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const points = [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ];
  const world = points.map(([dx, dz]) => [x + dx * c + dz * s, z - dx * s + dz * c]);
  return [...world, world[0]];
}
export const MUSEUM = { x: 366, z: 675, angle: 0.48 };
export const MUSEUM_ROOMS = [
  [0, 0, 56, 13],
  [-22, 18, 12, 36],
  [22, 18, 12, 36],
];
export const museumWorld = (x, z) => ({
  x: MUSEUM.x + x * Math.cos(MUSEUM.angle) + z * Math.sin(MUSEUM.angle),
  z: MUSEUM.z - x * Math.sin(MUSEUM.angle) + z * Math.cos(MUSEUM.angle),
});
export const MUSEUM_FOOTPRINTS = [...MUSEUM_ROOMS, [0, 8, 5.4, 2.2]].map(([x, z, width, depth]) => {
  const p = museumWorld(x, z);
  return rectangle(p.x, p.z, width, depth, MUSEUM.angle);
});
