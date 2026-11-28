import { cp, mkdir, readFile, writeFile, appendFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, join } from "node:path";
const { MODULE_SLUG: slug, MODULE_NAME: name, MODULE_ORIGIN: origin, MODULE_SHA: sha, MODULE_SOURCE: source, MODULE_DESTINATION: destination, MODULE_EXPOSES: raw } = process.env;
if (!/^[a-z][a-z0-9-]{0,39}$/.test(slug ?? "") || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name ?? "") || !/^[a-f0-9]{40}$/.test(sha ?? "")) throw Error("Invalid module identity");
const url = new URL(origin);
if (url.protocol !== "https:" || url.origin !== origin) throw Error("Expected HTTPS origin without path");
const exposes = JSON.parse(raw);
if (!Array.isArray(exposes) || !exposes.length || exposes.some(x => typeof x !== "string" || !x.startsWith("./"))) throw Error("Invalid exposes");
const root = await realpath(process.env.GITHUB_WORKSPACE || process.cwd());
async function within(path) {
  const absolute = await realpath(resolve(root, path));
  const rel = relative(root, absolute);
  if (!rel || rel === ".." || rel.startsWith("../") || isAbsolute(rel)) throw Error("Path outside workspace");
  return absolute;
}
const src = await within(source), dest = await within(destination);
if (src === dest || src.startsWith(dest + "/") || dest.startsWith(src + "/")) throw Error("Overlapping directories");
const manifest = JSON.parse(await readFile(join(src, "mf-manifest.json"), "utf8"));
if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) throw Error("Invalid manifest");
const target = join(dest, "modules", slug, sha);
await mkdir(target, { recursive: true });
await cp(src, target, { recursive: true, dereference: false });
const publicManifest = origin + "/modules/" + slug + "/" + sha + "/mf-manifest.json";
const discovery = JSON.stringify({ id: slug, name, gitSha: sha, sha, entry: publicManifest, manifest: publicManifest, exposes }, null, 2) + "\n";
await writeFile(join(target, "rod-module.json"), discovery);
await writeFile(join(dest, "rod-module.json"), discovery);
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "manifest=" + publicManifest + "\n");
