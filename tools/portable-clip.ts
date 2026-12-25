import { readFile } from "node:fs/promises";
import { build } from "esbuild";

type Encode = (mime: string, content: Buffer) => string;

// Bundle the same page as the hosted clip. Keep its video and DOM out of the
// small, game-only edition. A direct decision or reload skips the introduction.
export async function playableClip(game: string, city: string, data: Encode) {
  const asset = async (name: string, type: string) =>
    data(type, await readFile("public/" + name));
  async function part(id: "fault" | "answer") {
    return {
      movie: await asset("film/" + id + ".mp4", "video/mp4"),
      captions: await asset("film/" + id + ".vtt", "text/vtt"),
    };
  }
  const template = await readFile("echo.html", "utf8");
  const body = template.match(/<body>([\s\S]+?)<script\b/);
  if (!body) throw Error("Missing clip markup.");
  const markup = body[1]
    .replace("./island-dark.webp", city)
    .replace("./mark.svg", await asset("mark.svg", "image/svg+xml"))
    .replace("./film/poster.jpg", await asset("film/poster.jpg", "image/jpeg"))
    .replace('href="./#demo/', 'href="#demo/');
  if (/\b(?:src|href)="(?!#|data:)/.test(markup))
    throw Error("A file in the clip was not embedded.");
  const player = await build({
    entryPoints: ["web/clip.ts"],
    bundle: true,
    write: false,
    minify: true,
    target: "es2022",
    format: "iife",
  });
  const files = { fault: await part("fault"), answer: await part("answer") };
  const css = await readFile("web/clip.css", "utf8");
  if (/<\/style|@import|url\(/i.test(css))
    throw Error("Unexpected asset in clip CSS.");
  const script = `
    function enterGame() {
      document.querySelector("#challenge video").pause();
      document.getElementById("challenge").remove();
      document.getElementById("clip-assets").remove();
      document.getElementById("clip-style").remove();
      document.title = "Blackout • Offline edition";
      window.scrollTo(0,0);
      ${game}
    }
    if (location.hash) enterGame();
    else {
      window.addEventListener("hashchange", enterGame, {once:true});
      ${player.outputFiles[0].text}
    }`;
  return {
    style: '<style id="clip-style">' + css + "</style>",
    intro:
      markup +
      '<script type="application/json" id="clip-assets">' +
      JSON.stringify(files) +
      "</script>",
    script,
  };
}
