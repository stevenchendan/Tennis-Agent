import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { root, load } from "./load-tennis-source.mjs";

const dir = path.join(root, "src/serve-screen");
const { serveDocument } = load(path.join(dir, "document"));
const { blank } = load(path.join(dir, "assessment"));
const model = (name) =>
  JSON.stringify(fs.readFileSync(path.join(root, "public/models/tennis", name + ".glb"), "base64"));
const result = await build({
  entryPoints: [path.join(dir, "index.tsx")],
  bundle: true,
  write: false,
  jsx: "automatic",
  minify: true,
  target: "es2020",
  legalComments: "inline",
  define: {
    ATHLETE_GLB: model("match-athlete"),
    RACKET_GLB: model("match-racket"),
    FACE_MAP: JSON.stringify("data:image/webp;base64," + fs.readFileSync(path.join(dir, "face.webp"), "base64")),
    SKY_ATLAS: JSON.stringify("data:image/webp;base64," + fs.readFileSync(path.join(dir, "skies.webp"), "base64")),
    "process.env.NODE_ENV": '"production"',
  },
  plugins: [
    {
      name: "serve-only",
      setup(build) {
        // Keep the serve and the rig's neutral pose. Other stroke recordings
        // aren't needed by the standalone player.
        build.onLoad({ filter: /recorded-motion\.json$/ }, ({ path }) => {
          const { serve, volley } = JSON.parse(fs.readFileSync(path, "utf8"));
          const ready = { socket: volley.socket, poses: [volley.poses[0]] };
          return { loader: "json", contents: JSON.stringify({ serve, volley: ready }) };
        });
      },
    },
  ],
});
const css = fs.readFileSync(path.join(dir, "screen.css"), "utf8");
const bundle = result.outputFiles[0].text;
const coach = serveDocument(css, bundle, null);
fs.writeFileSync(path.join(root, "public/serve-screen.html"), coach);
if (process.argv.includes("--export")) {
  const output = path.join(root, "../output/serve");
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, "3D发球评估-教练版.html"), coach);
  fs.writeFileSync(path.join(output, "3D发球八阶段-学员版.html"), serveDocument(css, bundle, blank()));
}
console.log("Built offline serve screen (%d KB)", Math.round(Buffer.byteLength(coach) / 1024));
