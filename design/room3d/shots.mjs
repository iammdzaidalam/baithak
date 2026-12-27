// The cameras live with the page, so the live parts and the pictures always agree. The desk is rendered with a blank
// notebook page: the app writes on it.
// `turn` is the tonearm's angle in degrees: 0 is mid-record, -22 is parked.
import { SHOTS as ROOM } from "../../src/components/room/shots.ts";
export const SHOTS = { ...ROOM, desk: { ...ROOM.desk, blank: true }, deskP: { ...ROOM.deskP, blank: true } };
// The set: [file, shot, overrides]. mode 0 no tonearm, 1 only the tonearm, 2 only its shadow, 3 everything.
const ON = { lamp: 1, power: 0, ex: 1.2 }, OFF = { lamp: 0, power: 1, ex: 1.15 };
export const SET = ["", "P"].flatMap((p) => [
  [`desk${p}`, `desk${p}`, { ...ON, mode: 3 }],
  [`parcel${p}`, `parcel${p}`, { ...ON, lamp: 0.4, ex: 1.3, mode: 3 }],
  [`home${p}-on`, `home${p}`, { ...ON, mode: 3 }],
  [`home${p}-off`, `home${p}`, { ...OFF, mode: 3 }],
  [`player${p}-off`, `player${p}`, { ...OFF, mode: 0 }],
  [`player${p}-shadow`, `player${p}`, { ...OFF, mode: 2 }],
  [`player${p}-arm-off`, `player${p}`, { ...OFF, mode: 1 }],
  [`player${p}-on`, `player${p}`, { ...ON, power: 1, mode: 0 }],
  [`player${p}-arm-on`, `player${p}`, { ...ON, power: 1, mode: 1 }],
]);
