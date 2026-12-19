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

// ---------- Ton (wird live erzeugt, keine Audiodatei nötig) ----------
let ctx = null, master = null;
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
  const len = Math.floor(ctx.sampleRate * 0.05);
  const b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  return (noiseBuffer.b = b);
}
function tone(t, type, f0, f1, dur, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}
function click(t, freq, vol) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuffer();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
  s.connect(f).connect(g).connect(master);
  s.start(t); s.stop(t + 0.05);
}
function playPress() {
  if (muted || !audio() || ctx.state !== 'running') return false;
  const t = ctx.currentTime + 0.005;
  const v = 1 + (Math.random() - 0.5) * 0.06; // leichte Variation, damit es nie gleich klingt
  click(t, 3200 * v, 0.35);                    // mechanisches Klicken
  tone(t, 'sine', 170 * v, 52, 0.32, 0.9);      // tiefes, weiches "Thock"
  tone(t, 'triangle', 340 * v, 160, 0.09, 0.18);// Körper
  // leiseres "Tock", wenn der Knopf zurückfedert
  click(t + 0.52, 4200 * v, 0.12);
  tone(t + 0.52, 'sine', 440 * v, 300, 0.12, 0.16);
  return true;
}
function playJackpot() {
  if (muted || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + 0.35;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(t + i * 0.11, 'sine', f, f, 0.6, 0.22));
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

// ---------- Offline ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
