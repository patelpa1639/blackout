import { configuration, faults, warehouseCount } from "../lab/store";
import {
  briefs,
  callsigns,
  districts,
  limitMs,
  type District,
} from "./catalog";
import {
  finished,
  loss,
  misses,
  saved,
  testActions,
  type Shift,
  type Turn,
} from "./engine";
import { issuesThrough, reproduceCommand } from "./evidence";

const stock = warehouseCount.toLocaleString("en-US");
const lessons: Record<
  District,
  { cause: string; prevention: string; change: string }
> = {
  gateway: {
    cause:
      "The main entrance was closed for maintenance. Customers could not reach the store.",
    prevention: "Check the standby route before closing the main entrance.",
    change: "The standby route let shoppers into the store.",
  },
  database: {
    cause:
      "The warehouse had " +
      stock +
      " items. The database copy still reported zero.",
    prevention:
      "Compare the copy with the primary before refreshing a catalog.",
    change:
      "The store read from the primary. The saved catalog still needed a refresh.",
  },
  cache: {
    cause:
      "The store served an empty catalog from its cache. The warehouse held " +
      stock +
      " items.",
    prevention:
      "Test the item count as well as the HTTP status. A 200 response can still contain an empty store.",
    change: "The catalog now showed all " + stock + " items.",
  },
  payments: {
    cause:
      "Payments v2.8 sent amount. The terminal expected amountCents and rejected the charge.",
    prevention:
      "Test the field name and the amount in cents before releasing payment code.",
    change: "Version 2.7 restored the amountCents field.",
  },
  workers: {
    cause:
      "Idle dispatch workers held all eight database connections. The order could not enter the queue.",
    prevention:
      "Check which process holds the connections. Release each one when a job ends.",
    change: "Restarting the workers released all eight connections.",
  },
};

function takeaway(s: Shift, initial: District[], unresolved: District[]) {
  const miss = s.turns.findIndex((t) => t.penalty > 0);
  if (miss > 0) {
    const attempted = s.turns[miss].node;
    const before = faults(configuration(s.incident, testActions(s, miss - 1)));
    if (attempted === "cache" && before.includes("database"))
      return "The first refresh copied the same zero. Read from the primary before you refresh the cache.";
    if (attempted === "database" && before.includes("workers"))
      return "The database was busy because workers kept its connections. Restart the workers to free them.";
    if (before[0]) return lessons[before[0]].prevention;
  }
  if (unresolved.length) return lessons[unresolved[0]].prevention;
  if (initial.includes("database")) return lessons.database.prevention;
  if (initial.length > 1 && initial.includes("gateway"))
    return "Retest the whole order after every change. A working entrance can hide a failure further along the route.";
  return lessons[initial[0]].prevention;
}

function result(turn: Turn, prior: District[]) {
  if (!turn.node) return turn.report.summary;
  if (turn.progress) return lessons[turn.node].change;
  if (turn.node === "cache" && prior.includes("database"))
    return "The source still showed zero. The cache saved another empty copy.";
  if (turn.node === "database" && prior.includes("workers"))
    return "Switching the inventory source did not free any connections.";
  return "This repair did not remove a fault.";
}

export function incidentReport(s: Shift) {
  if (!finished(s) || !s.turns.length)
    throw Error("Complete the incident before opening its report.");
  const at = (i: number) =>
    faults(configuration(s.incident, testActions(s, i)));
  const initial = at(0),
    unresolved = at(s.turns.length - 1);
  const causes = initial.map((node) => ({
    node,
    title: districts[node].name,
    reason:
      node === "cache" && initial.includes("database")
        ? "The cache kept showing the old count until it received a fresh copy."
        : lessons[node].cause,
    resolvedAt: s.turns.findIndex((t) => t.node === node && t.progress),
  }));
  const steps = s.turns.map((turn, i) => {
    const last = turn.report.hops.at(-1)!;
    return {
      number: i + 1,
      at: turn.at,
      actor: turn.node ? callsigns[turn.seat] : "System",
      action: turn.node ? districts[turn.node].action : "First test",
      detail: result(turn, i ? at(i - 1) : initial),
      progress: turn.progress,
      passed: turn.report.passed,
      penalty: Math.min(limitMs - turn.at, turn.penalty),
      status: last.status,
      path: last.path,
      via: turn.via,
      issue: turn.report.issue?.type ?? null,
    };
  });
  const penalty = steps.reduce((total, t) => total + t.penalty, 0);
  const won = s.phase === "won";
  return {
    incident: s.incident,
    title: briefs[s.incident].title,
    won,
    practice: s.mode === "practice",
    from: s.rewind?.test ?? null,
    team: s.contest?.team ?? null,
    fixes: s.turns.length - 1,
    misses: misses(s),
    score: s.spent,
    penalty,
    decisionTime: Math.max(0, s.spent - penalty),
    saved: saved(s),
    lost: loss(s.spent),
    causes,
    steps,
    issues: issuesThrough(s, s.turns.length - 1),
    lesson: takeaway(s, initial, unresolved),
    command: reproduceCommand(s, s.turns.length - 1),
  };
}
export type IncidentReport = ReturnType<typeof incidentReport>;
const seconds = (ms: number) =>
  Number((ms / 1000).toFixed(3)).toString() + " s";
const number = (n: number) => n.toLocaleString("en-US");
const source = {
  http: "Convex HTTP",
  inline: "Convex internal",
  local: "Device",
};
// Export fixed game vocabulary and the observed test results. No room URL,
// seat credential, event identifiers, hostname or browser information.
export function markdown(report: IncidentReport) {
  const r = report;
  const lines = [
    "# Blackout · " + r.title,
    "",
    "**" +
      (r.won
        ? "Order B-417 reached dispatch."
        : "Order B-417 did not reach dispatch.") +
      "**",
    "",
    "Port Meridian is a fictional city. This report covers a simulated store incident.",
    "",
    "## Result",
    "",
    "- " +
      (r.practice ? "Practice" : r.team ? "Crew " + r.team : "Timed drill") +
      (r.from ? " from test " + r.from : ""),
    "- " +
      r.fixes +
      (r.fixes === 1 ? " repair attempt, " : " repair attempts, ") +
      r.misses +
      " ineffective",
    ...(r.practice
      ? []
      : [
          "- Decision time of " + seconds(r.decisionTime),
          "- Penalties of " + seconds(r.penalty),
          "- Scored time of " +
            seconds(r.score) +
            " (customer test time excluded)",
          "- $" +
            number(r.lost) +
            " in simulated sales lost, $" +
            number(r.saved) +
            " saved",
        ]),
    "",
    "## Causes",
    "",
  ];
  for (const cause of r.causes)
    lines.push(
      "- **" +
        cause.title +
        "**. " +
        cause.reason +
        " " +
        (cause.resolvedAt > 0
          ? "Resolved on test " + (cause.resolvedAt + 1) + "."
          : "Still open."),
    );
  lines.push("", "## Decision log", "");
  for (const step of r.steps) {
    lines.push(
      "### Test " + step.number + " · " + step.actor + " · " + step.action,
      "",
      (r.practice ? "" : seconds(step.at) + " · ") +
        source[step.via] +
        " · `" +
        step.status +
        " " +
        step.path +
        "`" +
        (step.issue ? " · " + step.issue : "") +
        (step.penalty
          ? r.practice
            ? " · Miss"
            : " · +" + seconds(step.penalty)
          : ""),
      "",
      step.detail,
      "",
    );
  }
  lines.push("## Next drill", "", r.lesson, "");
  if (r.issues.length)
    lines.push(
      "## Sentry events",
      "",
      "Blackout grouped the synthetic events by their Sentry fingerprints.",
      "",
      ...r.issues.map(
        (g) =>
          "- " +
          g.label +
          " · " +
          g.count +
          (g.count === 1 ? " event" : " events"),
      ),
      "",
    );
  if (r.command)
    lines.push(
      "## Repeat the final test",
      "",
      "Run from a checkout of Blackout after installing its dependencies.",
      "",
      "```sh",
      r.command,
      "```",
      "",
    );
  return lines.join("\n");
}
