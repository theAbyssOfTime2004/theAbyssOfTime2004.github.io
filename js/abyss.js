/* TheAbyssOfTime: one glyph engine, used for the eye and for every project figure.
   A picture here is a density field (0 = empty, 1 = heavy). Each cell of the grid
   picks the character whose visual weight matches the density under it. */

const RAMP = " .,:;irc7vLJjtyoU2IkSCpPbdE9Z8OQB@R";

const EYE = [
  "7j2tbZEdZZZZbLStkcvi,: .,  ,7:rL:...,,,. . ...",
  "irL99ZdQQQ@@@ddOObJ7:. ,. .:vUtUL:rri77..:,,.,",
  "vdjJ7J7Jtj2Ib8CJo2Jr,  ,. ....:,,,i:r77,,:::, ",
  "tO2SkUU7vri77yUy::i, .                .:7::::,",
  "JbIJ2kjyvr:                .  ..,.,    .iri::,",
  "CCvvii,,.         ...:iijI2jC2CS2ptykjkvi:i::.",
  "tpr::,  ....,,:rrvoUU2IjLjItIpIoLjooIJSoL::i:,",
  "k2Jrri:rrrLvovyjLivov77: JJvyJr:r2Jyyy7ciiiLr,",
  "JSjkjJkUJjjjyj7r:  .,.      ,.  rkorrcv7rv7cr:",
  "jdy777voLJk7:ri                 ::,:rtcrLJ7i:,",
  "tpUo7jvvkjc:                        i,,ii::ri:",
  "tdJoJyjo22r   ,.,.   o,..:,.            :v7ir:",
  "2Cy2UtkE2:.:rtP::o.   ,,.rEpi.        ijUv7vr:",
  "kPIJkbBj,:LcU88r .,. ,, .JS2UyL.  .:7C2jLoyrr:",
  "SCjSZCr.,7v7jPPZy:,:...:PSItpRO, .rSbdPtIkvL7:",
  "SbpdbUCB@pS2jbppOd27jc29E8ZPE7:,,.:jCpkSCLj7r:",
  "U8p2SpCZBBBZ8OQOb8@Q9joJ7,:7.  vc7pCtSIkJoc7c,",
  "CCCp2P99SbIttvtr:7:,v: :c,  i7:cJSUdOI92tL77r ",
  "Pb2I9Sb899dCCptLrU:.rk: 7CL:7kC9PZi,vivjLLjjr ",
  "UCSSCdEdZddEdpd2I2JcStSytSkCPCbEb7:.,,jckto7i ",
  "t2p2CC9PZdOd9dZdbbEbOb98b8dbbdddb2PL:vIyycoy, ",
  "ydSSIp99EZbEbPE8db9b98OZPd8EdOIOP99d.Ijo77Ji  ",
  "LZ99PE8QQ@Q@BBZQ8QBZZ8@RZ8ZR8E8REZd9ItP2kkt.  ",
];
const EYE_W = 46, EYE_H = 23;
const weight = (ch) => Math.max(0, RAMP.indexOf(ch)) / (RAMP.length - 1);
const EYE_D = EYE.map((row) => Array.from(row.padEnd(EYE_W), weight));

const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Fixed per-cell noise, so characters vary but never flicker.
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/* ---------- Palettes: density threshold -> colour ---------- */
const ON_INK = [
  [0.86, "#C3C88C", 1], [0.58, "#FAF9F6", 0.92], [0.33, "#C9A8E8", 0.72], [0, "#7D6E94", 0.6],
];
const ON_KHAKI = [
  [0.6, "#30253E", 1], [0.33, "#30253E", 0.72], [0, "#30253E", 0.38],
];

/* ---------- Glyph grid ---------- */
class GlyphGrid {
  constructor(canvas, { cell = 10, palette = ON_INK } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cell = cell;
    this.palette = palette;
    this.resize();
  }
  resize() {
    const box = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.w = box.width; this.h = box.height;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.cw = this.cell; this.ch = this.cell * 1.4;
    this.cols = Math.ceil(this.w / this.cw);
    this.rows = Math.ceil(this.h / this.ch);
    this.buildAtlas();
  }
  // Every character in every colour, drawn once, then stamped.
  buildAtlas() {
    const gw = Math.ceil(this.cw * this.dpr), gh = Math.ceil(this.ch * this.dpr);
    const a = document.createElement("canvas");
    a.width = gw * RAMP.length; a.height = gh * this.palette.length;
    const c = a.getContext("2d");
    c.font = `500 ${this.cell * 1.15 * this.dpr}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
    c.textAlign = "center"; c.textBaseline = "middle";
    this.palette.forEach(([, color, alpha], row) => {
      c.fillStyle = color; c.globalAlpha = alpha;
      for (let i = 1; i < RAMP.length; i++) c.fillText(RAMP[i], (i + 0.5) * gw, (row + 0.54) * gh);
    });
    this.atlas = a; this.gw = gw; this.gh = gh;
  }
  draw(densityAt) {
    const { ctx, gw, gh, palette } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      let d = densityAt((c + 0.5) * this.cw, (r + 0.5) * this.ch, c, r);
      const lit = d >= 2; // d + 2 means: this weight, but in the accent colour
      if (lit) d -= 2;
      if (d < 0.03) continue;
      d = clamp(d + (hash(c, r) - 0.5) * 0.14, 0.03);
      const g = Math.max(1, Math.round(d * (RAMP.length - 1)));
      const tone = lit ? 0 : palette.findIndex(([t]) => d >= t);
      ctx.drawImage(this.atlas, g * gw, tone * gh, gw, gh,
        Math.round(c * this.cw * this.dpr), Math.round(r * this.ch * this.dpr), gw, gh);
    }
  }
}

/* ---------- The eye ---------- */
function skin(x, y) {
  x = clamp(x, 0, EYE_W - 1.001); y = clamp(y, 0, EYE_H - 1.001);
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
  return mix(mix(EYE_D[y0][x0], EYE_D[y0][x0 + 1], fx), mix(EYE_D[y0 + 1][x0], EYE_D[y0 + 1][x0 + 1], fx), fy);
}
const CX = 21, CY = 12.6, HALF = 12.5;
const arc = (x) => Math.pow(clamp(1 - ((x - CX) / HALF) ** 2), 0.75);
const lidTop = (x) => 13.6 - 4.5 * arc(x) + (x - CX) * 0.03;
const lidLow = (x) => 13.6 + 2.5 * arc(x) + (x - CX) * 0.03;

function eyeDensity(x, y, look, open) {
  const top = lidTop(x), low = lidLow(x);
  if (Math.abs(x - CX) >= HALF || y <= top || y >= low) {
    const crease = Math.abs(x - CX) < HALF ? smooth(0, 1.5, y <= top ? top - y : y - low) : 1;
    return skin(x, y) * mix(0.12, 1, crease);
  }
  const lid = mix(low, top, open);
  if (y < lid) return lid - y < 0.42 ? 0.9 : 0.2 + 0.18 * (y - top) / (low - top + 0.01);
  const ix = CX + look.x * 5.2, iy = CY + look.y * 1.1;
  const r = Math.hypot(x - ix, y - iy), R = 4.2;
  const shade = smooth(0, 1.6, y - lid);
  if (Math.hypot(x - (ix - 1.25), y - (iy - 1.15)) < 0.62 * (look.spark ?? 1)) return 1;
  if (r < 1.75) return 0;
  if (r < R) {
    const turn = Math.atan2(y - iy, x - ix);
    const rays = 0.5 + 0.3 * Math.sin(turn * 13) + 0.2 * Math.sin(turn * 41 + r * 5);
    const ring = smooth(R, R - 0.7, r);
    return 2 + mix(0.1, 0.4 + 0.42 * rays * smooth(1.7, 3, r), ring) * mix(0.5, 1, shade);
  }
  const corner = smooth(HALF, HALF - 6, Math.abs(x - CX));
  return mix(0.18, 0.74, corner * shade);
}

/* data-eye="hero"  opens on arrival, follows you, and pulls you through the pupil as you scroll
   data-eye="end"   closes as you reach the bottom of the page */
function mountEye(canvas) {
  const cell = () => (innerWidth < 700 ? 7 : 10);
  const grid = new GlyphGrid(canvas, { cell: cell() });
  const end = canvas.dataset.eye === "end";
  const dive = canvas.closest("[data-dive]"), stage = dive?.firstElementChild, words = stage?.querySelector(".hero-text");
  const look = { x: 0, y: 0 }, aim = { x: 0, y: 0 }, origin = { x: 0, y: 0 };
  let open = calm.matches || end ? 1 : 0, lidAim = 1, depth = 0, seen = true, raf = 0, last = 0, peek = false;
  let lastPointer = 0, nextGlance = 0, nextBlink = 0, dirty = true, boxH = 0;

  const measure = () => { boxH = words && !calm.matches ? grid.h - words.offsetHeight : grid.h; dirty = true; };
  const readScroll = () => {
    if (dive && !calm.matches) {
      const run = dive.offsetHeight - stage.offsetHeight;
      const p = run > 0 ? clamp((parseFloat(getComputedStyle(stage).top) - dive.getBoundingClientRect().top) / run) : 0;
      if (p !== depth) {
        depth = p; dirty = true;
        document.documentElement.style.setProperty("--p", p.toFixed(4));
        stage.classList.toggle("under", p > 0.24);
        stage.classList.toggle("deep", p > 0.7);
      }
    }
    if (end && !calm.matches) {
      const left = document.documentElement.scrollHeight - innerHeight - scrollY;
      lidAim = clamp((left - 4) / (innerHeight * 0.32));
    }
  };
  const frame = () => {
    dirty = false;
    const z = smooth(0, 1, depth / 0.8);
    const base = Math.max(grid.w / 41, boxH / EYE_H);
    // Just enough zoom for the pupil to swallow the whole screen.
    const s = base * Math.pow(Math.hypot(grid.w, grid.h) * 0.6 / (1.75 * base), z);
    origin.x = grid.w / 2; origin.y = mix(boxH * 0.53, grid.h / 2, z);
    const still = 1 - smooth(0, 0.3, depth), gaze = { x: look.x * still, y: look.y * still, spark: 1 - smooth(0.15, 0.6, depth) };
    const veil = words ? 1 - smooth(0, 0.16, depth) : 0;
    const lids = mix(1, open, still);
    grid.draw((px, py) => {
      const d = eyeDensity(CX + (px - origin.x) / s, CY + (py - origin.y) / s, gaze, lids);
      if (!veil || py < boxH * 0.74) return d;
      const f = 1 - veil * smooth(boxH * 0.74, boxH, py);
      return d >= 2 ? 2 + (d - 2) * f : d * f;
    });
  };
  const tick = (now) => {
    raf = 0;
    if (!seen || document.hidden) return;
    const beats = clamp((now - (last || now)) / 16.7, 0, 12); last = now;
    const ease = (k) => 1 - Math.pow(1 - k, beats);
    readScroll();
    if (now - lastPointer > 3500 && now > nextGlance) {
      aim.x = (Math.random() * 2 - 1) * 0.8; aim.y = (Math.random() * 2 - 1) * 0.6;
      nextGlance = now + 1600 + Math.random() * 2600;
    }
    if (!end) {
      nextBlink ||= now + 4500;
      if (now > nextBlink) { lidAim = 0; nextBlink = now + 5000 + Math.random() * 5000; }
      if (lidAim === 0 && open < 0.06) lidAim = 1;
    } else if (peek) lidAim = Math.max(lidAim, 0.6);
    const dx = aim.x - look.x, dy = aim.y - look.y, dl = lidAim - open;
    if (dirty || Math.abs(dx) + Math.abs(dy) > 0.004 || Math.abs(dl) > 0.004) {
      look.x += dx * ease(0.14); look.y += dy * ease(0.14);
      open += dl * ease(end ? 0.16 : lidAim ? 0.11 : 0.42);
      frame();
    }
    raf = requestAnimationFrame(tick);
  };
  const wake = () => { last = 0; if (!raf && !calm.matches) raf = requestAnimationFrame(tick); };

  measure(); readScroll(); frame();
  if (!calm.matches) {
    addEventListener("pointermove", (e) => {
      const box = canvas.getBoundingClientRect();
      aim.x = clamp((e.clientX - box.left - origin.x) / (innerWidth * 0.42), -1, 1);
      aim.y = clamp((e.clientY - box.top - origin.y) / (innerHeight * 0.45), -1, 1);
      lastPointer = performance.now();
    }, { passive: true });
    if (end) document.querySelectorAll(".mail a, .mail button").forEach((el) => {
      ["pointerenter", "focus"].forEach((t) => el.addEventListener(t, () => { peek = true; }));
      ["pointerleave", "blur"].forEach((t) => el.addEventListener(t, () => { peek = false; }));
    });
    else canvas.addEventListener("click", () => { lidAim = 0; });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", wake);
    wake();
  }
  new ResizeObserver(() => { grid.cell = cell(); grid.resize(); measure(); frame(); }).observe(canvas);
}

/* ---------- Project figures ----------
   Drawn as greyscale on a 100 x 100 sheet, then read back as density. */
const g = (v) => `rgb(${v},${v},${v})`;
const line = (c, v, w, pts) => { c.strokeStyle = g(v); c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const disc = (c, v, x, y, r) => { c.fillStyle = g(v); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const ring = (c, v, w, x, y, r, a = 0, b = Math.PI * 2) => { c.strokeStyle = g(v); c.lineWidth = w; c.beginPath(); c.arc(x, y, r, a, b); c.stroke(); };
const bar = (c, v, x, y, w, h) => { c.fillStyle = g(v); c.fillRect(x, y, w, h); };

const FIGURES = {
  // Output feeding back into the model that produced it.
  loop(c) {
    ring(c, 190, 11, 50, 50, 33, -0.25, 4.1);
    ring(c, 90, 5, 50, 50, 19, 1.2, 5.9);
    c.fillStyle = g(255); c.beginPath(); c.moveTo(97, 47); c.lineTo(69, 47); c.lineTo(83, 26); c.fill();
    disc(c, 255, 50, 50, 8);
  },
  // One image, half of it reconstructed.
  halves(c) {
    bar(c, 70, 10, 16, 80, 68);
    disc(c, 255, 34, 38, 9);
    c.fillStyle = g(190); c.beginPath(); c.moveTo(10, 84); c.lineTo(34, 54); c.lineTo(50, 70); c.lineTo(50, 84); c.fill();
    for (let y = 16; y < 84; y += 8) for (let x = 50; x < 90; x += 8) bar(c, 30 + 225 * hash(x, y), x, y, 8, 8);
  },
  // A draft waiting for a signature.
  approve(c) {
    ring(c, 120, 6, 50, 50, 39);
    line(c, 255, 13, [[28, 52], [44, 68], [74, 34]]);
  },
  wait(c) {
    ring(c, 120, 6, 50, 50, 39);
    [30, 50, 70].forEach((x) => disc(c, 235, x, 50, 6.5));
  },
  reject(c) {
    ring(c, 120, 6, 50, 50, 39);
    line(c, 255, 12, [[34, 34], [66, 66]]); line(c, 255, 12, [[66, 34], [34, 66]]);
  },
  // Messy cells, one answer.
  table(c) {
    for (let r = 0; r < 6; r++) for (let k = 0; k < 5; k++) bar(c, 40 + 110 * hash(k + 3, r), 9 + k * 17, 10 + r * 14, 14, 10);
    bar(c, 255, 43, 52, 14, 10);
  },
  // Three kinds of message in one thread.
  chat(c) {
    c.fillStyle = g(110); c.beginPath(); c.roundRect(8, 14, 62, 34, 9); c.fill();
    c.fillStyle = g(235); c.beginPath(); c.roundRect(32, 55, 60, 31, 9); c.fill();
    [25, 39, 53].forEach((x) => disc(c, 255, x, 31, 5));
    [[42, 74, 6], [52, 68, 12], [62, 63, 17], [72, 70, 10]].forEach(([x, y, h]) => bar(c, 40, x, y, 6, h));
  },
  // A question walked across a knowledge graph.
  graph(c) {
    const p = [[12, 50], [36, 20], [38, 78], [62, 46], [90, 18], [88, 74], [64, 92], [62, 8]];
    [[0, 2], [1, 7], [7, 4], [2, 3], [2, 6], [6, 5], [3, 4]].forEach(([a, b]) => line(c, 75, 2.5, [p[a], p[b]]));
    line(c, 200, 4, [p[0], p[1], p[3], p[5]]);
    p.forEach(([x, y], i) => disc(c, [0, 1, 3, 5].includes(i) ? 255 : 120, x, y, [0, 5].includes(i) ? 9 : 6));
  },
  // Three faces of a 4×4 cube, with a pair of paths around it.
  orbit(c) {
    const strand = (offset, weight) => {
      c.beginPath();
      c.moveTo(12, 92 + offset);
      c.bezierCurveTo(-27, 61 + offset, 121, 29 + offset, 86, 7 + offset);
      c.strokeStyle = g(weight);
      c.lineWidth = 1.3;
      c.stroke();
    };
    [-4, 0, 4].forEach((offset) => strand(offset, offset ? 85 : 180));
    disc(c, 255, 6, 79, 3.5);
    disc(c, 230, 91, 20, 3.5);
    const face = (origin, u, v, tone) => {
      c.save();
      c.transform(u[0], u[1], v[0], v[1], origin[0], origin[1]);
      bar(c, 0, 0, 0, 40, 40);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        bar(c, tone + 34 * hash(i, j), 10 * i + 1.2, 10 * j + 1.2, 7.6, 7.6);
      }
      c.restore();
    };
    face([50, 9], [.84, .46], [-.84, .46], 215);
    face([16.4, 27.4], [.84, .46], [0, 1.04], 145);
    face([50, 45.8], [.84, -.46], [0, 1.04], 80);
  },
  // Face, aligned and measured.
  face(c) {
    c.fillStyle = g(105); c.beginPath(); c.ellipse(50, 50, 27, 36, 0, 0, 7); c.fill();
    disc(c, 255, 39, 43, 5); disc(c, 255, 61, 43, 5);
    line(c, 200, 3, [[50, 46], [47, 58], [52, 59]]);
    ring(c, 255, 4, 50, 60, 12, 0.5, 2.65);
    [[8, 8, 1, 1], [92, 8, -1, 1], [8, 92, 1, -1], [92, 92, -1, -1]].forEach(([x, y, a, b]) => line(c, 230, 5, [[x + 16 * a, y], [x, y], [x, y + 16 * b]]));
  },
  knight(c) {
    c.fillStyle = g(175); c.beginPath();
    c.moveTo(27, 86); c.lineTo(78, 86); c.bezierCurveTo(80, 60, 80, 24, 50, 16); c.lineTo(46, 5); c.lineTo(38, 17);
    c.bezierCurveTo(28, 24, 22, 38, 13, 50); c.bezierCurveTo(12, 58, 18, 64, 25, 61); c.lineTo(33, 55); c.lineTo(46, 53);
    c.bezierCurveTo(44, 66, 29, 70, 27, 86); c.fill();
    line(c, 255, 5, [[56, 20], [68, 34], [72, 54], [72, 80]]);
    disc(c, 0, 38, 33, 3.6); bar(c, 255, 20, 88, 64, 8);
  },
  // Positive, negative.
  mood(c) {
    ring(c, 245, 5, 28, 30, 23); disc(c, 255, 20, 25, 3.4); disc(c, 255, 36, 25, 3.4); ring(c, 255, 4.5, 28, 30, 12, 0.5, 2.65);
    ring(c, 120, 5, 72, 70, 23); disc(c, 170, 64, 65, 3.4); disc(c, 170, 80, 65, 3.4); ring(c, 170, 4.5, 72, 85, 12, 3.65, 5.78);
  },
};

const SHEET = 100;
const sheets = {};
function sheet(name) {
  if (sheets[name]) return sheets[name];
  const c = Object.assign(document.createElement("canvas"), { width: SHEET, height: SHEET }).getContext("2d", { willReadFrequently: true });
  c.lineCap = c.lineJoin = "round";
  FIGURES[name](c);
  const px = c.getImageData(0, 0, SHEET, SHEET).data, out = new Float32Array(SHEET * SHEET);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4] / 255;
  return (sheets[name] = out);
}
function figureAt(name, u, v) {
  if (name === "eye") {
    const d = eyeDensity(CX + (u - 0.5) * 30, CY + 0.4 + (v - 0.5) * 30, { x: 0, y: 0 }, 1);
    const edge = smooth(0.5, 0.34, Math.hypot(u - 0.5, (v - 0.5) * 1.5));
    return d >= 2 ? d : d * edge;
  }
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return 0;
  return sheet(name)[((v * SHEET) | 0) * SHEET + ((u * SHEET) | 0)];
}

function mountFigure(canvas, initial) {
  const grid = new GlyphGrid(canvas, { cell: +canvas.dataset.cell || 8, palette: canvas.dataset.on === "khaki" ? ON_KHAKI : ON_INK });
  let from = initial, to = initial, t = 1, raf = 0, began = 0;
  const frame = () => {
    const side = Math.min(grid.w, grid.h), ox = (grid.w - side) / 2, oy = (grid.h - side) / 2;
    grid.draw((px, py, c, r) => {
      const u = (px - ox) / side, v = (py - oy) / side;
      if (t >= 1) return figureAt(to, u, v);
      // Cells turn over one by one instead of fading together.
      const k = smooth(0, 0.4, t * 1.4 - hash(c, r));
      return mix(figureAt(from, u, v) % 2, figureAt(to, u, v) % 2, k);
    });
  };
  const step = (now) => { began ||= now; t = Math.min(1, (now - began) / 420); frame(); raf = t < 1 ? requestAnimationFrame(step) : 0; };
  new ResizeObserver(() => { grid.resize(); frame(); }).observe(canvas);
  frame();
  return (name) => {
    if (name === to) return;
    cancelAnimationFrame(raf);
    from = to; to = name; began = 0; t = calm.matches ? 1 : 0;
    if (t) frame(); else raf = requestAnimationFrame(step);
  };
}

/* ---------- Pages ---------- */
async function start() {
  document.documentElement.classList.toggle("moves", !calm.matches);
  try { await Promise.race([document.fonts.load('500 16px "JetBrains Mono"', RAMP), new Promise((r) => setTimeout(r, 1200))]); } catch {}
  document.querySelectorAll("canvas[data-eye]").forEach(mountEye);
  document.querySelectorAll("canvas[data-figure]").forEach((c) => {
    const show = mountFigure(c, c.dataset.figure);
    c.show = show;
    if (c.id !== "index-figure") return;

    // Work index: the figure follows whichever project you are on.
    const rows = [...document.querySelectorAll("[data-shape]")];
    const pick = (row) => {
      rows.forEach((r) => r.toggleAttribute("data-current", r === row));
      show(row ? row.dataset.shape : "eye");
    };
    rows.forEach((row) => {
      row.addEventListener("pointerenter", () => pick(row));
      row.addEventListener("focusin", () => pick(row));
    });
    const io = new IntersectionObserver((es) => { const hit = es.find((e) => e.isIntersecting); if (hit) pick(hit.target); }, { rootMargin: "-38% 0px -58% 0px" });
    rows.forEach((row) => io.observe(row));
  });
  if (typeof startHome === "function") startHome();
}
addEventListener("DOMContentLoaded", start);

document.querySelectorAll("[data-copy]").forEach((btn) => {
  btn.hidden = !navigator.clipboard;
  btn.addEventListener("click", async () => {
    const label = btn.textContent;
    try { await navigator.clipboard.writeText(btn.dataset.copy); btn.textContent = "Copied"; }
    catch { btn.textContent = "Couldn't copy"; }
    setTimeout(() => { btn.textContent = label; }, 1800);
  });
});

console.log("%cIf you gaze long into an abyss, the abyss also gazes into you.", "color:#C3C88C;font:14px monospace");
