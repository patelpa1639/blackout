import { districtIds, type District } from "../../game/catalog";

export type Point = [number, number, number];
export const anchors: Record<District, Point> = {
  gateway: [-20, 14.1, 20],
  payments: [0, 29.74, 0],
  database: [20, 13.7, -20],
  workers: [30, 8.8, 10],
  cache: [10, 8.2, 30],
};
export const positions = districtIds.map((id) => anchors[id]);
export const tau = Math.PI * 2;
export function rng(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function region(x: number, z: number) {
  let closest = Infinity,
    selected = 0;
  positions.forEach(([a, , b], i) => {
    const delta = (x - a) ** 2 + (z - b) ** 2;
    if (delta < closest) {
      selected = i;
      closest = delta;
    }
  });
  return selected;
}
export const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const ease = (a: number, b: number, speed: number, dt: number) =>
  a + (b - a) * (1 - Math.exp(-speed * dt));
