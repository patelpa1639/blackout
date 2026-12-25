import { asset } from "./assets";
import { clips, sounds, type Clip } from "./sounds";
// Load the pre-rendered Sound effects into the player only after opt-in.
const bank = new Map<Clip, HTMLAudioElement>();
let enabled = false;
let watching = false;
export function focusFilm(active: boolean) {
  watching = active;
  if (active) bank.forEach((sound) => sound.pause());
  else play("harbor", false);
}
function play(clip: Clip, restart = true) {
  const sound = bank.get(clip);
  if (!sound || !enabled || document.hidden || watching) return;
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
      const track = new Audio(asset("sound/" + name + ".mp3"));
      track.volume = sounds[name];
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
