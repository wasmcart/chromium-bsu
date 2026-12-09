// Plays the packed cart on an input schedule and writes the frames asked for
// as PNGs, at the cart's own resolution. It renders on Mesa's software GL
// (llvmpipe), so it needs no GPU at all; it uses wasmcart's own CartHost, as
// `npx wasmcart --frames N --shot` does, plus a pad schedule.
//
//   node art-src/capture.mjs <cart.wasc> <outdir> <schedule.json> <frame> [frame...]
//
// schedule.json: [{ "buttons": ["A", "LEFT"], "frames": 30 }, ...] (wasmcart
// BUTTON names), held in order from the first frame; frames after the last
// step have no buttons held. WASMCART_DIR is a wasmcart checkout (default:
// ../wasmcart beside this repo).
process.env.LIBGL_ALWAYS_SOFTWARE = '1';
process.env.GALLIUM_DRIVER = 'llvmpipe';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const [cart, outDir, schedulePath, ...frameArgs] = process.argv.slice(2);
const wc = resolve(process.env.WASMCART_DIR || new URL('../../wasmcart', import.meta.url).pathname);
const { CartHost } = await import(`${wc}/src/CartHost.js`);
const { BUTTON } = await import(`${wc}/src/abi.js`);
const schedule = JSON.parse(readFileSync(schedulePath, 'utf8'));
const shots = new Set(frameArgs.map(Number));
const last = Math.max(...shots);
mkdirSync(outDir, { recursive: true });

const host = new CartHost();
// WIDTH/HEIGHT ask the cart for another size (it honours up to 1920x1080):
// key art at full resolution; screenshots stay at the cart's own 800x600.
const size = process.env.WIDTH ? { preferredWidth: Number(process.env.WIDTH), preferredHeight: Number(process.env.HEIGHT) } : {};
await host.load(resolve(cart), { deterministic: { seed: Number(process.env.SEED || 1) }, ...size });
const gl = host.getGlContext();
const renderer = gl.getParameter(gl.RENDERER);
if (!/llvmpipe|softpipe/i.test(renderer)) throw new Error(`not on software GL: ${renderer}`);
const { width: w, height: h } = host.getInfo();
const raw = new Uint8Array(w * h * 4), out = new Uint8Array(w * h * 4);

const perFrame = [];
for (const s of schedule) for (let i = 0; i < s.frames; i++) perFrame.push(s.buttons.reduce((m, b) => m | BUTTON[b], 0));
for (let f = 1; f <= last; f++) {
  host.runFrame([{ connected: true, buttons: perFrame[f - 1] || 0 }]);
  if (!shots.has(f)) continue;
  gl.finish();
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw);
  for (let y = 0; y < h; y++) out.set(raw.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  for (let p = 3; p < out.length; p += 4) out[p] = 255;
  const png = resolve(outDir, `f${String(f).padStart(5, '0')}.png`);
  execFileSync('magick', ['-size', `${w}x${h}`, '-depth', '8', 'rgba:-', png], { input: out });
}
console.log(`ran ${last} frames at ${w}x${h} on ${renderer}`);
