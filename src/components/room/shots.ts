// Cameras for the room. The renderer and the page share them, so live parts line up with the pictures.
// World units: x right, y towards the viewer, z up.
export type Vec3 = [number, number, number];
export interface Shot {
  w: number;
  h: number;
  eye: Vec3;
  at: Vec3;
  /** Degrees. */
  fov: number;
  roll?: number;
  /** Lens radius, for blur. */
  lens?: number;
  /** Tonearm angle: 0 is mid-record, -22 is parked. */
  turn?: number;
}

// "P" is the tall version for phones.
export const SHOTS = {
  home: { w: 1600, h: 1000, eye: [500, 1900, 760], at: [360, -40, 205], fov: 40, lens: 7, turn: -22 },
  homeP: { w: 900, h: 1800, eye: [270, 2050, 900], at: [290, -40, 90], fov: 60, lens: 7, turn: -22 },
  player: { w: 1600, h: 1000, eye: [760, 1330, 1080], at: [420, 330, 0], fov: 37, roll: -9, lens: 5 },
  playerP: { w: 900, h: 1800, eye: [640, 1500, 1330], at: [455, 420, 0], fov: 60, roll: -8, lens: 5 },
  desk: { w: 1600, h: 1000, eye: [-60, 1440, 860], at: [-40, 375, 20], fov: 43, lens: 6, turn: -22 },
  deskP: { w: 900, h: 1800, eye: [-250, 1560, 1120], at: [-290, 520, -60], fov: 48, lens: 6, turn: -22 },
  parcel: { w: 1600, h: 1000, eye: [-420, 860, 250], at: [-120, -170, 70], fov: 40, lens: 9, turn: -22 },
  parcelP: { w: 900, h: 1800, eye: [-440, 900, 280], at: [-215, -170, 60], fov: 58, lens: 9, turn: -22 },
} satisfies Record<string, Shot>;

type Mat3 = number[]; // row by row

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => a.map((v) => v / Math.hypot(...a)) as Vec3;

/** Camera projection, before the divide by depth. */
function projector(s: Shot) {
  const f = unit(sub(s.at, s.eye));
  const side = unit(cross(f, [0, 0, 1]));
  const up = cross(side, f);
  const a = ((s.roll ?? 0) * Math.PI) / 180;
  const r = side.map((v, i) => -v * Math.cos(a) + up[i] * Math.sin(a)) as Vec3; // y faces the viewer, so x is mirrored
  const u = up.map((v, i) => v * Math.cos(a) + side[i] * Math.sin(a)) as Vec3;
  const h = Math.tan((s.fov * Math.PI) / 360);
  const w = (h * s.w) / s.h;
  return (v: Vec3): Vec3 => {
    const z = dot(v, f);
    return [(s.w / 2) * (dot(v, r) / w + z), (s.h / 2) * (z - dot(v, u) / h), z];
  };
}

/** World point to picture pixel. */
export function project(s: Shot, p: Vec3): [number, number] {
  const [x, y, z] = projector(s)(sub(p, s.eye));
  return [x / z, y / z];
}

/** Flat plane at height z to picture pixels. */
export function plane(s: Shot, z: number): Mat3 {
  const P = projector(s);
  const a = P([1, 0, 0]);
  const b = P([0, 1, 0]);
  const c = P(sub([0, 0, z], s.eye));
  return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
}

export const times = (a: Mat3, b: Mat3): Mat3 =>
  Array.from({ length: 9 }, (_, i) =>
    [0, 1, 2].reduce((t, k) => t + a[Math.floor(i / 3) * 3 + k] * b[k * 3 + (i % 3)], 0),
  );

export function inverse([a, b, c, d, e, f, g, h, i]: Mat3): Mat3 {
  const D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  return [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ].map((v) => v / D);
}

/** Rotation about a point. */
export function turnAbout([x, y]: [number, number], deg: number): Mat3 {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return [c, -s, x - c * x + s * y, s, c, y - s * x - c * y, 0, 0, 1];
}

export const css = ([a, b, c, d, e, f, g, h, i]: Mat3) =>
  `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, i].map((v) => +(v / i).toFixed(9)).join(",")})`;
