// Stage the app for the artifact host: node tools/harness/artifact-build.mjs <out dir>
// The host does not serve .exr, so there the HDRIs ship as base64 text (<name>.exr.txt) and environment.js reads those.
import { cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '../../aeroforge'), out = process.argv[2];
if (!out) throw new Error('give an output directory');
mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'styles.css', 'src', 'assets']) cpSync(join(app, f), join(out, f), { recursive: true });

const env = join(out, 'src/engine/environment.js'), src = readFileSync(env, 'utf8');
const from = 'const p = this.exr.loadAsync(`assets/hdri/${name}.exr`).then((t) => {';
if (src.split(from).length !== 2) throw new Error('environment.js: the HDRI loader line has changed; update artifact-build.mjs');
writeFileSync(env, src.replace(from, () => `// artifact build: HDRIs ship as base64 text (EXR is not a served type there)
    const p = fetch(\`assets/hdri/\${name}.exr.txt\`).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); }).then((b64) => {
      const bin = Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0));
      const d = this.exr.parse(bin.buffer);
      const t = new THREE.DataTexture(d.data, d.width, d.height, d.format, d.type);
      if (d.colorSpace) t.colorSpace = d.colorSpace;
      if (d.flipY !== undefined) t.flipY = d.flipY;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
      return t;
    }).then((t) => {`));
const hdri = join(out, 'assets/hdri');
for (const f of readdirSync(hdri)) if (f.endsWith('.exr')) { writeFileSync(join(hdri, f + '.txt'), readFileSync(join(hdri, f)).toString('base64')); rmSync(join(hdri, f)); }
console.log('staged', out);
