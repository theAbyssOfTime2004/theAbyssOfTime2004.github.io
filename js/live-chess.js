/* A game being played right now, read straight from Lichess TV.
   Each piece is built from its own letter in chess notation: a knight is made of N, a queen of Q. */

const MEN = {
  P(c) { disc(c, 255, 50, 32, 18); poly(c, [[38, 40], [62, 40], [72, 78], [28, 78]]); bar(c, 255, 20, 76, 60, 14); },
  R(c) { [24, 43, 62].forEach((x) => bar(c, 255, x, 14, 14, 16)); bar(c, 255, 24, 28, 52, 10); bar(c, 255, 28, 38, 44, 40); bar(c, 255, 20, 76, 60, 14); },
  B(c) { disc(c, 255, 50, 10, 8); c.beginPath(); c.ellipse(50, 42, 24, 27, 0, 0, 7); c.fill(); bar(c, 255, 36, 62, 28, 16); bar(c, 255, 22, 76, 56, 14); line(c, 0, 5, [[52, 42], [66, 26]]); },
  Q(c) { [[14, 26], [38, 16], [62, 16], [86, 26]].forEach(([x, y]) => disc(c, 255, x, y, 7)); poly(c, [[14, 28], [30, 48], [38, 18], [50, 46], [62, 18], [70, 48], [86, 28], [74, 74], [26, 74]]); bar(c, 255, 22, 76, 56, 14); },
  K(c) { bar(c, 255, 45, 6, 10, 28); bar(c, 255, 36, 12, 28, 9); poly(c, [[50, 34], [70, 32], [84, 44], [72, 74], [28, 74], [16, 44], [30, 32]]); bar(c, 255, 22, 76, 56, 14); },
  N(c) { c.fillStyle = g(255); c.beginPath(); c.moveTo(28, 78); c.bezierCurveTo(30, 64, 46, 62, 46, 50); c.lineTo(30, 56); c.lineTo(16, 48); c.bezierCurveTo(22, 34, 30, 24, 40, 20); c.lineTo(44, 8); c.lineTo(52, 17); c.bezierCurveTo(78, 24, 80, 54, 76, 78); c.fill(); disc(c, 0, 38, 34, 4); bar(c, 255, 20, 78, 62, 12); },
};
function poly(c, pts) { c.fillStyle = g(255); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); }

const ACROSS = 13, DOWN = 9; // characters per square
const TONES = { dark: "#6A5A82", light: "#43365A", square: "#3E3150", white: "#FAF9F6", black: "#C9A8E8", moved: "#C3C88C" };

// Which characters of a square belong to each piece.
const stencils = {};
function stencil(kind) {
  if (stencils[kind]) return stencils[kind];
  const c = Object.assign(document.createElement("canvas"), { width: 100, height: 100 }).getContext("2d", { willReadFrequently: true });
  c.lineCap = "round"; c.fillStyle = "#fff";
  c.translate(50, 53); c.scale(1.14, 1.04); c.translate(-50, -50); MEN[kind](c);
  const px = c.getImageData(0, 0, 100, 100).data, w = 100 / ACROSS, h = 100 / DOWN;
  return (stencils[kind] = Array.from({ length: ACROSS * DOWN }, (_, i) => {
    let sum = 0, n = 0;
    for (let y = Math.floor((i / ACROSS | 0) * h); y < ((i / ACROSS | 0) + 1) * h; y += 2)
      for (let x = Math.floor((i % ACROSS) * w); x < (i % ACROSS + 1) * w; x += 2) { sum += px[((y | 0) * 100 + (x | 0)) * 4]; n++; }
    return sum / n > 96;
  }));
}

const readBoard = (fen) => fen.split(" ")[0].split("/").flatMap((row) => [...row].flatMap((ch) => (ch > "0" && ch < "9" ? Array(+ch).fill("") : ch)));
const squareAt = (name) => (8 - name[1]) * 8 + (name.charCodeAt(0) - 97);
const asClock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Shown until the feed answers, and whenever it cannot: the final position of a very famous game.
const OPERA = {
  id: null, orientation: "white", fen: "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b - - 1 17", moved: ["d1", "d8"],
  players: { white: "Paul Morphy", black: "Duke of Brunswick and Count Isouard" },
};

function liveChess(box) {
  const canvas = box.querySelector("canvas"), ctx = canvas.getContext("2d");
  const note = box.querySelector("[data-note]"), toggle = box.querySelector("[data-toggle]");
  const rows = { top: box.querySelector("[data-top]"), bottom: box.querySelector("[data-bottom]") };
  let game = structuredClone(OPERA), shown = readBoard(game.fen), before = shown, turned = 1, raf = 0, began = 0;
  let clocks = null, clockAt = 0, on = !calm.matches, visible = false, stop = null, retry = 0, live = false;

  /* Drawing */
  const paint = () => {
    const size = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(size * dpr)) canvas.width = canvas.height = Math.round(size * dpr);
    const cw = canvas.width / (8 * ACROSS), ch = canvas.height / (8 * DOWN);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = `700 ${ch * 1.02}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const moved = (game.moved || []).map(squareAt), flip = game.orientation === "black";
    for (let v = 0; v < 64; v++) {
      const sq = flip ? 63 - v : v, col = v % 8, row = v >> 3, hit = moved.includes(sq), pale = (col + row) % 2 === 0; // h1 is a light square
      const floor = hit ? TONES.moved : pale ? TONES.dark : TONES.light;
      if (hit || pale) { ctx.globalAlpha = hit ? 0.26 : 1; ctx.fillStyle = hit ? TONES.moved : TONES.square; ctx.fillRect(col * ACROSS * cw, row * DOWN * ch, ACROSS * cw, DOWN * ch); }
      ctx.globalAlpha = 1;
      for (let i = 0; i < ACROSS * DOWN; i++) {
        const x = col * ACROSS + (i % ACROSS), y = row * DOWN + (i / ACROSS | 0);
        const man = (hash(x, y) < turned ? shown : before)[sq];
        const solid = man && stencil(man.toUpperCase())[i];
        if (!solid && (x + y) % 2) continue;
        ctx.fillStyle = solid ? (man === man.toUpperCase() ? TONES.white : TONES.black) : floor;
        ctx.fillText(solid ? man.toUpperCase() : "·", (x + 0.5) * cw, (y + 0.54) * ch);
      }
    }
  };
  const turn = (now) => { began ||= now; turned = Math.min(1, (now - began) / 260); paint(); raf = turned < 1 ? requestAnimationFrame(turn) : 0; };
  const show = (fen) => {
    before = shown; shown = readBoard(fen); cancelAnimationFrame(raf); began = 0;
    if (calm.matches) { turned = 1; paint(); } else { turned = 0; raf = requestAnimationFrame(turn); }
  };

  /* Names and clocks */
  const names = () => {
    const bottom = game.orientation, top = bottom === "white" ? "black" : "white";
    [["top", top], ["bottom", bottom]].forEach(([place, side]) => {
      rows[place].dataset.side = side;
      rows[place].querySelector("b").textContent = game.players[side];
    });
  };
  const tickClocks = () => {
    const toMove = game.fen.split(" ")[1] === "b" ? "black" : "white";
    Object.values(rows).forEach((row) => {
      const side = row.dataset.side, spent = side === toMove && live ? (performance.now() - clockAt) / 1000 : 0;
      row.querySelector("time").textContent = clocks ? asClock(Math.max(0, clocks[side] - spent)) : "";
    });
  };
  const caption = (text, id) => {
    note.textContent = text;
    if (id) { const a = document.createElement("a"); a.href = `https://lichess.org/${id}`; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Watch it on Lichess"; note.append(" ", a, "."); }
    toggle.textContent = on ? "Pause" : "Watch live";
  };

  /* Feed */
  const heard = ({ t, d }) => {
    if (t === "featured") {
      const name = (p) => [p?.user?.title, p?.user?.name ?? "Anonymous", p?.rating && `(${p.rating})`].filter(Boolean).join(" ");
      const side = (color) => d.players.find((p) => p.color === color);
      game = { id: /^\w{8,12}$/.test(d.id) ? d.id : null, orientation: d.orientation, fen: d.fen, moved: null, players: { white: name(side("white")), black: name(side("black")) } };
      clocks = d.players[0].seconds ? { white: side("white").seconds, black: side("black").seconds } : null;
      names(); caption("Being played right now. This is the live feed the pipeline was built to collect.", game.id);
    } else if (t === "fen") {
      game.fen = d.fen; game.moved = d.lm ? [d.lm.slice(0, 2), d.lm.slice(2, 4)] : null;
      clocks = { white: d.wc, black: d.bc };
    } else return;
    live = true; clockAt = performance.now(); show(game.fen); tickClocks();
  };
  const connect = async () => {
    if (stop || !on || !visible || document.hidden) return;
    const ctl = (stop = new AbortController());
    let wait = 8000;
    try {
      const res = await fetch("https://lichess.org/api/tv/feed", { signal: ctl.signal });
      if (!res.ok) { wait = res.status === 429 ? 65000 : 15000; throw new Error(res.status); }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (let rest = ""; ;) {
        const { value, done } = await reader.read();
        if (done) break;
        const parts = (rest + value).split("\n"); rest = parts.pop();
        parts.filter(Boolean).forEach((p) => heard(JSON.parse(p)));
      }
    } catch { /* handled below: a pause, a lost connection and a refusal all end up here */ }
    if (stop === ctl) stop = null;
    if (ctl.signal.aborted) return;
    live = false;
    if (!game.id) caption("Lichess isn’t answering, so here is Morphy’s Opera Game from 1858 instead.");
    clearTimeout(retry); retry = setTimeout(connect, wait);
  };
  const hang = () => { clearTimeout(retry); stop?.abort(); stop = null; live = false; };

  names(); paint();
  caption(on ? "Finding a game…" : "Morphy’s Opera Game, 1858. You can switch to a game being played right now.");
  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    on = !on;
    if (on) { caption("Finding a game…"); connect(); }
    else { hang(); caption(game.id ? "Paused." : "Morphy’s Opera Game, 1858.", game.id); }
  });
  setInterval(() => { if (live && visible) tickClocks(); }, 500);
  // Only listen while someone is looking.
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? connect() : hang(); }, { rootMargin: "120px" }).observe(box);
  document.addEventListener("visibilitychange", () => (document.hidden ? hang() : connect()));
  new ResizeObserver(paint).observe(canvas);
}
