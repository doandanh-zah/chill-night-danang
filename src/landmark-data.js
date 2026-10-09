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

// Han River towers, both from OSM ids (positions/footprints are never moved).
// Administrative Centre, 24 Trần Phú: podium outline + tower building:part,
// 166.8 m, 34 storeys + 2 basements (OSM height tag; city/press figures cited
// in docs/LANDMARKS_HAN.md). Crown proportions are a visual estimate.
const part = (id) => (CITY.buildingParts || []).find((p) => p.id === id);
export const ADMIN_CENTRE = {
  podium: 'way/295178275',
  tower: 'way/1101626174',
  height: 166.8,
  storeys: 34,
  // Podium height is not tagged/sourced: 4 storeys is an estimate.
  podiumHeight: 17,
  get podiumPoints() {
    return CITY.buildings.find((b) => b.id === this.podium)?.points;
  },
  get towerPoints() {
    return part(this.tower)?.points;
  },
};
// Courtyard by Marriott Danang Han River, 58 Bạch Đằng: 45 storeys (OSM
// building:levels, Thanh Niên 2025), OSM height 150 m. Full-body LED facade;
// the national flag display is documented from the Dragon Bridge side in 2024.
export const FLAG_TOWER = {
  id: 'way/754677605',
  height: 150,
  storeys: 45,
  get points() {
    return CITY.buildings.find((b) => b.id === this.id)?.points;
  },
};

// Novotel Danang Premier Han River, 36 Bạch Đằng (OSM north strip, 2026-10-09):
// podium outline + tower building:part. Body 155 m (Skyscraper Center); the OSM
// part height 166 m is taken as the rooftop frame/sign seen in photos.
export const NOVOTEL = {
  podium: 'way/295178280',
  tower: 'way/1101626317',
  height: 155,
  crownTop: 166,
  // Podium height is an estimate from the owner's daytime photo.
  podiumHeight: 16,
  get podiumPoints() {
    return CITY.buildings.find((b) => b.id === this.podium)?.points;
  },
  get towerPoints() {
    return part(this.tower)?.points;
  },
};
