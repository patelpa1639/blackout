// This entry only loads media on request. The game itself lives at the same
// North decision that appears at the end of the first clip.
const challenge = document.querySelector<HTMLElement>("#challenge")!;
const video = challenge.querySelector("video")!;
const watch = challenge.querySelector<HTMLButtonElement>(".clip-preview")!;
const poster = challenge.querySelector<HTMLElement>(".clip-poster")!;
const choices = challenge.querySelector<HTMLElement>(".clip-end")!;
const answer = challenge.querySelector<HTMLButtonElement>(".clip-answer")!;
const replay = challenge.querySelector<HTMLButtonElement>(".clip-replay")!;
const waiting = challenge.querySelector<HTMLElement>(".clip-wait")!;
const progress = waiting.querySelector("progress")!;
const percent = waiting.querySelector("strong")!;
const problem = challenge.querySelector<HTMLElement>(".clip-error")!;
const retry = challenge.querySelector<HTMLButtonElement>(".clip-retry")!;
const enter = challenge.querySelector<HTMLAnchorElement>(".clip-try")!;
const embedded = document.getElementById("clip-assets");

type Part = "fault" | "answer";
type File = { movie: string; captions: string };
const cache = new Map<Part, File>();
let local: Record<Part, File> | undefined;
let part: Part = "fault";
let busy = false;

async function readMovie(response: Response, id: Part) {
  const length = Number(
    response.headers.get("Content-Length") ??
      document.querySelector<HTMLMetaElement>(
        'meta[name="blackout-' + id + '-bytes"]',
      )?.content,
  );
  if (!response.body || !Number.isFinite(length) || length <= 0) {
    return new Blob([await response.arrayBuffer()], { type: "video/mp4" });
  }
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let received = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      const next = Math.min(99, Math.floor((received / length) * 100));
      if (next !== progress.value) {
        progress.value = next;
        percent.textContent = next + "%";
      }
    }
  } finally {
    reader.releaseLock();
  }
  return new Blob(chunks, { type: "video/mp4" });
}

async function load(id: Part): Promise<File> {
  if (embedded) {
    local ??= JSON.parse(embedded.textContent!);
    return local![id];
  }
  const previous = cache.get(id);
  if (previous) return previous;
  // The static host serves complete files. A local blob lets the native player
  // seek without requesting byte ranges from the server.
  const path = "./film/" + id;
  const response = await fetch(path + ".mp4", {
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error("Clip not available");
  const movie = await readMovie(response, id);
  const result = {
    movie: URL.createObjectURL(movie),
    captions: path + ".vtt",
  };
  cache.set(id, result);
  return result;
}

function drop(id: Part) {
  const file = cache.get(id);
  if (file) URL.revokeObjectURL(file.movie);
  cache.delete(id);
}

function failed() {
  if (!busy) return;
  busy = false;
  const move =
    document.activeElement === video || document.activeElement === waiting;
  video.pause();
  video.hidden = waiting.hidden = true;
  problem.hidden = false;
  drop(part);
  if (move) retry.focus({ preventScroll: true });
}

async function play(id: Part) {
  if (busy) return;
  part = id;
  busy = true;
  choices.hidden = watch.hidden = problem.hidden = true;
  progress.removeAttribute("value");
  percent.textContent = "";
  waiting.hidden = false;
  waiting.focus({ preventScroll: true });
  try {
    const file = await load(id);
    if (!challenge.isConnected) return;
    const move = document.activeElement === waiting;
    const captions = document.createElement("track");
    captions.kind = "captions";
    captions.srclang = "en";
    captions.label = "English";
    captions.src = file.captions;
    video.replaceChildren(captions);
    video.setAttribute(
      "aria-label",
      (id === "answer" ? "One solution" : "Echo’s mistake") +
        ". English captions are visible.",
    );
    poster.hidden = waiting.hidden = true;
    video.hidden = false;
    video.controls = true;
    video.src = file.movie;
    if (move) video.focus({ preventScroll: true });
    await video.play();
  } catch (error) {
    // A slow first download can outlive the browser's user activation.
    // Leave native playback controls available for a second tap.
    if (
      error instanceof DOMException &&
      error.name === "NotAllowedError" &&
      !video.hidden
    )
      return;
    failed();
  }
}

video.addEventListener("ended", () => {
  const move = document.activeElement === video;
  busy = false;
  video.controls = false;
  video.hidden = true;
  poster.hidden = false;
  const solved = part === "answer";
  challenge.querySelector(".clip-status")!.textContent = solved
    ? "Your move."
    : "Your turn.";
  answer.querySelector("span")!.textContent = solved
    ? "Replay fix"
    : "Show the fix";
  choices.hidden = false;
  if (move) enter.focus({ preventScroll: true });
});
video.addEventListener("error", failed);
watch.addEventListener("click", () => void play("fault"));
replay.addEventListener("click", () => void play("fault"));
answer.addEventListener("click", () => void play("answer"));
retry.addEventListener("click", () => void play(part));
watch.hidden = false;
if (!embedded) {
  window.addEventListener("pagehide", (event) => {
    video.pause();
    if (!event.persisted) {
      for (const id of cache.keys()) drop(id);
    }
  });
}

export {};
