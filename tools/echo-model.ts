// Recording-only client. Never imported by the app or Convex. A private
// gateway is optional even for playback. No prompt goes to an external host.
const model = process.env.BLACKOUT_MODEL;
const base = process.env.BLACKOUT_MODEL_URL;
if (!model || !base)
  throw new Error(
    "Configure BLACKOUT_MODEL and BLACKOUT_MODEL_URL for an OpenAI-compatible local endpoint.",
  );
const url = new URL(base.replace(/\/$/, "") + "/chat/completions");
if (
  !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
  !["http:", "https:"].includes(url.protocol) ||
  url.username ||
  url.password ||
  url.search ||
  url.hash
)
  throw Error("Use a loopback model gateway.");
export const modelName = model;
export async function requestMove(prompt: string, input: unknown) {
  const start = performance.now();
  const result = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(135000),
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(process.env.BLACKOUT_MODEL_KEY
        ? { Authorization: "Bearer " + process.env.BLACKOUT_MODEL_KEY }
        : {}),
    },
    body: JSON.stringify({
      model: modelName,
      temperature: 0,
      max_tokens: 192,
      stream: false,
      messages: [
        { role: "system", content: prompt },
        { role: "user", content: JSON.stringify(input) },
      ],
    }),
  });
  if (!result.ok) throw Error("Model returned HTTP " + result.status);
  const data = await result.json();
  const duration = Math.round(performance.now() - start);
  if (data.model !== modelName) throw Error("Unexpected model identifier");
  const text = String(data.choices[0].message.content)
    .trim()
    .replace(/^\x60\x60\x60(?:json)?\s*/, "")
    .replace(/\s*\x60\x60\x60$/, "");
  return { answer: JSON.parse(text) as unknown, duration };
}
