import { useEffect, useState } from "react";
import { design, healthy, toggle, type Failures } from "../game/blackouts";
import type { Report } from "../lab/check";
import type { District } from "../game/catalog";
import { cue } from "./audio";

export function useDesigner() {
  const [draft, set] = useState<Failures | null>(null);
  const [preview, display] = useState<Report>();
  const code = draft ? design(draft) : null;
  useEffect(() => {
    let canceled = false;
    display(undefined);
    if (code)
      void import("../lab/check")
        .then(({ check }) => check(code, []))
        .then((result) => {
          if (!canceled) display(result);
        })
        .catch(() => {
          if (!canceled) display(undefined);
        });
    return () => {
      canceled = true;
    };
  }, [code]);
  function change(node: District) {
    cue("focus");
    set((f) => toggle(f ?? healthy, node));
  }
  return {
    draft,
    preview,
    set,
    change,
    reset: () => set(null),
    show: () => set(healthy),
  };
}
