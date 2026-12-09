# Chromium B.S.U. — wasmcart port

[![build](https://img.shields.io/github/actions/workflow/status/wasmcart/chromium-bsu/build.yml?label=build)](https://github.com/wasmcart/chromium-bsu/actions/workflows/build.yml)
[![release](https://img.shields.io/github/v/release/wasmcart/chromium-bsu)](https://github.com/wasmcart/chromium-bsu/releases/latest)
[![license](https://img.shields.io/badge/license-Clarified%20Artistic-blue)](COPYING)
[![wasmcart](https://img.shields.io/badge/wasmcart-.wasc%20cart-8a2be2)](https://wasmcart.org)

[Chromium B.S.U.](https://chromium-bsu.sourceforge.net/) built as a
[wasmcart](https://wasmcart.org) GL cart: one `.wasc` file that runs on any
conforming host — browser, Node, the native player, or a libretro core in
RetroArch.

**[wasmcart.org](https://wasmcart.org)** · [the spec and reference
host](https://github.com/wasmcart/wasmcart) ·
[download the cart](https://github.com/wasmcart/chromium-bsu/releases/latest)

Upstream is unchanged in spirit. This is a real source port, not a rewrite: the
game logic, assets and feel are the original's.

![Chromium B.S.U. title screen and menu, running as a wasmcart cart](docs/screenshot-menu.png)

![Chromium B.S.U. in play: the player ship firing over scrolling metal terrain, with ammo gauges and HUD](docs/screenshot-gameplay.png)

Both captured from the cart itself, through a wasmcart host.

## Build

Needs the [Emscripten SDK](https://emscripten.org) (`emcc`/`em++` on `PATH`).

```sh
bash build.sh    # -> build/chromium_bsu.wasm
bash pack.sh     # -> build/chromium_bsu.wasc  (wasm + data/png + data/wav)
```

`pack.sh` needs wasmcart's packer (`WASMCART_PACK=<path to wasmcart-pack.js>`,
`wasmcart-pack` on `PATH`, or a `wasmcart` checkout beside this repo). The
cart's version comes from this checkout's git tags: a build at a release tag
(`v0.1.1`) is `0.1.1`, any other build `<last tag>-dev.g<commit>`;
`CART_VERSION=0.1.1 bash pack.sh` sets it by hand. A tag's release checks
that the cart says the tag's version.

Play it with any wasmcart host, for example:

```sh
npx wasmcart build/chromium_bsu.wasc
```

## What the port changes, and why

**Time instead of frame counts.** `Global::gameFrame` (an `int`) became
`Global::gameTime` (a `float`). The original advanced game state once per frame
and assumed a fixed rate; a wasmcart host renders at whatever rate the display
runs, and reports elapsed time in `wc_time_t.delta_ms`. Enemy movement, spawn
timing, explosions and terrain scroll now integrate against real time, so the
game plays the same at 60 Hz and 144 Hz. This touches most of `src/` — it is the
bulk of the diff.

**GL 1.x to ES 3.0.** wasmcart's GPU ABI is WebGL2 (ES 3.0), which has no
immediate mode. `src/Renderer.{h,cpp}` implements a batching ES 3.0 drawing API
that accumulates the original's `glBegin`/`glEnd` runs into vertex buffers.
`src/wasmcart_port.h` is force-included before every translation unit
(`-include`, see `build.sh`) and redirects the game's GL, SDL and config calls
onto the port's own implementations.

**Host-shaped entry points.** `src/chromium_cart.cpp` implements the cart ABI
(`wc_get_info`, `wc_init`, `wc_render`) and maps the gamepad: d-pad or left stick
to move, `A` to fire and to confirm menu items, `START` for the menu.

**Audio through the cart's ring buffer.** `src/AudioWasmcart.{h,cpp}` replaces
SDL_mixer, mixing the original `.wav` assets into the buffer the host drains each
frame.

**Text without a font library.** `src/TextBitmap.{h,cpp}` draws the original's
bitmap font directly, so no FreeType dependency.

`porting/` holds the vendored wasmcart headers plus `stb_image.h`. Keep the
wasmcart ones in step with upstream using that repo's
`scripts/sync-headers.sh` — they are copies, not a fork.

`pack.sh` stages assets into `build/assets/` (gitignored) rather than `/tmp`,
which wipes on reboot.

## Launcher art

The cart carries its own icon, cover, background, logo, title screen and
labelled screenshots (`art/`, packed by `pack.sh` with `--art`), all made
from the game itself:

- `art-src/capture.mjs` plays the packed cart on a pad schedule
  (`art-src/schedule-*.json`) with wasmcart's own `CartHost` on software GL
  (Mesa llvmpipe, no GPU) and writes the frames asked for. Screenshots are at
  the cart's own 800x600; the cover and background frames are real 720x1080
  frames, since the cart renders at a host's preferred size.
- `art-src/logo.mjs` renders the title's own 3D meshes
  (`src/textGeometryChromium.cpp`, `src/textGeometryBSU.cpp`) straight on,
  chrome-mapped with `data/png/reflect.png` as the menu maps them.
- `art-src/make-art.mjs` composes the cover, background and icon from those
  frames, the logo and the game's textures (`menu_back.png`,
  `gndMetalBase00.png`, `hero.png`, `heroShields.png`).

```sh
node art-src/capture.mjs <cart.wasc> build/art-work/final art-src/schedule-play.json 100 1020 1200 1740 2010
WIDTH=720 HEIGHT=1080 node art-src/capture.mjs <cart.wasc> build/art-work/pc art-src/schedule-cover.json 1200 1320
node art-src/make-art.mjs build/art-work/pc
```

## Building the original (non-wasmcart)

The upstream autotools build is untouched and still works. See `README`,
`README.install` and `INSTALL`, plus the manual page, FAQ and info pages.

## More

- **[wasmcart.org](https://wasmcart.org)** — what wasmcart is, and other carts
- [wasmcart/wasmcart](https://github.com/wasmcart/wasmcart) — the spec, the ABI
  header, and the reference hosts
- [Releases](https://github.com/wasmcart/chromium-bsu/releases) — prebuilt
  `.wasc`, no toolchain needed

## Licensing

Unchanged from upstream: Chromium B.S.U. is under the Clarified Artistic License
(`COPYING`), and the sounds are MIT/Expat (`data/wav/license.txt`). The porting
work here is under the same terms as the game.
