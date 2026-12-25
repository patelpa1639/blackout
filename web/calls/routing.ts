import { formatCode, isCode } from "../../game/audience";
export type VoteRoute = { screen: "host" | "vote"; code: string | null };

export function readVoteRoute(path: string): VoteRoute | null {
  if (path === "host") return { screen: "host", code: null };
  if (path === "join" || path === "vote") return { screen: "vote", code: null };
  const [screen, token, more] = path.split("/");
  if ((screen !== "host" && screen !== "vote") || !token || more !== undefined)
    return null;
  const code = formatCode(token);
  return isCode(code) ? { screen, code } : null;
}
export function voteHash(screen: VoteRoute["screen"], code?: string) {
  if (code === undefined) return screen === "host" ? "#host" : "#join";
  if (!isCode(code)) throw Error("Invalid vote room");
  return "#" + screen + "/" + code;
}
