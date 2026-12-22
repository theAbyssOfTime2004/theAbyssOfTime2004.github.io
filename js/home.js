/* Scenes that only exist on the home page. Uses the glyph engine in abyss.js. */

/* ---------- Lichess: one line of chess per minute ---------- */
const GAMES = "1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8# 1-0 "
  + "1.e4 e5 2.f4 exf4 3.Bc4 Qh4+ 4.Kf1 b5 5.Bxb5 Nf6 6.Nf3 Qh6 7.d3 Nh5 8.Nh4 Qg5 9.Nf5 c6 10.g4 Nf6 11.Rg1 cxb5 12.h4 Qg6 13.h5 Qg5 14.Qf3 Ng8 15.Bxf4 Qf6 16.Nc3 Bc5 17.Nd5 Qxb2 18.Bd6 Bxg1 19.e5 Qxa1+ 20.Ke2 Na6 21.Nxg7+ Kd8 22.Qf6+ Nxf6 23.Be7# 1-0 ";

function writeMinutes(box) {
  const moves = GAMES.trim().split(" "), reel = [...moves, ...moves, ...moves];
  box.append(...Array.from({ length: +box.dataset.minutes }, (_, i) => {
    const row = document.createElement("span"), from = (i * 37) % moves.length; // 37: neighbouring rows never rhyme
    row.textContent = reel.slice(from, from + 40).join(" ");
    return row;
  }));
}

/* ---------- Shiki: nothing happens until you say so ---------- */
function approval(box) {
  const figure = box.querySelector("canvas"), status = box.querySelector("[data-status]");
  const ask = box.querySelector("[data-ask]"), again = box.querySelector("[data-again]");
  const set = (shape, text, done) => {
    figure.show?.(shape); status.textContent = text;
    ask.hidden = done; again.hidden = !done;
  };
  box.querySelector("[data-approve]").addEventListener("click", () => { set("approve", "Approved. Written to outbox/, because sending is still simulated.", true); again.focus(); });
  box.querySelector("[data-reject]").addEventListener("click", () => { set("reject", "Rejected. The email was never sent.", true); again.focus(); });
  again.addEventListener("click", () => { set("wait", "pending_approval", false); box.querySelector("[data-approve]").focus(); });
}

/* ---------- Sisyphus: you push by scrolling, gravity does the rest ---------- */
function boulder(scene) {
  const rock = scene.querySelector("canvas"), hill = scene.querySelector(".hill");
  const grid = new GlyphGrid(rock, { cell: 7 });
  let at = 0.06, speed = 0, last = 0, lastPush = 0, lastY = scrollY, raf = 0, seen = false;

  const paint = () => grid.draw((x, y, c, r) => {
    const u = x / grid.w * 2 - 1, v = y / grid.h * 2 - 1, q = Math.hypot(u, v);
    if (q > 0.9) return 0;
    const crack = Math.abs(Math.sin(u * 3.1 + v * 1.7) - v * 0.9) < 0.09 || Math.abs(u * 0.6 - v + 0.35 * Math.sin(v * 5)) < 0.05;
    return crack ? 0.05 : 0.3 + 0.55 * (1 - q) + 0.25 * hash(c >> 1, r >> 1);
  });
  const place = () => {
    const w = scene.clientWidth, rise = hill.clientHeight, R = rock.clientWidth / 2;
    const tilt = Math.atan2(rise, w), from = R * 1.1, to = w - R * 1.5;
    const x = mix(from, to, at), ground = scene.clientHeight - rise * (x / w);
    const cx = x - Math.sin(tilt) * R, cy = ground - Math.cos(tilt) * R;
    rock.style.transform = `translate(${cx - R}px, ${cy - R}px) rotate(${(x - from) / R}rad)`;
  };
  const tick = (now) => {
    raf = 0;
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (now - lastPush > 180 || at >= 0.97) speed += 0.55 * dt; // it always slips before the top
    at = Math.max(0.06, at - speed * dt);
    if (at === 0.06) speed = 0;
    place();
    if (seen && at > 0.06) raf = requestAnimationFrame(tick); else last = 0;
  };
  const push = (amount) => {
    if (at < 0.97) { at = Math.min(0.97, at + amount); speed = 0; lastPush = performance.now(); }
    if (!raf) raf = requestAnimationFrame(tick);
  };

  paint();
  if (calm.matches) at = 0.45;
  place();
  new ResizeObserver(() => { grid.resize(); paint(); place(); }).observe(scene);
  if (calm.matches) return;
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; lastY = scrollY; }, { threshold: 0.15 }).observe(scene);
  addEventListener("scroll", () => {
    const dy = scrollY - lastY; lastY = scrollY;
    if (seen && dy > 0) push(dy / (innerHeight * 0.85));
  }, { passive: true });
  rock.addEventListener("pointerdown", () => push(0.22));
}

function startHome() {
  document.querySelectorAll("[data-sound]").forEach(soundButton);
  document.querySelectorAll("[data-live]").forEach(liveChess);
  document.querySelectorAll("[data-approval]").forEach(approval);
  document.querySelectorAll("[data-boulder]").forEach(boulder);
}
document.querySelectorAll("[data-minutes]").forEach(writeMinutes);
