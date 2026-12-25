import type { Signals } from "./signals";
import { useLayoutEffect, useRef, useState } from "react";
import {
  Focus,
  RotateCcw,
  RotateCw,
  MoveHorizontal,
  Minus,
  Plus,
  TriangleAlert,
  CircleHelp,
} from "lucide-react";
import {
  districtIds,
  districts,
  callsigns,
  type District,
} from "../../game/catalog";
import type { Report } from "../../lab/check";
import type { Responder } from "../../game/engine";
import { clamp, ease } from "./atlas";
import { followStop, framing, placeLabels, type Box } from "./layout";
import type { Harbor, Pin, Quality, View } from "./renderer";
import { Still } from "./Still";
import { reportRoute, type Route } from "./route";
import { closeups, dispatchShot, type ReplayFocus } from "./dispatch";
import { asset } from "../assets";
import { roofs } from "./poster.json";
import { icons } from "../icons";
export type Display = "auto" | "high" | "low" | "flat";
type Props = {
  label?: string;
  home: boolean;
  signals: Signals;
  designing: boolean;
  report?: Report;
  selected: District | null;
  onSelect: (node: District) => void;
  motion: boolean;
  display: Display;
  roster: Responder[];
  seat: number;
  interactive: boolean;
  spotlight?: { district: District; label: string };
  delivery?: Route;
  replay?: ReplayFocus;
};
type Control = {
  rotate: (radians: number) => void;
  zoom: (direction: number) => void;
  center: () => void;
  refresh: () => void;
};
const statuses = {
  unknown: "Unchecked",
  ok: "Online",
  warning: "Degraded",
  down: "Offline",
};

export function City(props: Props) {
  const {
    home,
    signals,
    designing,
    report,
    selected,
    onSelect,
    display,
    motion,
    roster,
    seat,
    interactive,
  } = props;
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const bounds = useRef<HTMLDivElement>(null),
    flat = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const beacon = useRef<HTMLDivElement>(null);
  const lines = useRef<(SVGLineElement | null)[]>([]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const controls = useRef<Control | null>(null);
  const current = useRef(props);
  current.current = props;
  const route = home ? props.delivery : reportRoute(report);
  const path = useRef(route);
  path.current = route;
  const [ready, setReady] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [dragged, setDragged] = useState(false);
  const showMap = home || !!report || designing;
  const hasPeers = roster.some((member) => member.seat !== seat);
  const code = districtIds.map((id) => signals[id]).join(",");
  useLayoutEffect(() => {
    const mount = root.current!,
      frame = canvas.current!,
      area = bounds.current!;
    let renderer: Harbor | null = null,
      ended = false,
      raf = 0,
      dirty = true;
    let last = 0,
      width = 0,
      height = 0,
      orbit = 0,
      magnify = 1,
      phase = 0;
    let extents: Box = { x: 0, y: 0, w: 1, h: 1 };
    let view: View;
    let staticMode = display === "flat";
    let quality: Quality =
      display === "auto"
        ? navigator.hardwareConcurrency <= 4
          ? "low"
          : "standard"
        : display === "high"
          ? "high"
          : "low";
    let frames = 0,
      slow = 0;
    let powerCode = "",
      intro = true;
    let anchor: { id: number; x: number; y: number; from: number } | null =
      null;
    let selectedHome = current.current.home;
    let projected: Pin[] = [];
    setReady(false);
    setFallback(staticMode);

    function request() {
      dirty = true;
      if (!ended && !raf && !document.hidden) raf = requestAnimationFrame(draw);
    }
    function measure() {
      const viewport = mount.getBoundingClientRect(),
        r = area.getBoundingClientRect();
      const resize = width !== viewport.width || height !== viewport.height;
      width = Math.max(1, viewport.width);
      height = Math.max(1, viewport.height);
      extents = {
        x: r.left - viewport.left,
        y: r.top - viewport.top,
        w: Math.max(1, r.width),
        h: Math.max(1, r.height),
      };
      if (resize && renderer) renderer.resize(width, height, quality);
      request();
    }
    function pins(coords: Pin[]) {
      projected = coords;
      const focus = current.current.spotlight;
      if (focus && beacon.current) {
        const p = coords[districtIds.indexOf(focus.district)];
        if (p)
          beacon.current.style.transform =
            "translate3d(" +
            Math.round(p.x) +
            "px," +
            Math.round(p.y) +
            "px,0)";
      }
      const first = buttons.current[0];
      if (!first || current.current.home) return;
      const bw = first.offsetWidth,
        bh = first.offsetHeight;
      // Reserve this space for the whole crew session. A teammate inspecting
      // a service should never move the button someone is about to press.
      const band = current.current.roster.some(
        (member) => member.seat !== current.current.seat,
      )
        ? bh <= 31
          ? 17
          : 22
        : 0;
      const placed = placeLabels(coords, extents, bw, bh + band);
      placed.forEach(({ x, y: center }, i) => {
        const y = center + band / 2;
        const button = buttons.current[i],
          line = lines.current[i],
          dot = dots.current[i];
        if (!button || !line || !dot) return;
        button.style.transform =
          "translate3d(" +
          Math.round(x - bw / 2) +
          "px," +
          Math.round(y - bh / 2) +
          "px,0)";
        line.setAttribute("x1", String(x));
        line.setAttribute("y1", String(y));
        line.setAttribute("x2", String(coords[i].x));
        line.setAttribute("y2", String(coords[i].y));
        dot.setAttribute("cx", String(coords[i].x));
        dot.setAttribute("cy", String(coords[i].y));
      });
    }
    function still() {
      const img = flat.current;
      if (!img) return;
      const w = Math.min(extents.w * 1.05, extents.h * 1.61),
        h = w * 0.625;
      const x = extents.x + (extents.w - w) / 2,
        y = extents.y + (extents.h - h) / 2;
      img.style.width = w + "px";
      img.style.height = h + "px";
      img.style.transform = "translate(" + x + "px," + y + "px)";
      pins(
        roofs.map(([px, py]) => ({ x: x + w * px, y: y + h * py, depth: 0 })),
      );
    }
    function draw(now: number) {
      raf = 0;
      if (ended || document.hidden) return;
      const dt = last ? Math.min(0.065, (now - last) / 1000) : 1 / 60;
      const { home, motion, delivery, replay } = current.current;
      const changed = home !== selectedHome;
      if (changed) {
        selectedHome = home;
        orbit = 0;
        magnify = 1;
        phase = 0;
        measure();
      }
      if (!renderer || staticMode) {
        still();
        return;
      }
      if (!dirty && motion && now - last < (quality === "low" ? 31 : 14)) {
        raf = requestAnimationFrame(draw);
        return;
      }
      if (!dirty && motion && last) {
        frames++;
        if (now - last > 46) slow++;
        if (frames >= 80) {
          if (display === "auto" && slow > 35 && quality !== "low") {
            quality = "low";
            renderer.resize(width, height, quality);
          }
          frames = slow = 0;
        }
      }
      last = now;
      dirty = false;
      if (motion && home && !anchor) phase += dt * 0.165;
      const base = framing(
        width,
        height,
        extents,
        home,
        orbit + (motion && home ? Math.sin(phase) * 0.052 : 0),
        magnify,
      );
      const target =
        motion && delivery?.cargo !== undefined
          ? followStop(base, delivery.cargo, extents, width, height)
          : base;
      if (!view || !motion) view = target;
      else
        for (const key of Object.keys(target) as (keyof View)[]) {
          view[key] = ease(view[key], target[key], anchor ? 23 : 6.6, dt);
        }
      const levels = districtIds.map(
        (id) =>
          ({
            unknown: 0.19,
            down: 0,
            warning: 0.38,
            ok: 1,
          })[current.current.signals[id]],
      );
      const power = levels.join(",");
      if (power !== powerCode || !motion) {
        renderer.setPower(
          levels,
          !motion || intro || (!!replay && !replay.fixed),
        );
        powerCode = power;
      }
      renderer.follow(replay ? undefined : path.current);
      const shot = replay
        ? dispatchShot(replay, extents, width, height)
        : undefined;
      const drawn = renderer.render(view, motion ? dt : 0, shot);
      if (!home || current.current.spotlight) pins(drawn);
      if (intro) {
        setReady(true);
        intro = false;
      }
      if (motion && !ended && !raf) raf = requestAnimationFrame(draw);
    }
    function fail() {
      staticMode = true;
      setFallback(true);
      setReady(false);
      request();
    }
    async function initialize() {
      if (staticMode) return;
      try {
        const { createScene } = await import("./renderer");
        if (ended) return;
        renderer = createScene(frame, quality);
        renderer.resize(width, height, quality);
        request();
      } catch {
        if (!ended) fail();
      }
    }
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0) return;
      anchor = { id: e.pointerId, x: e.clientX, y: e.clientY, from: orbit };
      area.setPointerCapture(e.pointerId);
    }
    function move(e: PointerEvent) {
      if (!anchor || anchor.id !== e.pointerId || staticMode) return;
      const dx = e.clientX - anchor.x;
      if (Math.abs(dx) > 4) {
        orbit = anchor.from - (dx / Math.max(150, extents.w)) * 3.7;
        setDragged(true);
        request();
      }
    }
    function up(e: PointerEvent) {
      if (!anchor || anchor.id !== e.pointerId) return;
      const dx = e.clientX - anchor.x,
        dy = e.clientY - anchor.y;
      anchor = null;
      if (
        e.type !== "pointerup" ||
        Math.hypot(dx, dy) > 6 ||
        !current.current.interactive
      )
        return;
      const rect = mount.getBoundingClientRect();
      const x = e.clientX - rect.left,
        y = e.clientY - rect.top;
      let nearest = -1,
        dist = 1;
      projected.forEach((p, i) => {
        const d = Math.hypot(
          (x - p.x) / (extents.w * 0.041),
          (y - p.y - extents.w * 0.042) / (extents.w * 0.065),
        );
        if (d < dist) {
          dist = d;
          nearest = i;
        }
      });
      if (nearest >= 0) current.current.onSelect(districtIds[nearest]);
    }
    function resume() {
      last = 0;
      request();
    }
    function refresh() {
      measure();
      // The canvas redraw is asynchronous. Fit the hit areas to the new map
      // immediately so a portrait pin cannot cover a landscape control.
      if (
        renderer &&
        projected.length &&
        selectedHome === current.current.home
      ) {
        pins(projected);
      } else still();
    }
    const observer = new ResizeObserver(refresh);
    observer.observe(mount);
    observer.observe(area);
    window.addEventListener("resize", refresh);
    measure();
    controls.current = {
      rotate: (amount) => {
        orbit += amount;
        setDragged(true);
        request();
      },
      zoom: (direction) => {
        magnify = clamp(magnify + direction * 0.12, 0.82, 1.24);
        request();
      },
      center: () => {
        orbit = 0;
        magnify = 1;
        phase = 0;
        request();
      },
      refresh,
    };
    area.addEventListener("pointerdown", down);
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerup", up);
    area.addEventListener("pointercancel", up);
    frame.addEventListener("webglcontextlost", fail);
    document.addEventListener("visibilitychange", resume);
    void initialize();
    return () => {
      ended = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", refresh);
      area.removeEventListener("pointerdown", down);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerup", up);
      area.removeEventListener("pointercancel", up);
      document.removeEventListener("visibilitychange", resume);
      frame.removeEventListener("webglcontextlost", fail);
      controls.current = null;
      renderer?.dispose();
    };
  }, [display]);
  useLayoutEffect(() => {
    controls.current?.refresh();
  }, [
    code,
    home,
    motion,
    showMap,
    display,
    report?.issue?.id,
    hasPeers,
    props.spotlight?.district,
    props.delivery?.id,
    props.replay?.index,
    props.replay?.animated,
  ]);
  return (
    <div
      ref={root}
      role="region"
      aria-label={props.label ?? "Port Meridian city map"}
      className={"city" + (ready ? " ready" : "") + (fallback ? " flat" : "")}
      data-engine={ready ? "webgl" : fallback ? "flat" : "loading"}
    >
      <Still
        signals={
          fallback && (!home || props.spotlight || props.replay)
            ? signals
            : undefined
        }
        container={flat}
        report={fallback ? route : undefined}
      />
      <canvas ref={canvas} aria-hidden="true" />
      {fallback && props.replay && (
        <img
          key={props.replay.index}
          className="delivery-still"
          src={asset(closeups[props.replay.index])}
          alt=""
          width={1120}
          height={784}
          onLoad={(e) => {
            e.currentTarget.dataset.loaded = "true";
          }}
        />
      )}
      <div className="grade" />
      <div ref={bounds} className="bounds" aria-hidden="true" />
      {props.spotlight && (
        <div
          ref={beacon}
          aria-hidden="true"
          className={"map-beacon " + signals[props.spotlight.district]}
        >
          <span>{props.spotlight.label}</span>
          <i />
        </div>
      )}
      {!home && showMap && (
        <>
          <svg className="tethers" aria-hidden="true">
            {districtIds.map((node, i) => (
              <g key={node} className={signals[node]}>
                <line
                  ref={(el) => {
                    lines.current[i] = el;
                  }}
                />
                <circle
                  r="3.1"
                  ref={(el) => {
                    dots.current[i] = el;
                  }}
                />
              </g>
            ))}
          </svg>
          <div className="markers" role="group" aria-label="City services">
            {districtIds.map((node, i) => {
              const status = signals[node];
              const Icon = icons[node];
              const crew = roster.filter(
                (person) => person.seat !== seat && person.focus === node,
              );
              const names = crew.map((p) => callsigns[p.seat]).join(" + ");
              const caller = roster
                .filter((m) => m.signal?.node === node)
                .sort((a, b) => b.signal!.at - a.signal!.at)[0];
              const call = caller?.signal?.kind;
              return (
                <button
                  key={node}
                  ref={(el) => {
                    buttons.current[i] = el;
                  }}
                  disabled={!interactive}
                  aria-pressed={
                    designing ? status === "down" : selected === node
                  }
                  onClick={() => onSelect(node)}
                  className={"pin " + status}
                  data-node={node}
                >
                  <Icon size={14} />
                  <span>{districts[node].name}</span>
                  {status === "unknown" ? (
                    <CircleHelp />
                  ) : status === "ok" ? (
                    <i />
                  ) : (
                    <TriangleAlert size={13} strokeWidth={2.5} />
                  )}
                  {call ? (
                    <small className={"call-" + call}>
                      {callsigns[caller.seat]} ·{" "}
                      {call === "claim"
                        ? "On it"
                        : call === "check"
                          ? "Check"
                          : "Hold"}
                    </small>
                  ) : crew.length > 2 ? (
                    <>
                      <small>
                        {callsigns[crew[0].seat]} +{crew.length - 1}
                      </small>
                      <span className="sr-text">{names}</span>
                    </>
                  ) : (
                    names && <small>{names}</small>
                  )}
                  <span className="sr-text">{statuses[status]}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {!fallback && (
        <div className="orbit">
          {home && !dragged && (
            <span>
              <MoveHorizontal size={16} />
              Drag to rotate
            </span>
          )}
          {!home && (
            <>
              <button
                aria-label="Rotate left"
                title="Rotate left"
                onClick={() => controls.current?.rotate(-0.38)}
              >
                <RotateCcw />
              </button>
              <button
                aria-label="Zoom out"
                title="Zoom out"
                onClick={() => controls.current?.zoom(-1)}
              >
                <Minus />
              </button>
              <button
                aria-label="Reset city view"
                title="Reset city view"
                onClick={() => controls.current?.center()}
              >
                <Focus />
              </button>
              <button
                aria-label="Zoom in"
                title="Zoom in"
                onClick={() => controls.current?.zoom(1)}
              >
                <Plus />
              </button>
              <button
                aria-label="Rotate right"
                title="Rotate right"
                onClick={() => controls.current?.rotate(0.38)}
              >
                <RotateCw />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
