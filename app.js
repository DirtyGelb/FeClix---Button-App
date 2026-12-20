'use strict';
// FeClix – ein roter Knopf, der Klicks zählt (0–9999, danach wieder 0).

const KEY = 'feclix.count';
const MUTE_KEY = 'feclix.muted';
const MAX = 10000; // nach 9999 kommt 0

const btn = document.getElementById('btn');
const cap = document.getElementById('cap');
const rings = document.getElementById('rings');
const digitsEl = document.getElementById('digits');
const counterEl = document.getElementById('face');
const live = document.getElementById('count');
const muteBtn = document.getElementById('mute');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Speichern ----------
function load() {
  const n = parseInt(localStorage.getItem(KEY), 10);
  return Number.isFinite(n) && n >= 0 ? n % MAX : 0;
}
function save(n) {
  try { localStorage.setItem(KEY, String(n)); } catch (e) { /* Speicher voll/gesperrt */ }
}
let count = load();
let muted = localStorage.getItem(MUTE_KEY) === '1';
// Browser bitten, die Daten dauerhaft zu behalten (nicht automatisch löschen)
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- Zähler-Anzeige (rollende Ziffern) ----------
const reels = [];
for (let i = 0; i < 4; i++) {
  const slot = document.createElement('span');
  slot.className = 'slot';
  const reel = document.createElement('span');
  reel.className = 'reel';
  for (let d = 0; d <= 9; d++) {
    const s = document.createElement('span');
    s.textContent = d;
    reel.appendChild(s);
  }
  slot.appendChild(reel);
  digitsEl.appendChild(slot);
  reels.push({ slot, reel });
}
function render(n, animate) {
  const str = String(n).padStart(4, '0');
  const firstSig = n === 0 ? 3 : 4 - String(n).length;
  reels.forEach(({ slot, reel }, i) => {
    if (!animate) reel.style.transition = 'none';
    reel.style.transform = `translateY(${-Number(str[i])}em)`;
    slot.classList.toggle('lead', i < firstSig);
    if (!animate) { reel.offsetHeight; reel.style.transition = ''; }
  });
  live.textContent = `${n} Klicks`;
}
render(count, false);

// ---------- Ton (wird live erzeugt, keine Audiodateien nötig) ----------
const SOUND_KEY = 'feclix.sound';
let ctx = null, master = null, lastBus = null;
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
function noiseBuffer() {
  if (noiseBuffer.b) return noiseBuffer.b;
  const len = Math.floor(ctx.sampleRate * 2);
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuffer.b = b);
}
const rnd = (a, b) => a + Math.random() * (b - a);
// Ton mit Tonhöhen-Gleiten und abklingender Lautstärke
function tone(out, t, type, f0, f1, dur, vol, attack = 0.004) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t); o.stop(t + dur + 0.02);
  return o;
}
// kurzes Rauschen durch einen Filter (Klicken, Zischen)
function noise(out, t, dur, vol, type, freq, q = 1.4, freqEnd) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuffer();
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random()); s.stop(t + dur + 0.02);
  return g;
}
const click = (out, t, freq, vol) => noise(out, t, 0.025, vol, 'bandpass', freq);

// Wasserbläschen: jedes klingt kurz nach und rutscht beim Platzen etwas höher,
// große Blasen sind tief und länger, kleine hoch und kurz
function bubbles(out, t, dur, rate, fLo, fHi, vol) {
  const sr = ctx.sampleRate, n = Math.ceil(sr * (dur + 0.1));
  const b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  const count = Math.round(rate * dur);
  for (let k = 0; k < count; k++) {
    const start = Math.floor(Math.pow(Math.random(), 1.4) * dur * sr); // am Anfang dichter
    const f0 = fLo * Math.pow(fHi / fLo, Math.random());
    const tau = 0.003 + 3.2 / f0;
    const amp = vol * rnd(0.25, 1) * Math.pow(500 / f0, 0.35);
    const rise = rnd(0.3, 0.9), len = Math.min(n - start, Math.floor(tau * 5 * sr));
    let ph = 0;
    for (let i = 0; i < len; i++) {
      const tt = i / sr;
      ph += 2 * Math.PI * f0 * (1 + rise * tt / (tau * 5)) / sr;
      d[start + i] += amp * Math.sin(ph) * Math.exp(-tt / tau) * Math.min(1, i / 24);
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = b; src.connect(out); src.start(t);
}
// Matsch: Rauschen mit unruhig wanderndem, resonantem Filter und zitternder Lautstärke
function squish(out, t, dur, vol, v) {
  const N = 40, cut = new Float32Array(N), amp = new Float32Array(N);
  let c = 600;
  for (let i = 0; i < N; i++) {
    c = Math.min(1500, Math.max(260, c * rnd(0.75, 1.3)));
    cut[i] = c * v;
    const x = i / (N - 1), env = Math.min(1, x * 8) * Math.pow(1 - x, 1.3);
    amp[i] = Math.max(0.0001, vol * env * rnd(0.35, 1));
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuffer();
  f.type = 'lowpass'; f.Q.value = 7;
  f.frequency.setValueCurveAtTime(cut, t, dur);
  g.gain.setValueCurveAtTime(amp, t, dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random()); s.stop(t + dur + 0.02);
}

const SOUNDS = [
  { id: 'standard', name: 'Standard', emoji: '🔴', play(out, t, v) {
      click(out, t, 3200 * v, 0.35);                     // mechanisches Klicken
      tone(out, t, 'sine', 170 * v, 52, 0.32, 0.9);       // tiefes, weiches "Thock"
      tone(out, t, 'triangle', 340 * v, 160, 0.09, 0.18); // Körper
      click(out, t + 0.52, 4200 * v, 0.12);               // leises "Tock" beim Zurückfedern
      tone(out, t + 0.52, 'sine', 440 * v, 300, 0.12, 0.16);
  } },
  { id: 'schwamm', name: 'Nasser Schwamm', emoji: '🧽', mono: true, play(out, t, v) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3800; lp.connect(out);
      // Drücken: nasser Aufprall, Matschen und ganz viele platzende Bläschen
      noise(lp, t, 0.07, 0.7, 'lowpass', 650, 1.5, 250);
      tone(lp, t, 'sine', 150 * v, 55, 0.12, 0.55);
      squish(lp, t, 0.5, 0.9, v);
      bubbles(lp, t + 0.01, 0.45, 190, 220 * v, 1300 * v, 0.32);
      // Loslassen: Schwamm saugt sich schlürfend wieder voll
      noise(lp, t + 0.5, 0.22, 0.45, 'bandpass', 280, 6, 1500);
      squish(lp, t + 0.5, 0.3, 0.45, v * 1.2);
      bubbles(lp, t + 0.52, 0.3, 90, 380 * v, 1900 * v, 0.22);
  } },
  { id: 'kippschalter', name: 'Kippschalter', emoji: '🎚️', play(out, t, v) {
      click(out, t, 5500 * v, 1);                        // hartes Einrasten
      tone(out, t, 'square', 2300 * v, 1900, 0.02, 0.1, 0.001);
      tone(out, t, 'sine', 1250 * v, 950, 0.05, 0.35, 0.001);
      tone(out, t, 'sine', 190 * v, 90, 0.07, 0.8, 0.002); // Gehäuse
      click(out, t + 0.022, 3300 * v, 0.4);                // Nachfedern der Mechanik
  } },
  { id: 'feder', name: 'Metallfeder', emoji: '🌀', mono: true, play(out, t, v) {
      const dur = 1.5;
      const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(120 * v, t);
      o.frequency.exponentialRampToValueAtTime(92 * v, t + dur);
      bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.value = 1000;
      // schnelles Schwingen der Feder: Filter und Tonhöhe wabern, immer schwächer
      const lfo = ctx.createOscillator(), depth = ctx.createGain(), vib = ctx.createGain();
      lfo.frequency.setValueAtTime(17, t);
      lfo.frequency.linearRampToValueAtTime(13, t + dur);
      depth.gain.setValueAtTime(850, t);
      depth.gain.exponentialRampToValueAtTime(40, t + dur);
      vib.gain.setValueAtTime(14, t);
      vib.gain.exponentialRampToValueAtTime(1, t + dur);
      lfo.connect(depth).connect(bp.frequency);
      lfo.connect(vib).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(4.5, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(bp).connect(g).connect(out);
      o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  } },
  { id: 'nebelhorn', name: 'Schiffshorn', emoji: '🚢', mono: true, play(out, t, v) {
      // "Tuuut": zwei Töne als Akkord, blechig und hell genug für Handy-Lautsprecher
      const dur = 1.7, f = 147 * v;
      const lp = ctx.createBiquadFilter(), peak = ctx.createBiquadFilter(), g = ctx.createGain();
      lp.type = 'lowpass'; lp.Q.value = 0.8;
      lp.frequency.setValueAtTime(400, t);
      lp.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
      lp.frequency.setValueAtTime(2600, t + dur - 0.45);
      lp.frequency.exponentialRampToValueAtTime(500, t + dur);
      peak.type = 'peaking'; peak.frequency.value = 850; peak.Q.value = 1.1; peak.gain.value = 9; // blechige Klangfarbe
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3, t + 0.12);
      g.gain.setValueAtTime(0.3, t + dur - 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      lp.connect(peak).connect(g).connect(out);
      [[f, 'sawtooth', 0.5], [f * 1.006, 'sawtooth', 0.45], [f * 1.26, 'sawtooth', 0.32], [f / 2, 'square', 0.18]].forEach(([fr, type, vol]) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = type; og.gain.value = vol;
        o.frequency.setValueAtTime(fr * 0.9, t);
        o.frequency.exponentialRampToValueAtTime(fr, t + 0.15);   // Horn "zieht hoch"
        o.frequency.setValueAtTime(fr, t + dur - 0.35);
        o.frequency.exponentialRampToValueAtTime(fr * 0.95, t + dur);
        const vib = ctx.createOscillator(), vg = ctx.createGain();   // leichtes Flattern der Membran
        vib.frequency.value = 5.5; vg.gain.value = fr * 0.004;
        vib.connect(vg).connect(o.frequency);
        o.connect(og).connect(lp);
        o.start(t); o.stop(t + dur + 0.05); vib.start(t); vib.stop(t + dur + 0.05);
      });
      noise(out, t, 0.2, 0.06, 'bandpass', 1200, 0.8);   // Luftstoß
  } },
  { id: 'hupe', name: 'Spaßhupe', emoji: '📯', mono: true, play(out, t, v) {
      // "Tröt-tröt" wie die Gummiball-Hupe am Bobbycar
      [[0, 1, 0.2], [0.24, 0.94, 0.16]].forEach(([dt, k, dur]) => {
        const ti = t + dt, f = 430 * v * k;
        const bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.6;
        lp.type = 'lowpass'; lp.frequency.value = 3800;
        g.gain.setValueAtTime(0.0001, ti);
        g.gain.exponentialRampToValueAtTime(0.6, ti + 0.015);
        g.gain.setValueAtTime(0.5, ti + dur - 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, ti + dur);
        bp.connect(lp).connect(g).connect(out);
        [['square', 1], ['sawtooth', 2.01]].forEach(([type, m]) => {
          const o = ctx.createOscillator();
          o.type = type;
          o.frequency.setValueAtTime(f * m * 0.8, ti);
          o.frequency.exponentialRampToValueAtTime(f * m, ti + 0.04);
          o.frequency.exponentialRampToValueAtTime(f * m * 0.97, ti + dur);
          o.connect(bp); o.start(ti); o.stop(ti + dur + 0.02);
        });
        noise(out, ti, 0.05, 0.12, 'highpass', 2500);     // Luft aus dem Gummiball
      });
  } },
  { id: 'klingel', name: 'Türklingel', emoji: '🔔', mono: true, play(out, t, v) {
      const bell = (ti, f) => {
        [[1, 0.5, 2.2], [2, 0.16, 1.3], [3.01, 0.08, 0.9], [4.17, 0.05, 0.6]].forEach(([m, vol, d]) =>
          tone(out, ti, 'sine', f * m, f * m, d, vol, 0.002));
        noise(out, ti, 0.012, 0.15, 'highpass', 5000);   // Anschlag des Hämmerchens
      };
      bell(t, 659.25 * v);        // Ding
      bell(t + 0.55, 523.25 * v); // Dong
  } },
  { id: 'auto', name: 'Rennauto', emoji: '🏎️', mono: true, play(out, t, v) {
      const dur = 1.9, tp = t + 0.85, f = 155 * v;   // tp: Moment des Vorbeifahrens
      let dest = out;
      if (ctx.createStereoPanner) {                   // fährt von links nach rechts
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(-0.9, t);
        pan.pan.linearRampToValueAtTime(0.9, t + dur);
        pan.connect(out); dest = pan;
      }
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(3200, tp);
      lp.frequency.exponentialRampToValueAtTime(700, t + dur);
      g.gain.setValueAtTime(0.02, t);
      g.gain.exponentialRampToValueAtTime(0.85, tp);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      lp.connect(g).connect(dest);
      // Motor: Tonhöhe fällt beim Vorbeifahren (Doppler-Effekt)
      [['sawtooth', 1, 0.5], ['square', 2, 0.18], ['sawtooth', 0.5, 0.35]].forEach(([type, m, vol]) => {
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = type; og.gain.value = vol;
        o.frequency.setValueAtTime(f * m * 1.16, t);
        o.frequency.linearRampToValueAtTime(f * m * 1.2, tp - 0.12);
        o.frequency.exponentialRampToValueAtTime(f * m * 0.8, tp + 0.18);
        o.frequency.linearRampToValueAtTime(f * m * 0.76, t + dur);
        o.connect(og).connect(lp);
        o.start(t); o.stop(t + dur + 0.05);
      });
      const rough = ctx.createOscillator(), rg = ctx.createGain();  // Motor-Knattern
      rough.frequency.value = 38; rg.gain.value = 0.35;
      rough.connect(rg).connect(g.gain);
      rough.start(t); rough.stop(t + dur + 0.05);
      // Fahrtwind und Reifen
      const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain();
      s.buffer = noiseBuffer();
      bp.type = 'bandpass'; bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(1400, t);
      bp.frequency.exponentialRampToValueAtTime(600, t + dur);
      ng.gain.setValueAtTime(0.01, t);
      ng.gain.exponentialRampToValueAtTime(0.5, tp);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(bp).connect(ng).connect(dest);
      s.start(t); s.stop(t + dur + 0.05);
  } }
];
let soundId = localStorage.getItem(SOUND_KEY);
if (!SOUNDS.some(s => s.id === soundId)) soundId = 'standard';
const currentSound = () => SOUNDS.find(s => s.id === soundId);

function playSound(sound = currentSound(), force = false) {
  if ((muted && !force) || !audio() || ctx.state !== 'running') return false;
  const t = ctx.currentTime + 0.005;
  // lange Klänge brechen ab, wenn schnell wieder gedrückt wird, statt sich zu stapeln
  if (sound.mono && lastBus) lastBus.gain.setTargetAtTime(0, t, 0.03);
  const bus = ctx.createGain();
  bus.connect(master);
  if (sound.mono) lastBus = bus;
  const v = 1 + (Math.random() - 0.5) * 0.06; // leichte Variation, damit es nie gleich klingt
  sound.play(bus, t, v);
  setTimeout(() => { bus.disconnect(); if (lastBus === bus) lastBus = null; }, 4000);
  return true;
}
const playPress = () => playSound();
function playJackpot() {
  if (muted || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.35;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(master, t + i * 0.11, 'sine', f, f, 0.6, 0.22));
}

// ---------- Animation ----------
let capAnim = null;
function animatePress() {
  const from = getComputedStyle(cap).transform;
  // Oberseite steht 5 % über der Fassung; beim Drücken fährt sie bündig hinein
  const fromT = from && from !== 'none' ? from : 'translateY(-5%)';
  if (capAnim) capAnim.cancel();
  const slow = reduceMotion.matches ? 0.5 : 1;
  capAnim = cap.animate([
    { transform: fromT, filter: 'brightness(1)', easing: 'cubic-bezier(.3,.7,.4,1)' },
    { transform: 'translateY(0) scale(.985)', filter: 'brightness(.86)', offset: .13, easing: 'linear' },
    { transform: 'translateY(0) scale(.985)', filter: 'brightness(.86)', offset: .3, easing: 'cubic-bezier(.25,.1,.3,1)' },
    { transform: 'translateY(-6.4%) scale(1.012)', filter: 'brightness(1.04)', offset: .55, easing: 'ease-in-out' },
    { transform: 'translateY(-4.3%) scale(.997)', filter: 'brightness(.99)', offset: .72, easing: 'ease-in-out' },
    { transform: 'translateY(-5.3%) scale(1.003)', filter: 'brightness(1.01)', offset: .86, easing: 'ease-in-out' },
    { transform: 'translateY(-5%)', filter: 'brightness(1)' }
], { duration: 1500 * slow });

  if (reduceMotion.matches) return;
  ring(0, 1800, 2.1);
  ring(260, 2100, 2.6);

  btn.style.setProperty('--glow-o', '1.8');
  clearTimeout(animatePress.g);
  animatePress.g = setTimeout(() => btn.style.removeProperty('--glow-o'), 500);
}
function ring(delay, duration, scale, cls) {
  const r = document.createElement('span');
  r.className = 'ring' + (cls ? ' ' + cls : '');
  rings.appendChild(r);
  const a = r.animate([
    { transform: 'scale(.92)', opacity: 0 },
    { transform: 'scale(1)', opacity: .9, offset: .08 },
    { transform: `scale(${scale})`, opacity: 0 }
  ], { duration, delay, easing: 'cubic-bezier(.15,.6,.3,1)', fill: 'both' });
  a.onfinish = a.oncancel = () => r.remove();
  // nicht zu viele Ringe gleichzeitig
  while (rings.childElementCount > 12) rings.firstElementChild.remove();
}
function popCounter() {
  counterEl.classList.remove('pop');
  void counterEl.offsetWidth;
  counterEl.classList.add('pop');
}

// ---------- Drücken ----------
let soundPending = false;
function press() {
  count = (count + 1) % MAX;
  save(count);
  animatePress();
  setTimeout(() => { render(count, true); popCounter(); }, 160);
  if (navigator.vibrate) navigator.vibrate(14);
  if (count === 0) {
    // 9999 geschafft – kleine Feier, dann geht es bei 0 weiter
    if (!reduceMotion.matches) for (let i = 0; i < 4; i++) ring(150 + i * 180, 2400, 3, 'gold');
    playJackpot();
  }
  // Beim allerersten Tippen darf der Ton auf Handys erst beim Loslassen starten
  soundPending = !playPress();
}

btn.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  audio();
  press();
});
btn.addEventListener('pointerup', () => {
  audio();
  if (soundPending) {
    soundPending = false;
    if (ctx && ctx.state !== 'running') ctx.resume().then(playPress).catch(() => {});
    else playPress();
  }
});
btn.addEventListener('pointercancel', () => { soundPending = false; });
btn.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); audio(); press(); }
});
btn.addEventListener('contextmenu', e => e.preventDefault());

// Andere Tabs/Fenster synchron halten
addEventListener('storage', e => { if (e.key === KEY) { count = load(); render(count, true); } });

// ---------- Ton an/aus ----------
function setMuted(m) {
  muted = m;
  muteBtn.setAttribute('aria-pressed', String(m));
  muteBtn.setAttribute('aria-label', m ? 'Ton an' : 'Ton aus');
  localStorage.setItem(MUTE_KEY, m ? '1' : '0');
}
setMuted(muted);
muteBtn.addEventListener('click', () => setMuted(!muted));

// ---------- Klang auswählen ----------
const soundBtn = document.getElementById('soundBtn');
const sheet = document.getElementById('sheet');
const list = document.getElementById('soundList');
function showSound() {
  const s = currentSound();
  document.getElementById('soundEmoji').textContent = s.emoji;
  document.getElementById('soundName').textContent = s.name;
  soundBtn.setAttribute('aria-label', `Klang: ${s.name}. Ändern`);
  list.querySelectorAll('[role=radio]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.id === soundId)));
}
SOUNDS.forEach(s => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'opt'; b.dataset.id = s.id;
  b.setAttribute('role', 'radio');
  b.innerHTML = `<span class="emo" aria-hidden="true">${s.emoji}</span><span class="nm">${s.name}</span>`;
  b.addEventListener('click', () => {
    soundId = s.id;
    localStorage.setItem(SOUND_KEY, soundId);
    showSound();
    audio();
    if (!playSound(s, true) && ctx) ctx.resume().then(() => playSound(s, true)).catch(() => {}); // Probe-Hören
  });
  list.appendChild(b);
});
showSound();
soundBtn.addEventListener('click', () => { sheet.showModal(); list.querySelector('[aria-checked=true]').focus(); });
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); }); // Tippen neben das Fenster schließt
list.addEventListener('keydown', e => {   // Pfeiltasten wie bei Radio-Knöpfen
  const opts = [...list.children], i = opts.indexOf(document.activeElement);
  const d = { ArrowDown: 2, ArrowRight: 1, ArrowUp: -2, ArrowLeft: -1 }[e.key];
  if (i >= 0 && d) { e.preventDefault(); opts[(i + d + opts.length) % opts.length].focus(); }
});

// ---------- Offline ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
