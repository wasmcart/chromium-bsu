// Composes the launcher art for Chromium B.S.U. from the game itself:
//  - logo: the game's own 3D title meshes, rendered by logo.mjs
//  - cover, background: real frames the cart rendered at 720x1080 (it honours
//    a host's preferred size, so these are full-resolution frames, not
//    upscaled screenshots; capture.mjs), the menu's electric backdrop
//    (data/png/menu_back.png, as MenuGL::drawTitleBack draws it) and the logo
//  - icon: the hero ship (data/png/hero.png) inside its shield
//    (data/png/heroShields.png), on the menu's blue
// All of it is the game's own Clarified Artistic License art.
//
//   WIDTH=720 HEIGHT=1080 node art-src/capture.mjs <release .wasc> build/art-work/pc art-src/schedule-cover.json 1200 1320
//   node art-src/make-art.mjs build/art-work/pc
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderLogo } from './logo.mjs';

const root = new URL('../', import.meta.url).pathname;
const frames = resolve(process.argv[2] || `${root}build/art-work/pc`);
const work = `${root}build/art-work`;
const art = `${root}art`;
const png = (name) => `${root}data/png/${name}`;
mkdirSync(art, { recursive: true });
mkdirSync(work, { recursive: true });
const magick = (...args) => execFileSync('magick', args.flat(), { stdio: ['pipe', 'inherit', 'inherit'] });

function logoFile(width, out) {
  const { width: w, height: h, rgba } = renderLogo(width);
  execFileSync('magick', ['-size', `${w}x${h}`, '-depth', '8', 'rgba:-', out], { input: Buffer.from(rgba.buffer) });
  return { w, h };
}
// The logo with a soft dark shadow under it, so it holds up on any colours.
function shadowed(src, out, blur) {
  magick(src, '(', '+clone', '-background', '#000008', '-shadow', `85x${blur}+0+${Math.round(blur / 2)}`, ')',
    '+swap', '-background', 'none', '-layers', 'merge', '+repage', out);
}
// A greyscale mask from an -fx expression over (i, j) in a w x h canvas.
function mask(w, h, fx, out) { magick('-size', `${w}x${h}`, 'xc:black', '-fx', fx, out); return out; }
// MenuGL::drawTitleBack: menu_back.png stretched into a band that fades out to its edges.
function electricBand(w, h, out, strength) {
  const m = mask(w, h, `${strength}*pow(sin(pi*i/w)*sin(pi*j/h),1.6)`, `${work}/band-mask-${w}.png`);
  // Premultiplied, no alpha: it is screened over the picture, so black is "no change".
  magick(png('menu_back.png'), '-filter', 'Lanczos', '-resize', `${w}x${h}!`, '-blur', '0x2', '-alpha', 'off', m,
    '-compose', 'multiply', '-composite', '-alpha', 'off', out);
}

// ---- logo: 1600 wide, transparent
const L = logoFile(1500, `${work}/logo-raw.png`);
shadowed(`${work}/logo-raw.png`, `${art}/logo.png`, 18);

// ---- cover: 1200 x 1800; play rendered at 720x1080, the title over the menu's electric band
logoFile(1060, `${work}/logo-cover-raw.png`);
shadowed(`${work}/logo-cover-raw.png`, `${work}/logo-cover.png`, 14);
electricBand(1200, 640, `${work}/band-cover.png`, 1.25);
magick(`${frames}/f01320.png`, '-filter', 'Lanczos', '-resize', '1200x1800!',
  // darken the top so the band and the name own it
  '(', '-size', '1200x1800', 'xc:#000008', mask(1200, 1800, '0.95*pow(min(1,max(0,(1050-j)/600)),1.5)', `${work}/cover-top-mask.png`),
  '-alpha', 'off', '-compose', 'copy_opacity', '-composite', ')', '-compose', 'over', '-composite',
  `${work}/band-cover.png`, '-geometry', '+0+0', '-compose', 'screen', '-composite',
  `${work}/logo-cover.png`, '-gravity', 'north', '-geometry', '+0+130', '-compose', 'over', '-composite',
  '-quality', '92', `${art}/cover.jpg`);

// ---- background: 1920 x 1080, no text; play at right, a calm dark field at left for the logo
electricBand(1250, 700, `${work}/band-bg.png`, 0.32);
magick('-size', '1920x1080', 'xc:#03030a',
    // the game's own ground texture (gndMetalBase00.png), tiled at 2.5x, dark and soft
  '(', '-size', '1920x1080', '-define', 'tile:offset=0x0', '(', png('gndMetalBase00.png'), '-filter', 'Lanczos', '-resize', '640x640', '-write', 'mpr:gnd', '+delete', ')',
  'tile:mpr:gnd', '-blur', '0x3', '-modulate', '32,60', ')', '-gravity', 'northwest', '-compose', 'over', '-composite',
  `${work}/band-bg.png`, '-geometry', '+20+190', '-compose', 'screen', '-composite',
  // the frame itself, its left edge fading into the field
  '(', `${frames}/f01200.png`,
  mask(720, 1080, 'min(1,pow(i/300,1.4))', `${work}/bg-fade-mask.png`),
  '-alpha', 'off', '-compose', 'copy_opacity', '-composite', ')',
  '-geometry', '+1200+0', '-compose', 'over', '-composite',
  '-quality', '92', `${art}/background.jpg`);

// ---- icon: 512 x 512, the hero ship in its shield, inside the centre 80% circle
magick('-size', '512x512', 'radial-gradient:#16204a-#03030a',
  '(', png('heroShields.png'), '-filter', 'Lanczos', '-resize', '400x400', mask(400, 400, 'pow(max(0,1-hypot(i-w/2,j-h/2)/(w/2)),0.6)', `${work}/icon-ring-mask.png`),
  '-alpha', 'off', '-compose', 'copy_opacity', '-composite', ')',
  '-gravity', 'center', '-compose', 'over', '-composite',
  '(', png('hero.png'), '-filter', 'Lanczos', '-resize', '290x290', '-unsharp', '0x1.2+0.6+0', ')',
  '-gravity', 'center', '-compose', 'over', '-composite', '-depth', '8', `${art}/icon.png`);

console.log(`wrote ${art}/logo.png (${L.w} wide mesh) cover.jpg background.jpg icon.png`);
