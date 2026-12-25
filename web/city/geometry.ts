import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  Points,
  type ShaderMaterial,
  Vector3,
} from "three";
import { tau, type Point } from "./atlas";

const rgb = (hex: number, mult: number) =>
  [
    (((hex >> 16) & 255) * mult) / 255,
    (((hex >> 8) & 255) * mult) / 255,
    ((hex & 255) * mult) / 255,
  ] as const;
export const metal = 0,
  lamp = 1,
  tower = 2,
  boulevard = 3,
  glass = 4,
  roof = 5,
  accent = 6;
export type Materials = { buildings: ShaderMaterial; lights: ShaderMaterial };

// xyz, RGB, material / district / seed, local facade UV.
const stride = 11;
function triangles(faces: number) {
  // WebGL reserves the highest 16-bit value for primitive restart.
  return faces * 4 >= 65536
    ? new Uint32Array(faces * 6)
    : new Uint16Array(faces * 6);
}

// Static architecture is batched into one indexed mesh. Local facade coordinates
// let the fragment shader draw lit offices without a mesh per window.
export class Batch {
  private vertices: Float32Array;
  private indices: Uint16Array | Uint32Array;
  private faces = 0;
  private lightPos: number[] = [];
  private lamps: number[] = [];
  private specs: number[] = [];
  zone = -1;
  seed = 0;
  constructor(reserve = 64) {
    this.vertices = new Float32Array(reserve * 4 * stride);
    this.indices = triangles(reserve);
  }
  private grow() {
    const capacity = Math.max(1, this.faces * 2);
    const vertices = new Float32Array(capacity * 4 * stride);
    vertices.set(this.vertices);
    this.vertices = vertices;
    const indices = triangles(capacity);
    indices.set(this.indices);
    this.indices = indices;
  }
  quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    hex: number,
    kind = metal,
    shade = 1,
    w = 1,
    h = 1,
  ) {
    const start = this.faces * 4;
    const offset = this.faces * 6;
    if (offset === this.indices.length) this.grow();
    const buffer = this.vertices;
    const color = rgb(hex, shade);
    for (let i = 0; i < 4; i++) {
      const p = i === 0 ? a : i === 1 ? b : i === 2 ? c : d;
      const at = (start + i) * stride;
      buffer[at] = p[0];
      buffer[at + 1] = p[1];
      buffer[at + 2] = p[2];
      buffer[at + 3] = color[0];
      buffer[at + 4] = color[1];
      buffer[at + 5] = color[2];
      buffer[at + 6] = kind;
      buffer[at + 7] = this.zone;
      buffer[at + 8] = this.seed;
      buffer[at + 9] = i === 1 || i === 2 ? w : 0;
      buffer[at + 10] = i >= 2 ? h : 0;
    }
    const index = this.indices;
    index[offset] = start;
    index[offset + 1] = start + 1;
    index[offset + 2] = start + 2;
    index[offset + 3] = start;
    index[offset + 4] = start + 2;
    index[offset + 5] = start + 3;
    this.faces++;
  }
  box(
    x: number,
    bottom: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    hex: number,
    kind = metal,
    cap?: number,
    base = false,
  ) {
    const l = x - width / 2,
      r = x + width / 2,
      f = z + depth / 2,
      b = z - depth / 2,
      t = bottom + height;
    const luminous = kind === lamp || kind === accent;
    if (height > 0) {
      this.quad(
        [l, bottom, f],
        [r, bottom, f],
        [r, t, f],
        [l, t, f],
        hex,
        kind,
        luminous ? 1 : 0.78,
        width,
        height,
      );
      this.quad(
        [r, bottom, b],
        [l, bottom, b],
        [l, t, b],
        [r, t, b],
        hex,
        kind,
        luminous ? 1 : 0.6,
        width,
        height,
      );
      this.quad(
        [r, bottom, f],
        [r, bottom, b],
        [r, t, b],
        [r, t, f],
        hex,
        kind,
        luminous ? 1 : 1.07,
        depth,
        height,
      );
      this.quad(
        [l, bottom, b],
        [l, bottom, f],
        [l, t, f],
        [l, t, b],
        hex,
        kind,
        luminous ? 1 : 0.87,
        depth,
        height,
      );
    }
    this.quad(
      [l, t, b],
      [l, t, f],
      [r, t, f],
      [r, t, b],
      cap ?? hex,
      luminous ? kind : kind === tower || kind === glass ? roof : metal,
      luminous ? 1 : 1.18,
      depth,
      width,
    );
    if (base)
      this.quad(
        [l, bottom, f],
        [l, bottom, b],
        [r, bottom, b],
        [r, bottom, f],
        hex,
        metal,
        0.42,
      );
  }
  strip(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    color: number,
    kind = metal,
  ) {
    this.box(x, y, z, width, 0, depth, color, kind);
  }
  road(
    x: number,
    y: number,
    z: number,
    width: number,
    depth: number,
    alongX: boolean,
  ) {
    const l = x - width / 2,
      r = x + width / 2,
      f = z + depth / 2,
      b = z - depth / 2;
    if (alongX)
      this.quad(
        [l, y, f],
        [r, y, f],
        [r, y, b],
        [l, y, b],
        0x111c2e,
        boulevard,
        1,
        width,
        depth,
      );
    else
      this.quad(
        [l, y, b],
        [l, y, f],
        [r, y, f],
        [r, y, b],
        0x111c2e,
        boulevard,
        1,
        depth,
        width,
      );
  }
  cylinder(
    x: number,
    y: number,
    z: number,
    r: number,
    height: number,
    color: number,
    kind = metal,
    segments = 12,
    rTop = r,
  ) {
    const c: Point = [x, y + height, z];
    for (let i = 0; i < segments; i++) {
      const a = (i * tau) / segments,
        b = ((i + 1) * tau) / segments;
      const point = (v: number, R: number, h: number): Point => [
        x + R * Math.cos(v),
        y + h,
        z + R * Math.sin(v),
      ];
      const p = point(a, rTop, height),
        q = point(b, rTop, height);
      const lit = kind === lamp || kind === accent;
      this.quad(
        point(b, r, 0),
        point(a, r, 0),
        p,
        q,
        color,
        kind,
        lit ? 1 : 0.84 + 0.2 * Math.cos(a),
        (r * tau) / segments,
        height,
      );
      if (rTop > 0) this.quad(p, c, c, q, color, lit ? kind : metal, 1.1);
    }
  }
  beam(a: Point, b: Point, r: number, hex: number, kind = metal) {
    const axis = new Vector3()
      .fromArray(b)
      .sub(new Vector3().fromArray(a))
      .normalize();
    const u = axis
      .clone()
      .cross(
        Math.abs(axis.y) > 0.96 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0),
      )
      .normalize()
      .multiplyScalar(r);
    const v = axis.clone().cross(u);
    const corners = [
      u.clone().add(v),
      v.clone().sub(u),
      u.clone().add(v).negate(),
      u.clone().sub(v),
    ];
    const pt = (p: Point, offset: Vector3): Point => [
      p[0] + offset.x,
      p[1] + offset.y,
      p[2] + offset.z,
    ];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(
        pt(a, corners[i]),
        pt(a, corners[j]),
        pt(b, corners[j]),
        pt(b, corners[i]),
        hex,
        kind,
        kind === metal ? 0.74 + 0.1 * i : 1,
      );
    }
  }
  light(
    x: number,
    y: number,
    z: number,
    size: number,
    color: number,
    pulse = 0,
    brightness = 1,
  ) {
    this.lightPos.push(x, y, z);
    this.lamps.push(...rgb(color, brightness));
    this.specs.push(size, this.zone, pulse);
  }
  mount(material: Materials) {
    const group = new Group();
    if (this.faces) {
      const geo = new BufferGeometry();
      // Retain only typed views of the populated region. The GPU receives a
      // single interleaved vertex buffer with no temporary copies per field.
      const vertices = new InterleavedBuffer(
        this.vertices.subarray(0, this.faces * 4 * stride),
        stride,
      );
      geo.setAttribute(
        "position",
        new InterleavedBufferAttribute(vertices, 3, 0),
      );
      geo.setAttribute("ink", new InterleavedBufferAttribute(vertices, 3, 3));
      geo.setAttribute("code", new InterleavedBufferAttribute(vertices, 3, 6));
      geo.setAttribute("uv", new InterleavedBufferAttribute(vertices, 2, 9));
      geo.setIndex(
        new BufferAttribute(this.indices.subarray(0, this.faces * 6), 1),
      );
      const mesh = new Mesh(geo, material.buildings);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
    if (this.lightPos.length) {
      const geo = new BufferGeometry();
      geo.setAttribute(
        "position",
        new Float32BufferAttribute(this.lightPos, 3),
      );
      geo.setAttribute("ink", new Float32BufferAttribute(this.lamps, 3));
      geo.setAttribute("code", new Float32BufferAttribute(this.specs, 3));
      const lights = new Points(geo, material.lights);
      lights.frustumCulled = false;
      lights.renderOrder = 3;
      group.add(lights);
    }
    return group;
  }
}
