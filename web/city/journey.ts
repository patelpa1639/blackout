import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector2,
} from "three";
import type { Route } from "./route";
import { anchors, type Point } from "./atlas";

// A projected ribbon follows a real curve above the roofs. Its width stays
// constant on screen as the camera moves. The last attempted hop can fail
// even with HTTP 200, so use the verified report rather than the status code.
const vertex = `
  attribute vec3 ahead;
  attribute vec3 data;
  uniform vec2 screen;
  uniform float pixelRatio;
  varying vec3 route;
  void main(){
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    vec4 q = projectionMatrix * modelViewMatrix * vec4(ahead, 1.);
    vec2 dir=(q.xy/q.w-p.xy/p.w)*screen;
    vec2 normal=vec2(-dir.y,dir.x)/max(length(dir),.00001);
    p.xy+=normal*data.x*pixelRatio*14.*p.w/screen;
    gl_Position=p;
    route=data;
  }
`;
const fragment = `
  varying vec3 route;
  uniform float cursor;
  uniform float motion;
  uniform float cargo;
  uniform float lastLeg;
  void main(){
    float edge=abs(route.x);
    float along=route.y;
    float bad=route.z;
    float delta=cursor-along;
    float trail=exp(-max(0.,delta)*6.)*smoothstep(-.024,.012,delta)*motion;
    float point=(1.-smoothstep(.0,mix(.032,.026,cargo),abs(delta)))*motion;
    float light=1.-smoothstep(.035,.17+.12*trail,edge);
    float spill=exp(-edge*4.);
    float stipple=smoothstep(.016,.052,abs(fract(along*18.)-.50));
    vec3 color=mix(vec3(.16,.94,.86),vec3(1.,.30,.20),bad);
    // The parcel is amber in transit. At an unresolved stop the last few
    // meters turn red. Completed legs stay lit without a second moving dot.
    float liveLeg=smoothstep(lastLeg-.002,lastLeg+.002,along);
    vec3 signal=mix(vec3(.16,.94,.86),vec3(1.,.72,.23),liveLeg*bad);
    signal=mix(signal,vec3(1.,.27,.12),smoothstep(.68,1.,along-lastLeg)*bad);
    color=mix(color,signal,cargo);
    float lead=smoothstep(-.012,.065,delta)*motion;
    float opacity=light*(.33+.23*lead)*stipple+.17*spill
      + trail*(.46*light+.82*spill) + point*(1.-smoothstep(.02,.48,edge));
    float bead=(1.-smoothstep(.0,.62,edge))*point*cargo;
    opacity=mix(opacity,opacity*(.65+.55*liveLeg)+.16*light+.76*bead,cargo);
    gl_FragColor=vec4(mix(color,vec3(1.),.62*point+.15*trail),min(1.,opacity));
  }
`;

export function itinerary(report: Pick<Route, "hops" | "passed">) {
  let from: Point = [-50, 3.7, 5];
  return report.hops.map(({ district }, i) => {
    const to = anchors[district];
    const lift = Math.max(
      6.8,
      Math.hypot(to[0] - from[0], to[2] - from[2]) * 0.29,
    );
    const leg = {
      from,
      to,
      lift,
      failed: !report.passed && i === report.hops.length - 1,
    };
    from = to;
    return leg;
  });
}
type Leg = ReturnType<typeof itinerary>[number];
function curve({ from, to, lift }: Leg, t: number) {
  // Parabolic rise with exact endpoints on the two buildings.
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t + 4 * lift * t * (1 - t),
    from[2] + (to[2] - from[2]) * t,
  ];
}

function geometry(report: Route) {
  const steps = 48;
  const points: number[] = [],
    ahead: number[] = [],
    data: number[] = [],
    indices: number[] = [];
  itinerary(report).forEach((leg, i) => {
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      const start = points.length / 3;
      const p = curve(leg, t),
        q = curve(leg, t + 1 / steps);
      for (const side of [-1, 1]) {
        points.push(...p);
        ahead.push(...q);
        data.push(side, i + t, leg.failed ? 1 : 0);
      }
      if (n < steps)
        indices.push(
          start,
          start + 1,
          start + 2,
          start + 2,
          start + 1,
          start + 3,
        );
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points, 3));
  g.setAttribute("ahead", new Float32BufferAttribute(ahead, 3));
  g.setAttribute("data", new Float32BufferAttribute(data, 3));
  g.setIndex(indices);
  return g;
}
export function journey(screen: Vector2) {
  const uniforms = {
    screen: { value: screen },
    pixelRatio: { value: 1 },
    cursor: { value: 0 },
    motion: { value: 1 },
    cargo: { value: 0 },
    lastLeg: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  const mesh = new Mesh(new BufferGeometry(), material);
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = 12;
  let id = "",
    length = 0,
    time = 0;
  function follow(report?: Route) {
    const next = report?.id ?? "";
    if (next === id) return;
    id = next;
    mesh.visible = !!report;
    if (!report) return;
    length = report.hops.length;
    uniforms.cargo.value = report.cargo === undefined ? 0 : 1;
    uniforms.lastLeg.value = length - 1;
    time = 0;
    mesh.geometry.dispose();
    mesh.geometry = geometry(report);
  }
  function tick(dt: number, ratio: number) {
    if (!mesh.visible) return;
    time += dt;
    uniforms.pixelRatio.value = ratio;
    uniforms.motion.value = dt > 0 ? 1 : 0;
    uniforms.cursor.value = uniforms.cargo.value
      ? length - 1 + (time % 3.7) / 1.25
      : (time / 0.61) % (length + 2.05);
  }
  return { mesh, follow, tick, material };
}
