import { blackouts, failures } from "./blackouts";

// Leave the single-repair introductions in the campaign. The 19 multi-fault
// cases recur only after the full rotation, in a different order from the editor.
const pool = blackouts.filter(
  (id) => Object.values(failures(id)).filter(Boolean).length >= 2,
);
export function dailyOutage(now: number) {
  const day = new Date(now).toISOString().slice(0, 10);
  const index = Math.floor(now / 86_400_000);
  return { day, incident: pool[(index * 7 + 5) % pool.length] };
}
