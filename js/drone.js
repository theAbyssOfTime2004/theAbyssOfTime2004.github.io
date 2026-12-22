/* The sound of being small in front of something very large.
   All synthesised here. At the surface there is one thin note, far away. Falling uncovers what it
   was the top of: strings, then voices, then the ground. Each line swells and recedes at its own
   pace, like people breathing at different times. At the bottom it all opens and turns to major. */

const hz = (note) => 440 * 2 ** ((note - 69) / 12);
// Everything stands on the same D. Open fifth, then colours that never quite settle, until HOME.
const HOME = [38, 45, 50, 57, 66, 74];
const CHORDS = [
  [38, 45, 50, 57, 62, 69],
  [38, 46, 53, 57, 62, 69],
  [38, 43, 50, 59, 62, 71],
  [38, 45, 53, 60, 64, 69],
  HOME,
];

function buildDrone(ctx, out) {
  const born = ctx.currentTime;
  const gain = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
  const filter = (type, frequency, Q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = frequency; n.Q.value = Q; if (to) n.connect(to); return n; };
  const pan = (v, to) => { const n = ctx.createStereoPanner(); n.pan.value = v; n.connect(to); return n; };
  const osc = (type, frequency, to, cents = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.detune.value = cents; o.connect(to); o.start(born); return o; };
  const lfo = (rate, amount, param) => osc("sine", rate, gain(amount, param));
  const glide = (param, value, ease) => param.setTargetAtTime(value, ctx.currentTime, ease);

  /* A space too big to see the walls of: the first reflection takes a while to come back */
  const seconds = 10, length = Math.floor(ctx.sampleRate * seconds), room = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = room.getChannelData(ch), first = Math.floor(ctx.sampleRate * 0.075);
    for (let i = first, held = 0; i < length; i++) {
      const t = i / length;
      held += (Math.random() * 2 - 1 - held) * (0.6 - 0.52 * Math.sqrt(t));
      data[i] = held * Math.min(1, (i - first) / (ctx.sampleRate * 0.12)) * (1 - t) ** 2.2;
    }
  }
  const hall = ctx.createConvolver(); hall.buffer = room;
  const hallLevel = gain(0.8, out); hall.connect(hallLevel);

  /* The strings: four players to a note, none of them quite together, on tape that has started to wear */
  const wall = filter("lowpass", 500, 0.5), wall2 = filter("lowpass", 700, 0.4), press = gain(1), warm = ctx.createWaveShaper();
  warm.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.2) / Math.tanh(1.2)); warm.oversample = "2x";
  wall.connect(wall2); wall2.connect(press); press.connect(warm);
  const near = gain(0.5, out); warm.connect(near); warm.connect(gain(0.6, hall));

  /* The same lines sung: four resonances of an open "ah" */
  const choir = gain(0.1);
  const vowel = [[610, 6, 1], [1040, 8, 0.7], [2500, 10, 0.3], [3300, 12, 0.14]].map(([f, q, v]) => filter("bandpass", f, q, gain(v, choir)));
  choir.connect(gain(0.5, out)); choir.connect(gain(1.2, hall));

  const wear = gain(1); // shared pitch drift, in cents
  osc("sine", 0.23, gain(4, wear)); osc("sine", 0.71, gain(1.6, wear));
  const voices = CHORDS[0].map((note, i) => {
    const level = gain(0), bow = gain(0.62, level);
    [-0.5, 0.5].forEach((side) => {
      const p = pan(side * (0.25 + i * 0.14), wall); level.connect(p); vowel.forEach((b) => p.connect(b));
    });
    lfo([0.043, 0.061, 0.052, 0.079, 0.067, 0.091][i], 0.34, bow.gain); // breathing in and out
    const saws = [-11, -4, 4, 10].map((cents, k) => {
      const o = osc("sawtooth", hz(note), bow, cents);
      wear.connect(o.detune); if (i > 1) lfo(4.6 + k * 0.37 + i * 0.11, 4.5, o.detune); // vibrato, everyone's own
      return o;
    });
    return { level, saws };
  });

  /* The ground under it, felt more than heard */
  const ground = gain(0, out), low = osc("sine", hz(26), ground), low2 = osc("triangle", hz(38), gain(0.55, ground));
  lfo(0.041, 0.02, ground.gain);

  /* The one thin note at the surface */
  const thread = gain(0.024), t1 = osc("sine", hz(81), thread), t2 = osc("sine", hz(81), thread, 5);
  thread.connect(gain(0.35, out)); thread.connect(gain(1.4, hall)); lfo(0.07, 0.011, thread.gain);

  /* An endless slide: eight octaves fading in at one end and out at the other, so it falls (or climbs) forever */
  const slide = gain(0.0); slide.connect(gain(0.3, out)); slide.connect(gain(0.9, hall));
  const rungs = Array.from({ length: 8 }, () => { const a = gain(0, slide); return { a, o: osc("triangle", 60, a) }; });
  let place = 0;

  /* Air */
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate), h = hiss.getChannelData(0);
  for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  const air = ctx.createBufferSource(); air.buffer = hiss; air.loop = true;
  const airTone = filter("bandpass", 420, 0.8), airLevel = gain(0.03);
  lfo(0.037, 240, airTone.frequency); air.connect(airTone); airTone.connect(airLevel); airLevel.connect(gain(0.5, out)); airLevel.connect(hall); air.start(born);

  let step = 0, p = 0;
  const setChord = (chord, spread, ease) => voices.forEach(({ saws }, i) => saws.forEach((o) => o.frequency.setTargetAtTime(hz(chord[i]), ctx.currentTime + i * spread, ease)));
  return {
    // 0 at the surface, 1 at the bottom.
    depth(to, ease = 0.6) {
      p = to;
      voices.forEach(({ level }, i) => {
        const top = i / 5; // the highest is always there, the rest are uncovered from the top down
        glide(level.gain, 0.04 * top + 0.072 * smooth((1 - top) * 0.62, (1 - top) * 0.62 + 0.34, p), ease);
      });
      glide(wall.frequency, 520 * 5.2 ** p, ease); glide(wall2.frequency, 760 * 5 ** p, ease);
      glide(press.gain, 0.9 + 0.35 * p, ease);
      glide(near.gain, 0.1 + 0.3 * p, ease); // far away, then all around
      glide(choir.gain, 0.3 + 0.95 * smooth(0.25, 1, p), ease);
      glide(ground.gain, 0.2 * smooth(0.45, 1, p), ease);
      glide(thread.gain, 0.024 * (1 - 0.85 * p), ease);
      glide(airLevel.gain, 0.018 + 0.05 * Math.sin(Math.PI * p) ** 2, ease);
      glide(slide.gain, 0.022 * smooth(0.05, 0.4, p), ease);
    },
    // Call often. Falls while you fall, turns and rises once you have landed.
    drift(dt) {
      place += dt * (p > 0.8 ? 0.028 : -0.045);
      rungs.forEach(({ o, a }, i) => {
        const x = (((i + place) % 8) + 8) % 8, edge = x < 0.12 || x > 7.88;
        glide(a.gain, edge ? 0 : Math.exp(-(((x - 3.6) / 1.7) ** 2)), edge ? 0.02 : 0.12);
        if (edge) o.frequency.setValueAtTime(hz(26) * 2 ** x, ctx.currentTime + 0.08); else glide(o.frequency, hz(26) * 2 ** x, 0.08);
      });
    },
    nextChord() { step = (step + 1) % CHORDS.length; setChord(CHORDS[step], 0.9, 1.6); },
    // The bottom of the pupil: everything finds its place together.
    arrive() { step = CHORDS.length - 1; setChord(HOME, 0.35, 1.0); },
  };
}

function soundButton(button) {
  const bars = [...button.querySelectorAll("i")];
  let ctx, master, meter, drone, on = false, timers = [], landed = false, chordAt = 0, tickAt = 0, raf = 0;

  const start = () => {
    ctx = new AudioContext();
    const guard = ctx.createDynamicsCompressor(); guard.threshold.value = -16; guard.ratio.value = 4; guard.attack.value = 0.02; guard.release.value = 0.4;
    master = ctx.createGain(); master.gain.value = 0;
    meter = ctx.createAnalyser(); meter.fftSize = 256; meter.smoothingTimeConstant = 0.82;
    master.connect(guard); guard.connect(meter); meter.connect(ctx.destination);
    drone = buildDrone(ctx, master);
  };
  const follow = () => {
    const fallen = parseFloat(document.documentElement.style.getPropertyValue("--p")) || 0;
    const dive = document.querySelector("[data-dive]");
    // Past the pupil it steps back, so the work can be read.
    const past = clamp(-(dive.getBoundingClientRect().bottom - innerHeight) / (innerHeight * 3));
    drone.depth(fallen * (1 - 0.62 * past));
    const now = ctx.currentTime;
    drone.drift(Math.min(0.5, now - tickAt)); tickAt = now;
    if (fallen > 0.78 && !landed) { landed = true; drone.arrive(); chordAt = now + 20; }
    if (fallen < 0.5) landed = false;
    if (now > chordAt) { if (chordAt) drone.nextChord(); chordAt = now + 17; }
    // And it goes quiet as the last eye closes.
    const left = document.documentElement.scrollHeight - innerHeight - scrollY;
    master.gain.setTargetAtTime(0.4 * mix(0.12, 1, clamp(left / (innerHeight * 0.5))), ctx.currentTime, 0.9);
  };
  const dance = () => {
    const data = new Uint8Array(meter.frequencyBinCount); meter.getByteFrequencyData(data);
    bars.forEach((bar, i) => { bar.style.transform = `scaleY(${0.14 + 0.86 * (data[1 + i * 2] / 255) ** 1.6})`; });
    raf = requestAnimationFrame(dance);
  };
  const sleep = (after) => {
    timers.forEach(clearInterval); timers = []; cancelAnimationFrame(raf);
    bars.forEach((bar) => { bar.style.transform = ""; });
    master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, after / 4000);
    timers.push(setTimeout(() => ctx.suspend(), after));
  };
  const play = async () => {
    if (!ctx) start();
    timers.forEach(clearInterval); await ctx.resume();
    if (!on || document.hidden) return;
    follow();
    timers = [setInterval(follow, 90)];
    if (!calm.matches) dance();
  };
  button.hidden = !window.AudioContext;
  button.addEventListener("click", () => {
    on = !on;
    button.setAttribute("aria-pressed", on);
    on ? play() : sleep(900);
  });
  document.addEventListener("visibilitychange", () => { if (on) document.hidden ? sleep(500) : play(); });
}
