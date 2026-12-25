import { journey } from "./journey";
import { pose } from "./camera";
import {
  Group,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Texture,
} from "three";
import { Batch } from "./geometry";
import { cityBlocks } from "./architecture";
import { backdrop, vessel, wheel } from "./harbor";
import { freighter } from "./freighter";
import { shippingLane, type DispatchShot } from "./dispatch";
import { traffic } from "./traffic";
import {
  blur,
  bright,
  composite,
  createMaterials,
  screenVertex,
  uniforms,
  waterMaterial,
} from "./materials";
import { ease, positions } from "./atlas";

export type View = {
  cx: number;
  cy: number;
  width: number;
  tilt: number;
  yaw: number;
};
export type Pin = { x: number; y: number; depth: number };
export type Quality = "low" | "standard" | "high";
const target = (depthBuffer: boolean) =>
  new WebGLRenderTarget(1, 1, {
    depthBuffer,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
function screenPass(
  fragmentShader: string,
  sources: Record<string, Texture | Vector2>,
) {
  return new ShaderMaterial({
    vertexShader: screenVertex,
    fragmentShader,
    uniforms: Object.fromEntries(
      Object.entries(sources).map(([name, value]) => [name, { value }]),
    ),
    depthTest: false,
    depthWrite: false,
  });
}
export const defaultView: View = {
  cx: 0.5,
  cy: 0.54,
  width: 110,
  tilt: 0.57,
  yaw: 0.66,
};
export function createScene(
  canvas: HTMLCanvasElement,
  quality: Quality = "standard",
) {
  const renderer = new WebGLRenderer({
    canvas,
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  renderer.setClearColor(0x030a17);
  renderer.autoClear = true;
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.5, 680);
  const world = new Group();
  const u = uniforms();
  const materials = createMaterials(u);
  const ocean = waterMaterial(u);
  const water = new Mesh(new PlaneGeometry(1800, 1800), ocean);
  water.rotation.x = -Math.PI / 2;
  // The island and its surroundings currently have about 19,000 faces.
  // Small moving objects keep the default allocation.
  const built = new Batch(20_000);
  cityBlocks(built);
  backdrop(built);
  const fair = wheel(materials);
  const fleet = [
    vessel(materials, true),
    vessel(materials, false),
    vessel(materials, true),
  ];
  const cars = traffic(materials.lights);
  let cargo: ReturnType<typeof freighter> | null = null;
  const order = journey(u.screen.value);
  world.add(built.mount(materials), fair.base, ...fleet, cars.mesh);
  scene.add(world, water, order.mesh);

  const mirror = target(true),
    main = target(true),
    pop = target(false),
    soft = target(false),
    glow = target(false);
  const effects = [mirror, main, pop, soft, glow];
  u.mirrorMap.value = mirror.texture;
  const pixel = new Vector2(),
    across = new Vector2(),
    down = new Vector2();
  const extract = screenPass(bright, { pixel, sceneMap: main.texture });
  const horizontal = screenPass(blur, { source: pop.texture, delta: across });
  const vertical = screenPass(blur, { source: soft.texture, delta: down });
  const finish = screenPass(composite, {
    sceneMap: main.texture,
    glowMap: glow.texture,
    diffused: pop.texture,
  });
  const post = new Scene(),
    postCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new Mesh(new PlaneGeometry(2, 2), extract);
  quad.frustumCulled = false;
  post.add(quad);
  const pins: Pin[] = positions.map(() => ({ x: 0, y: 0, depth: 0 }));
  const anchors = positions.map((p) => new Vector3(...p));
  const point = new Vector3();
  let width = 1,
    height = 1,
    ratio = 1,
    frame = 0,
    elapsed = 0,
    flare = 0;
  const power = u.power.value;
  let levels = [1, 1, 1, 1, 1];
  let level: Quality = quality;

  function resize(w: number, h: number, newQuality = level) {
    level = newQuality;
    width = Math.max(1, Math.round(w));
    height = Math.max(1, Math.round(h));
    const cap =
      level === "high" ? 4_500_000 : level === "standard" ? 2_300_000 : 940_000;
    ratio = Math.min(
      window.devicePixelRatio || 1,
      level === "high" ? 2 : level === "standard" ? 1.55 : 1,
      Math.sqrt(cap / width / height),
    );
    const a = Math.max(1, Math.round(width * ratio)),
      b = Math.max(1, Math.round(height * ratio));
    renderer.setSize(a, b, false);
    main.samples = level === "low" ? 0 : 4;
    main.setSize(a, b);
    u.screen.value.set(a, b);
    const divisor = level === "low" ? 4 : 2;
    mirror.setSize(
      Math.max(1, Math.floor(a / divisor)),
      Math.max(1, Math.floor(b / divisor)),
    );
    for (const t of [pop, soft, glow])
      t.setSize(Math.max(1, Math.ceil(a / 4)), Math.max(1, Math.ceil(b / 4)));
    pixel.set(1 / a, 1 / b);
    across.set(1 / pop.width, 0);
    down.set(0, 1 / pop.height);
    frame = 0;
  }
  function setPower(next: number[], snap = false) {
    if (next.every((n) => n === 1) && levels.some((n) => n < 1) && !snap)
      flare = 0.001;
    if (snap) {
      power.set(next);
      flare = 0;
    }
    levels = next;
  }
  function renderPass(
    material: ShaderMaterial,
    output: WebGLRenderTarget | null,
  ) {
    quad.material = material;
    renderer.setRenderTarget(output);
    renderer.render(post, postCamera);
  }
  function render(view: View, dt: number, shot?: DispatchShot) {
    elapsed += dt;
    u.time.value = elapsed;
    const distance = pose(camera, shot?.view ?? view, width, height, shot?.aim);
    u.depth.value = distance;
    u.scale.value = (main.width * distance) / (shot?.view.width ?? view.width);
    const old = power.slice();
    for (let i = 0; i < 5; i++) power[i] = ease(old[i], levels[i], 4.6, dt);
    if (flare > 0) {
      flare += dt * 0.5;
      if (flare > 1) flare = 0;
    }
    u.flare.value = flare;
    fair.spinning.rotation.z -= dt * 0.115 * power[4];
    cars.tick(dt, power);
    order.tick(dt, ratio);
    const sailing = shot?.ship ?? null;
    if (sailing !== null && !cargo) {
      cargo = freighter(materials);
      world.add(cargo.base);
    }
    cargo?.sail(sailing, elapsed);
    fleet.forEach((ship, i) => {
      const a = elapsed * (0.023 + i * 0.0025) + i * 2.08 + 0.82;
      // Keep passing traffic outside the feeder's departure lane.
      const radius = (sailing === null ? 52 : shippingLane) + 4 * i;
      ship.position.set(
        Math.cos(a) * radius,
        0.052 + 0.046 * Math.sin(elapsed * 1.8 + i),
        Math.sin(a) * radius,
      );
      ship.rotation.y = -a - Math.PI / 2;
      ship.rotation.x = Math.sin(elapsed * 1.19 + i) * 0.037;
    });
    // Reflect the actual skyline in the harbor before drawing the water surface.
    if (level !== "low" || frame % 3 === 0 || dt === 0) {
      world.scale.y = -1;
      water.visible = false;
      const showRoute = order.mesh.visible;
      order.mesh.visible = false;
      u.scale.value *= mirror.width / main.width;
      renderer.setRenderTarget(mirror);
      renderer.render(scene, camera);
      u.scale.value = (main.width * distance) / view.width;
      world.scale.y = 1;
      water.visible = true;
      order.mesh.visible = showRoute;
    }
    renderer.setRenderTarget(main);
    renderer.render(scene, camera);
    renderPass(extract, pop);
    renderPass(horizontal, soft);
    renderPass(vertical, glow);
    renderPass(finish, null);
    frame++;
    anchors.forEach((p, i) => {
      point.copy(p).project(camera);
      pins[i].x = ((point.x + 1) * width) / 2;
      pins[i].y = ((1 - point.y) * height) / 2;
      pins[i].depth = point.z;
    });
    return pins;
  }
  function dispose() {
    scene.traverse((item) => {
      if ("geometry" in item) (item.geometry as PlaneGeometry).dispose();
    });
    for (const mat of [
      materials.buildings,
      materials.lights,
      order.material,
      ocean,
      extract,
      horizontal,
      vertical,
      finish,
    ])
      mat.dispose();
    effects.forEach((t) => t.dispose());
    quad.geometry.dispose();
    renderer.dispose();
  }
  return { resize, render, setPower, follow: order.follow, dispose };
}
export type Harbor = ReturnType<typeof createScene>;
