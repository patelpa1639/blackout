// These files are pre-rendered Sound effects. Fetch them only after opt-in.
const clips = ["harbor", "focus", "trip", "miss", "restore"] as const;
type Clip = (typeof clips)[number];
const bank = new Map<Clip, HTMLAudioElement>();
let enabled = false;
function play(clip: Clip, restart = true) {
  const sound = bank.get(clip);
  if (!sound || !enabled || document.hidden) return;
  if (restart) sound.currentTime = 0;
  sound.play().catch(() => {
    /* A user gesture can unlock playback later. */
  });
}
export function setSound(on: boolean) {
  enabled = on;
  if (!on) {
    bank.forEach((sound) => sound.pause());
    return;
  }
  if (!bank.size) {
    for (const name of clips) {
      const track = new Audio(
        import.meta.env.BASE_URL + "sound/" + name + ".mp3",
      );
      track.volume = {
        harbor: 0.39,
        focus: 0.26,
        trip: 0.34,
        miss: 0.32,
        restore: 0.43,
      }[name];
      track.loop = name === "harbor";
      track.preload = "auto";
      bank.set(name, track);
    }
  }
  play("harbor", false);
  play("focus");
}
export function cue(name: Exclude<Clip, "harbor">) {
  play(name);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) bank.forEach((sound) => sound.pause());
  else play("harbor", false);
});
