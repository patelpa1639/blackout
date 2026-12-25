import {
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  type ShaderMaterial,
} from "three";
import { occupied } from "./architecture";
import { west, north, roadY } from "./harbor";
import { region, rng } from "./atlas";

// Requests follow real road segments. Cars in a dark district coast to a stop.
export function traffic(material: ShaderMaterial) {
  const positions: number[] = [],
    tints: number[] = [],
    specs: number[] = [];
  const r = rng(252);
  type Car = {
    index: number;
    where: number;
    speed: number;
    line: number;
    lane: number;
    min: number;
    max: number;
    axis: number;
    zone: number;
  };
  const cars: Car[] = [];
  function spawn(axis: number, line: number, min: number, max: number) {
    const count = Math.floor((max - min) / 5.9);
    for (let i = 0; i < count; i++) {
      const lane = i % 2 === 0 ? -1 : 1;
      const car = {
        index: positions.length / 3,
        where: min + ((max - min) * (i + 0.61 * r())) / count,
        speed: (1.17 + 1.87 * r()) * lane,
        line,
        lane,
        min,
        max,
        axis,
        zone: -1,
      };
      for (let j = 0; j < 4; j++) {
        positions.push(0, 0, 0);
        specs.push(j === 0 ? 1.29 : j === 3 ? 0.91 : 0.68, -1, 0);
        const strength = j === 0 ? 0.99 : j === 3 ? 0.84 : 0.42;
        tints.push(
          strength,
          strength * (j === 3 ? 0.21 : 0.86),
          strength * (j === 3 ? 0.08 : 0.71),
        );
      }
      cars.push(car);
    }
  }
  for (let axis = 0; axis < 2; axis++)
    for (let line = -3; line <= 2; line++) {
      const row = [];
      for (let i = -3; i <= 3; i++) {
        if (
          axis === 0
            ? occupied(i, line) && occupied(i, line + 1)
            : occupied(line, i) && occupied(line + 1, i)
        )
          row.push(i);
      }
      spawn(axis, line * 10 + 5, row[0] * 10 - 4, row.at(-1)! * 10 + 4);
    }
  spawn(2, 0, 0, 99);
  spawn(3, 0, 0, 99);
  const geo = new BufferGeometry();
  const pos = new Float32BufferAttribute(positions, 3);
  const spec = new Float32BufferAttribute(specs, 3);
  geo.setAttribute("position", pos);
  geo.setAttribute("ink", new Float32BufferAttribute(tints, 3));
  geo.setAttribute("code", spec);
  const mesh = new Points(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  function tick(dt: number, power: Float32Array) {
    for (const car of cars) {
      const { speed, min, max, lane, axis, line, index } = car;
      car.where += dt * speed * (car.zone < 0 ? 1 : power[car.zone]);
      if (car.where > max) car.where = min;
      if (car.where < min) car.where = max;
      const crossing = axis === 0 || axis === 1;
      const along = line + 0.43 * lane;
      car.zone = !crossing
        ? -1
        : axis === 0
          ? region(car.where, along)
          : region(along, car.where);
      for (let j = 0; j < 4; j++) {
        const p = car.where - j * 0.18 * lane;
        if (!crossing)
          pos.setXYZ(
            index + j,
            ...(axis === 2 ? west : north)(p, roadY(p) + 0.28, along),
          );
        else if (axis === 0) pos.setXYZ(index + j, p, 1.21, along);
        else pos.setXYZ(index + j, along, 1.21, p);
        spec.setY(index + j, car.zone);
      }
    }
    pos.needsUpdate = true;
    spec.needsUpdate = true;
  }
  return { mesh, tick };
}
