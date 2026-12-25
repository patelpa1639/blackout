// Only the guide marks its own frame. A practice game must not read or
// replace the player's real order, personal bests or multiplayer credentials.
export const practice =
  typeof window !== "undefined" &&
  window.frameElement?.hasAttribute("data-blackout-guide") === true;
