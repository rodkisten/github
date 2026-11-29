import { cp, mkdir, readFile, writeFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, join } from "node:path";
import { runAction } from '../utils/action.js';

runAction('Package Module', async ({ utils, logger }) => {
  const { module: slug, name, origin, sha, source, destination, exposes: raw } = utils.getInputs({
    module: { required: true }, name: { required: true }, origin: { required: true }, sha: { required: true }, source: { required: true }, destination: { required: true }, exposes: { required: true },
  });
if (!/^[a-z][a-z0-9-]{0,39}$/.test(slug ?? "") || !/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name ?? "") || !/^[a-f0-9]{40}$/.test(sha ?? "")) throw Error("Invalid module identity");
const url = new URL(origin);
if (url.protocol !== "https:" || url.origin !== origin) throw Error("Expected HTTPS origin without path");
const exposes = JSON.parse(raw);
if (!Array.isArray(exposes) || !exposes.length || exposes.some(x => typeof x !== "string" || !x.startsWith("./"))) throw Error("Invalid exposes");
const metadata: unknown = JSON.parse(utils.getInputs({ metadata: { default: '{}' } }).metadata || '{}');
if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) throw Error('Invalid discovery metadata');
const extra = metadata as Record<string, unknown>;
const allowed = new Set(['schemaVersion', 'contractMajor', 'version', 'standaloneUrl', 'capabilities']);
if (Object.keys(extra).some(key => !allowed.has(key))) throw Error('Unsupported discovery metadata');
for (const key of ['schemaVersion', 'contractMajor']) {
  if (key in extra && (!Number.isInteger(extra[key]) || Number(extra[key]) < 1)) throw Error('Invalid ' + key);
}
if ('version' in extra && (typeof extra.version !== 'string' || !extra.version.trim())) throw Error('Invalid version');
if ('standaloneUrl' in extra && extra.standaloneUrl !== origin) throw Error('Standalone URL must match origin');
if ('capabilities' in extra && (!Array.isArray(extra.capabilities) || extra.capabilities.some(value => typeof value !== 'string' || !value.trim()))) throw Error('Invalid capabilities');
const root = await realpath(process.env.GITHUB_WORKSPACE || process.cwd());
async function within(path: string) {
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
const discovery = JSON.stringify({ ...extra, id: slug, name, gitSha: sha, sha, entry: publicManifest, manifest: publicManifest, exposes }, null, 2) + "\n";
await writeFile(join(target, "rod-module.json"), discovery);
await writeFile(join(dest, "rod-module.json"), discovery);
if (utils.getInputs({ 'cloudflare-headers': { default: 'false' } })['cloudflare-headers'] === 'true') {
  const headersPath = join(dest, '_headers');
  let previous = '';
  try {
    previous = await readFile(headersPath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const marker = '# rod-federation';
  const block = [
    marker + ' begin',
    '/modules/*',
    '  Access-Control-Allow-Origin: *',
    '  Cache-Control: public, max-age=31536000, immutable',
    '  X-Content-Type-Options: nosniff',
    '/rod-module.json',
    '  Cache-Control: no-store',
    '  Access-Control-Allow-Origin: *',
    marker + ' end',
  ].join('\n');
  const clean = previous.replace(/# rod-federation begin[\s\S]*?# rod-federation end\n?/g, '').trimEnd();
  await writeFile(headersPath, (clean ? clean + '\n\n' : '') + block + '\n');
}
logger.info(`Packaged ${slug} · ${sha.slice(0, 8)}`);
utils.setOutputs({ manifest: publicManifest });
});
