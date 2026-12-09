// Renders the game's own title, the 3D "chromium" and "B.S.U." meshes from
// src/textGeometryChromium.cpp and src/textGeometryBSU.cpp, seen straight on,
// chrome-mapped with data/png/reflect.png the way MenuGL::drawTitle maps it
// (sphere-map texture generation from the normals). It rasterises the
// triangles itself at any size, 4x4 supersampled, so the logo is as sharp as
// the mesh: no upscaled pixels.
//
//   node art-src/logo.mjs <out.png> <width>   (writes a transparent PNG)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const root = new URL('../', import.meta.url);

// The faces a front view sees: Front_Face and Front_Bevel, as {pos, normal} triangles.
function mesh(file) {
  const src = readFileSync(new URL(`src/${file}`, root), 'utf8');
  const tris = [];
  for (const name of ['data_Front_Face', 'data_Front_Bevel']) {
    const body = src.slice(src.indexOf(`static float ${name}[][3] = {`));
    const end = body.indexOf('};');
    const nums = [...body.slice(0, end).matchAll(/\{\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\s*\}/g)].map((m) => m.slice(1, 4).map(Number));
    const verts = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (nums[i][0] > 100) break; // the arrays end with a sentinel
      verts.push({ p: nums[i], n: nums[i + 1] });
    }
    for (let i = 0; i + 2 < verts.length; i += 3) tris.push([verts[i], verts[i + 1], verts[i + 2]]);
  }
  return tris;
}

// reflect.png, the environment map, read through ImageMagick as RGBA.
function envMap() {
  const path = new URL('data/png/reflect.png', root).pathname;
  const [w, h] = execFileSync('magick', ['identify', '-format', '%w %h', path]).toString().split(' ').map(Number);
  const px = execFileSync('magick', [path, '-depth', '8', 'rgba:-']);
  return { w, h, px };
}
function sample(env, u, v) {
  // GL_CLAMP, bilinear (GL_LINEAR on magnification).
  const x = Math.min(env.w - 1, Math.max(0, u * env.w - 0.5)), y = Math.min(env.h - 1, Math.max(0, v * env.h - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(env.w - 1, x0 + 1), y1 = Math.min(env.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0, out = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const a = env.px[(y0 * env.w + x0) * 4 + c], b = env.px[(y0 * env.w + x1) * 4 + c];
    const d = env.px[(y1 * env.w + x0) * 4 + c], e = env.px[(y1 * env.w + x1) * 4 + c];
    out[c] = (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
  }
  return out;
}

// tilt: degrees about x, as drawTitle's resting tilt (-10); turn: degrees about y.
export function renderLogo(width, { tilt = 0, turn = 0, bendX = 0.6, bendY = 1.6 } = {}) {
  const rx = (tilt * Math.PI) / 180, ry = (turn * Math.PI) / 180;
  const rot = (v) => { const [x, y, z] = v; const y1 = y * Math.cos(rx) - z * Math.sin(rx), z1 = y * Math.sin(rx) + z * Math.cos(rx); return [x * Math.cos(ry) + z1 * Math.sin(ry), y1, -x * Math.sin(ry) + z1 * Math.cos(ry)]; };
  const env = envMap();
  // drawTitle: "chromium" at y +1, "B.S.U." at y -1, both rotated to face front.
  const turned = (t) => t.map((v) => ({ p: rot(v.p), n: rot(v.n) }));
  const parts = [...mesh('textGeometryChromium.cpp').map((t) => ({ t: turned(t), dy: 1 })), ...mesh('textGeometryBSU.cpp').map((t) => ({ t: turned(t), dy: -1 }))];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const { t, dy } of parts) for (const v of t) {
    minX = Math.min(minX, v.p[0]); maxX = Math.max(maxX, v.p[0]);
    minY = Math.min(minY, v.p[1] + dy); maxY = Math.max(maxY, v.p[1] + dy);
  }
  const pad = 0.04 * (maxX - minX);
  const scale = width / (maxX - minX + 2 * pad);
  const height = Math.ceil((maxY - minY + 2 * pad) * scale);
  const SS = 4, W = width * SS, H = height * SS;
  const acc = new Float32Array(width * height * 4);
  const toX = (x) => (x - minX + pad) * scale * SS, toY = (y) => (maxY + pad - y) * scale * SS;
  for (const { t, dy } of parts) {
    const P = t.map((v) => [toX(v.p[0]), toY(v.p[1] + dy)]);
    const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w0 = ((P[1][0] - px) * (P[2][1] - py) - (P[2][0] - px) * (P[1][1] - py)) / area;
      const w1 = ((P[2][0] - px) * (P[0][1] - py) - (P[0][0] - px) * (P[2][1] - py)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
      let n = [0, 1, 2].map((c) => t[0].n[c] * w0 + t[1].n[c] * w1 + t[2].n[c] * w2);
      // A still frame of the spinning title would show flat faces as one
      // colour; bend the normals across the logo, as if the letters sat on a
      // gently curved sheet, so the faces sweep through the chrome map.
      n[0] += bendX * ((px / W) * 2 - 1); n[1] += bendY * (1 - (py / H) * 2);
      const len = Math.hypot(...n) || 1;
      n = n.map((c) => c / len);
      // Sphere map: the eye looks down -z; r = e - 2(n.e)n, m = 2|r + (0,0,1)|.
      const r = [2 * n[2] * n[0], 2 * n[2] * n[1], 2 * n[2] * n[2] - 1];
      const m = 2 * Math.hypot(r[0], r[1], r[2] + 1) || 1;
      const col = sample(env, r[0] / m + 0.5, 1 - (r[1] / m + 0.5));
      const o = ((y / SS | 0) * width + (x / SS | 0)) * 4;
      // One sample per subpixel: later triangles over earlier ones would
      // double-count, so cap the coverage at the subpixel count.
      if (acc[o + 3] >= SS * SS) continue;
      acc[o] += col[0]; acc[o + 1] += col[1]; acc[o + 2] += col[2]; acc[o + 3] += 1;
    }
  }
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const k = acc[i * 4 + 3];
    if (!k) continue;
    out[i * 4] = acc[i * 4] / k; out[i * 4 + 1] = acc[i * 4 + 1] / k; out[i * 4 + 2] = acc[i * 4 + 2] / k;
    out[i * 4 + 3] = Math.min(255, (k / (SS * SS)) * 255);
  }
  return { width, height, rgba: out };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [out, w] = process.argv.slice(2);
  const [tilt, turn] = (process.env.ANGLES || '0,0').split(',').map(Number);
  const [bendX, bendY] = (process.env.BEND || '0.6,1.6').split(',').map(Number);
  const { width, height, rgba } = renderLogo(Number(w || 1600), { tilt, turn, bendX, bendY });
  execFileSync('magick', ['-size', `${width}x${height}`, '-depth', '8', 'rgba:-', out], { input: Buffer.from(rgba.buffer) });
  console.log(`wrote ${out} ${width}x${height}`);
}
