// The portable build embeds the same artwork and sounds. A fresh file can
// start disconnected. Normal builds keep responsive images and lazy audio.
export const portable = import.meta.env.MODE === "portable";
const embedded: Record<string, string> | undefined = portable
  ? JSON.parse(document.getElementById("blackout-assets")!.textContent!)
  : undefined;

export function asset(name: string) {
  if (!embedded) return import.meta.env.BASE_URL + name;
  const url = embedded[name];
  if (!url) throw Error("Missing portable file: " + name);
  return url;
}
