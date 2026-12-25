// The offline file embeds every cue in the opt-in audio bank.
export const sounds = {
  harbor: 0.39,
  focus: 0.26,
  trip: 0.34,
  miss: 0.32,
  restore: 0.43,
  print: 0.43,
} as const;
export type Clip = keyof typeof sounds;
export const clips = Object.keys(sounds) as Clip[];
