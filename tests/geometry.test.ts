import assert from "node:assert/strict";
import test from "node:test";
import { Mesh, Points, ShaderMaterial } from "three";
import { Batch, tower, type Materials } from "../web/city/geometry";
import { cityBlocks } from "../web/city/architecture";
import { backdrop } from "../web/city/harbor";

function materials(): Materials {
  return { buildings: new ShaderMaterial(), lights: new ShaderMaterial() };
}
function surface(city: Batch) {
  const mesh = city.mount(materials()).children[0];
  assert(mesh instanceof Mesh);
  return mesh.geometry;
}
test("batched faces keep their winding, glass color, district and facade coordinates through growth", () => {
  const city = new Batch(1);
  city.zone = 4;
  city.seed = 0.25;
  city.quad(
    [1, 2, 3],
    [4, 2, 3],
    [4, 7, 3],
    [1, 7, 3],
    0xff00ff,
    tower,
    0.5,
    3,
    5,
  );
  city.zone = 0;
  city.box(30, 1, 10, 4, 5, 8, 0x00ff00);
  const mesh = surface(city),
    index = mesh.getIndex()!;
  const { position, ink, code, uv } = mesh.attributes;
  assert.equal(position.count, 4 * 6);
  assert.equal(ink.count, position.count);
  assert.equal(uv.count, position.count);
  assert.equal(code.count, position.count);
  assert.equal(index.count, 6 * 6);
  assert.deepEqual(Array.from(index.array.slice(0, 6)), [0, 1, 2, 0, 2, 3]);
  assert(index.array instanceof Uint16Array);
  for (const [i, x, y, u, v] of [
    [0, 1, 2, 0, 0],
    [1, 4, 2, 3, 0],
    [2, 4, 7, 3, 5],
    [3, 1, 7, 0, 5],
  ]) {
    assert.deepEqual(
      [position.getX(i), position.getY(i), position.getZ(i)],
      [x, y, 3],
    );
    assert.deepEqual([ink.getX(i), ink.getY(i), ink.getZ(i)], [0.5, 0, 0.5]);
    assert.deepEqual(
      [code.getX(i), code.getY(i), code.getZ(i)],
      [tower, 4, 0.25],
    );
    assert.deepEqual([uv.getX(i), uv.getY(i)], [u, v]);
  }
  assert.equal(code.getY(4), 0);
});
test("the full city crosses the 16-bit boundary without wrapping any triangles", () => {
  const city = new Batch();
  cityBlocks(city);
  backdrop(city);
  const [island, lights] = city.mount(materials()).children;
  assert(island instanceof Mesh);
  assert(lights instanceof Points);
  const { position } = island.geometry.attributes;
  const index = island.geometry.getIndex()!;
  assert(position.count > 65535);
  assert(index.array instanceof Uint32Array);
  assert.equal(index.count, position.count * 1.5);
  for (let i = 0; i < index.count; i += 6) {
    const base = (i / 6) * 4;
    assert.equal(index.getX(i), base);
    assert.equal(index.getX(i + 5), base + 3);
  }
  assert.equal(
    lights.geometry.attributes.position.count,
    lights.geometry.attributes.ink.count,
  );
});
