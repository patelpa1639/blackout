import { districtIds, districts, type District } from "./catalog";
export type SpokenCommand = { kind: "look" | "act"; node: District };
export function parseCommand(text: string): SpokenCommand | null {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[.,!?]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^please /, "")
    .replace(/ please$/, "");
  for (const node of districtIds) {
    if (
      [
        node,
        "inspect " + node,
        "open " + node,
        "check " + node,
        "inspect the " + node,
        "show " + node,
      ].includes(normalized)
    )
      return { kind: "look", node };
    if (districts[node].voice.some((v) => v === normalized))
      return { kind: "act", node };
  }
  return null;
}
