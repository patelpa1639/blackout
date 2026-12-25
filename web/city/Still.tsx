import type { Signals } from "./signals";
import type { Ref } from "react";
import { districtIds } from "../../game/catalog";
import type { Route } from "./route";
import { arrival, roofs } from "./poster.json";
import { asset, portable } from "../assets";
const base = import.meta.env.BASE_URL + "island";
const sources = (suffix: string) =>
  base +
  suffix +
  "-phone.webp 640w, " +
  base +
  suffix +
  "-small.webp 960w, " +
  base +
  suffix +
  ".webp 1800w";
const sizes = "(max-width: 500px) 78vw, (max-width: 820px) 100vw, 70vw";

export function Still({
  container,
  signals,
  report,
}: {
  container: Ref<HTMLDivElement>;
  signals?: Signals;
  report?: Route;
}) {
  const shadows = signals
    ? districtIds.flatMap((id, i) => {
        const severity = signals[id];
        if (severity === "ok") return [];
        const [x, y] = roofs[i];
        // The roof of the Exchange is higher than its neighbors.
        const center = y + (id === "payments" ? 0.205 : 0.082);
        const alpha =
          severity === "down" ? 1 : severity === "unknown" ? 0.78 : 0.53;
        return [
          "radial-gradient(ellipse 22% 33% at " +
            x * 100 +
            "% " +
            center * 100 +
            "%, rgb(0 0 0 / " +
            alpha +
            ") 52%, transparent 100%)",
        ];
      })
    : [];
  const points = report
    ? [
        arrival,
        ...report.hops.map((hop) => roofs[districtIds.indexOf(hop.district)]),
      ]
    : [];
  return (
    <div className="still" ref={container} aria-hidden="true">
      <img
        fetchPriority="high"
        width="1800"
        height="1125"
        src={asset("island.webp")}
        srcSet={portable ? undefined : sources("")}
        sizes={sizes}
        alt=""
      />
      {shadows.length > 0 && (
        <img
          className="outage"
          alt=""
          src={asset("island-dark.webp")}
          srcSet={portable ? undefined : sources("-dark")}
          sizes={sizes}
          style={{ maskImage: shadows.join(",") }}
        />
      )}
      {report && (
        <svg viewBox="0 0 1000 625" fill="none">
          {points.slice(1).map(([x, y], i) => {
            const [a, b] = points[i];
            const failed = i === points.length - 2 && !report.passed;
            const controlX = (a + x) * 500;
            const cargo = report.cargo !== undefined;
            const controlY =
              Math.min(b, y) * 625 -
              (cargo ? (i === 0 ? 16 : 34) : i === 0 ? 118 : 62);
            return (
              <path
                key={i}
                d={
                  "M " +
                  a * 1000 +
                  " " +
                  b * 625 +
                  " Q " +
                  controlX +
                  " " +
                  controlY +
                  " " +
                  x * 1000 +
                  " " +
                  y * 625
                }
                vectorEffect="non-scaling-stroke"
                strokeLinecap="round"
                strokeWidth="1.6"
                strokeDasharray={cargo && !failed ? undefined : "7 3"}
                className={failed ? (cargo ? "warning" : "down") : "ok"}
                stroke="currentColor"
              />
            );
          })}
        </svg>
      )}
    </div>
  );
}
