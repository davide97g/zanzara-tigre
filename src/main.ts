import { initAudio, isMuted, sfx, startMusic, toggleMute } from "./audio";
import { board, displayName, player, setNick, submit, type Board, type Row } from "./scores";

// Zanzara Tigre: una zanzara tigre vola di notte tra i balconi d'estate, schivando le racchette elettriche.
// Un tasto solo. Tutto disegnato nel codice (stile giocattolo in vinile: contorni spessi, lucidi, colori pieni).
// Il gioco ragiona in unità fisse: VH = 540 di altezza, larghezza 300–420 a seconda dello schermo.

// ---------- costanti ----------
const VH = 540;
const GH = 74; // pavimento del balcone
const FLOOR = VH - GH;
const GRAV = 1350;
const FLAP = -385;
const MAX_FALL = 560;
const SPEED = 128; // px/s di scorrimento
const CW = 56; // larghezza testa racchetta
const HEAD = 86; // altezza testa racchetta
const HANDLE = 15; // larghezza manico
const GAP = 132;
const SPACING = 196;
const ZX = 96; // x della zanzara
const ZR = 9; // raggio collisione
const DT = 1 / 120;
const INK = "#14122b";
const FONT = "'Lilita One', sans-serif";
const MARKER = "'Permanent Marker', cursive";
const PLASTIC = ["#ffd23f", "#3a8bff", "#ff4f8b", "#3fd27b"];
const OVER_LINES = ["ZZZAP!", "ALLA GRIGLIA", "CORTOCIRCUITO", "BEN COTTA", "FRITTA E RIFRITTA", "ADDIO PUNTURE"];
const BONK_LINES = ["SPIACCICATA", "ATTERRAGGIO DURO", "SUL PAVIMENTO", "TERRA TERRA"];
const qs = new URLSearchParams(location.search);
const BOT = qs.has("bot");
const COVER = qs.has("cover"); // copertina itch: titolo senza form, racchette in scena

// ---------- canvas ----------
const canvas = document.getElementById("game") as HTMLCanvasElement;
const g = canvas.getContext("2d")!;
let VW = 320;
let S = 1; // px CSS per unità
let R = 2; // px canvas per unità
const hasPad = matchMedia("(pointer: coarse)").matches || qs.has("touch");
const pad = document.getElementById("pad")!;
if (hasPad) {
  pad.hidden = false;
  document.body.classList.add("has-pad");
}
const padHeight = () => (pad.hidden ? 0 : pad.getBoundingClientRect().height);

function layout() {
  const w = window.innerWidth;
  const h = window.innerHeight - padHeight();
  S = Math.min(h / VH, w / 300);
  VW = Math.round(Math.max(300, Math.min(COVER ? 800 : 420, w / S)));
  const dpr = window.devicePixelRatio || 1;
  canvas.style.width = `${VW * S}px`;
  canvas.style.height = `${VH * S}px`;
  const cap = Math.min(1, Math.sqrt(2.2e6 / (VW * S * dpr * VH * S * dpr)));
  R = S * dpr * cap;
  canvas.width = Math.round(VW * R);
  canvas.height = Math.round(VH * R);
  nickForm.style.setProperty("--u", `${S}px`);
  formY = -1;
  const r = canvas.getBoundingClientRect();
  muteBtn.style.width = muteBtn.style.height = `${24 * S}px`;
  muteBtn.style.left = `${r.left + (VW - 30) * S}px`;
  muteBtn.style.top = `${r.top + 6 * S}px`;
  skyGrad = null;
}

// ---------- stato ----------
type State = "title" | "ready" | "play" | "dying" | "over";
type Col = { x: number; px: number; gy: number; passed: boolean; color: string; spark: number };
type Part = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; kind: "dot" | "smoke" | "spark" };
let state: State = "title";
let z = { y: 260, py: 260, vy: 0, rot: 0, prot: 0, dead: false, burnt: false, wing: 0 };
let pscroll = 0;
let cols: Col[] = [];
let parts: Part[] = [];
let score = 0;
let bump = 0; // animazione del punteggio
let scroll = 0; // distanza percorsa (per lo sfondo)
let time = 0;
let flash = 0;
let shake = 0;
let overDelay = 0;
let overLine = "";
let paused = false;
let best = loadBest();
let newBest = false;
let lb: Board | null = null;
let lbState: "idle" | "loading" | "ok" | "off" = "idle";
let lastGy = 0;

function loadBest(): number {
  try {
    return Number(localStorage.getItem("zanzara-tigre-best") || 0);
  } catch {
    return 0;
  }
}
function saveBest(v: number) {
  try {
    localStorage.setItem("zanzara-tigre-best", String(v));
  } catch {
    /* pazienza */
  }
}

function reset() {
  z = { y: FLOOR * 0.45, py: FLOOR * 0.45, vy: 0, rot: 0, prot: 0, dead: false, burnt: false, wing: 0 };
  cols = [];
  parts = [];
  score = 0;
  bump = 0;
  newBest = false;
  lastGy = FLOOR * 0.48;
  let x = VW + 80;
  for (let i = 0; i < 4; i++, x += SPACING) addCol(x);
}

function addCol(x: number) {
  const lo = GAP / 2 + 46;
  const hi = FLOOR - GAP / 2 - 34;
  let gy = lo + Math.random() * (hi - lo);
  gy = Math.max(lastGy - 165, Math.min(lastGy + 165, gy));
  lastGy = gy;
  cols.push({ x, px: x, gy, passed: false, color: PLASTIC[Math.floor(Math.random() * PLASTIC.length)], spark: Math.random() * 2 });
}

// ---------- nick + classifica ----------
const nickForm = document.getElementById("nick") as HTMLFormElement;
const nickInput = nickForm.querySelector("input")!;
nickInput.value = player().nick || "";
nickForm.addEventListener("submit", (e) => {
  e.preventDefault();
  setNick(nickInput.value);
  nickInput.blur();
  initAudio();
  toReady();
});
document.getElementById("skip")!.addEventListener("click", () => {
  initAudio();
  toReady();
});
let formY = -1;
function placeForm(y: number) {
  if (y === formY) return;
  formY = y;
  const r = canvas.getBoundingClientRect();
  nickForm.style.top = `${r.top + y * S}px`;
}
function showForm(on: boolean) {
  if (!on && nickForm.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  nickForm.hidden = !on;
  if (on && !hasPad) setTimeout(() => nickInput.focus(), 0);
}
function toTitle() {
  state = "title";
  reset();
  nickInput.value = player().nick || "";
  showForm(true);
  if (lbState !== "loading" && !BOT && !COVER) void loadBoard();
}
function toReady() {
  showForm(false);
  reset();
  state = "ready";
  startMusic();
  sfx.swoosh();
}

// ---------- input ----------
const muteBtn = document.getElementById("mute")!;
const showMute = () => muteBtn.classList.toggle("is-off", isMuted());
muteBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
muteBtn.addEventListener("click", () => {
  initAudio();
  toggleMute();
  showMute();
  muteBtn.blur();
});
showMute();
for (const ev of ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const)
  window.addEventListener(ev, () => initAudio(), { capture: true, passive: true });

function press() {
  if (paused) {
    paused = false;
    return;
  }
  if (state === "title") {
    initAudio();
    toReady();
  } else if (state === "ready") {
    state = "play";
    flap();
  } else if (state === "play") flap();
  else if (state === "over" && overDelay <= 0) toReady();
}

function flap() {
  z.vy = FLAP;
  z.wing = 1;
  sfx.flap();
  for (let i = 0; i < 3; i++)
    parts.push({ x: ZX - 10, y: z.y + 4, vx: -40 - Math.random() * 40, vy: 30 + Math.random() * 40, life: 0.35, max: 0.35, color: "rgba(220,240,255,0.7)", size: 1.6, kind: "dot" });
}

window.addEventListener("keydown", (e) => {
  if (!nickForm.hidden && nickForm.contains(e.target as Node)) return;
  const k = e.key.toLowerCase();
  if (k === "m") {
    toggleMute();
    showMute();
    return;
  }
  if (k === "p" && state === "play") {
    paused = !paused;
    return;
  }
  if (k === "escape" && (state === "over" || state === "ready")) {
    toTitle();
    return;
  }
  if ([" ", "arrowup", "w", "enter"].includes(k)) {
    e.preventDefault();
    if (!e.repeat) press();
  }
});
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (state === "title") return; // dal titolo si parte con il form
  press();
});
const fly = document.getElementById("fly")!;
fly.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  fly.classList.add("is-down");
  if (state === "title") toReady();
  else press();
});
for (const ev of ["pointerup", "pointercancel", "pointerleave"] as const) fly.addEventListener(ev, () => fly.classList.remove("is-down"));
fly.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "play") paused = true;
});
window.addEventListener("resize", () => {
  const was = VW;
  layout();
  if (state === "title" || (state === "ready" && was !== VW)) reset();
});

// ---------- simulazione ----------
function step(dt: number) {
  z.py = z.y;
  z.prot = z.rot;
  pscroll = scroll;
  for (const c of cols) c.px = c.x;
  time += dt;
  bump = Math.max(0, bump - dt * 4);
  flash = Math.max(0, flash - dt * 3);
  shake = Math.max(0, shake - dt * 30);
  z.wing = Math.max(0, z.wing - dt * 4);

  for (const p of parts) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === "smoke") {
      p.vy -= 20 * dt;
      p.size += 10 * dt;
    } else p.vy += (p.kind === "spark" ? 500 : 120) * dt;
  }
  parts = parts.filter((p) => p.life > 0);

  if (state === "title" || state === "ready") {
    scroll += SPEED * dt;
    z.y = FLOOR * 0.45 + Math.sin(time * 4) * 7;
    z.rot = Math.sin(time * 4 + 1) * 0.08;
    if (BOT && state === "ready" && time > 0.6) press();
    return;
  }
  if (state === "over") {
    overDelay -= dt;
    if (BOT && overDelay < -1.5) toReady();
    return;
  }

  // zanzara
  z.vy = Math.min(MAX_FALL, z.vy + GRAV * dt);
  z.y += z.vy * dt;
  if (z.y < 8) {
    z.y = 8;
    z.vy = Math.max(0, z.vy);
  }
  const want = state === "dying" ? 1.4 : z.vy < 0 ? -0.42 : Math.min(0.95, (z.vy / MAX_FALL) * 1.4 - 0.1);
  z.rot += (want - z.rot) * Math.min(1, dt * (z.vy < 0 ? 18 : 6));

  if (state === "dying") {
    if (z.burnt && Math.random() < dt * 25)
      parts.push({ x: ZX + (Math.random() - 0.5) * 10, y: z.y - 4, vx: (Math.random() - 0.5) * 20, vy: -30, life: 0.8, max: 0.8, color: "#5a5570", size: 3, kind: "smoke" });
    if (z.y >= FLOOR - ZR) {
      z.y = FLOOR - ZR;
      z.vy = 0;
      state = "over";
      overDelay = 0.9;
      sfx.bonk();
      endRun();
    }
    return;
  }

  // racchette
  scroll += SPEED * dt;
  for (const c of cols) {
    c.x -= SPEED * dt;
    c.spark -= dt;
    if (c.spark < 0) c.spark = 0.8 + Math.random() * 2.2;
    if (!c.passed && c.x + CW / 2 < ZX - ZR) {
      c.passed = true;
      score++;
      bump = 1;
      sfx.point();
    }
  }
  if (cols.length && cols[0].x < -CW) cols.shift();
  const last = cols[cols.length - 1];
  if (last.x < VW + 40) addCol(last.x + SPACING);

  // collisioni
  if (z.y + ZR >= FLOOR) {
    z.y = FLOOR - ZR;
    die(false);
    return;
  }
  for (const c of cols) {
    if (Math.abs(c.x - ZX) > CW) continue;
    const top = c.gy - GAP / 2;
    const bot = c.gy + GAP / 2;
    const hit =
      hitRect(c.x - CW / 2, top - HEAD, CW, HEAD) ||
      hitRect(c.x - HANDLE / 2, -50, HANDLE, top - HEAD + 50) ||
      hitRect(c.x - CW / 2, bot, CW, HEAD) ||
      hitRect(c.x - HANDLE / 2, bot + HEAD, HANDLE, VH);
    if (hit) {
      die(true);
      return;
    }
  }
}

function hitRect(x: number, y: number, w: number, h: number) {
  const nx = Math.max(x, Math.min(ZX, x + w));
  const ny = Math.max(y, Math.min(z.y, y + h));
  return (ZX - nx) ** 2 + (z.y - ny) ** 2 < ZR * ZR;
}

function die(zapped: boolean) {
  z.dead = true;
  z.burnt = zapped;
  overLine = (zapped ? OVER_LINES : BONK_LINES)[Math.floor(Math.random() * (zapped ? OVER_LINES : BONK_LINES).length)];
  if (zapped) {
    sfx.zap();
    flash = 1;
    shake = 9;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 80 + Math.random() * 220;
      parts.push({ x: ZX, y: z.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + Math.random() * 0.4, max: 0.9, color: Math.random() < 0.5 ? "#3ef0ff" : "#fff6a0", size: 2, kind: "spark" });
    }
    z.vy = -120;
    state = "dying";
    setTimeout(() => sfx.fall(), 250);
  } else {
    sfx.bonk();
    shake = 6;
    state = "over";
    overDelay = 0.9;
    endRun();
  }
}

function endRun() {
  if (score > best) {
    best = score;
    newBest = score > 0;
    saveBest(best);
    if (newBest) setTimeout(() => sfx.record(), 400);
  }
  lbState = "loading";
  const s = score;
  void (async () => {
    if (s > 0) await submit(s, s, 0);
    await loadBoard();
  })();
}

async function loadBoard() {
  const b = await board(10);
  if (b) lb = b;
  lbState = lb ? "ok" : "off";
}

// ---------- disegno: utilità ----------
function hash(a: number, b = 0) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rr(x: number, y: number, w: number, h: number, r: number | number[]) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
function text(s: string, x: number, y: number, size: number, fill: string, opts: { font?: string; align?: CanvasTextAlign; stroke?: number; shadow?: string } = {}) {
  g.font = `${size}px ${opts.font ?? FONT}`;
  g.textAlign = opts.align ?? "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const sw = opts.stroke ?? size * 0.18;
  if (opts.shadow) {
    g.lineWidth = sw;
    g.strokeStyle = opts.shadow;
    g.strokeText(s, x + size * 0.08, y + size * 0.1);
    g.fillStyle = opts.shadow;
    g.fillText(s, x + size * 0.08, y + size * 0.1);
  }
  if (sw > 0) {
    g.lineWidth = sw;
    g.strokeStyle = INK;
    g.strokeText(s, x, y);
  }
  g.fillStyle = fill;
  g.fillText(s, x, y);
}

// ---------- sfondo ----------
let skyGrad: CanvasGradient | null = null;
let moonGlow: CanvasGradient | null = null;
const STARS = Array.from({ length: 46 }, (_, i) => ({ x: hash(i, 1), y: hash(i, 2) * 0.55, s: 0.6 + hash(i, 3) * 1.2, p: hash(i, 4) * 6 }));

function drawSky() {
  if (!skyGrad) {
    skyGrad = g.createLinearGradient(0, 0, 0, FLOOR);
    skyGrad.addColorStop(0, "#1a1540");
    skyGrad.addColorStop(0.55, "#3b2a6e");
    skyGrad.addColorStop(1, "#8a4a8f");
    moonGlow = g.createRadialGradient(0, 0, 20, 0, 0, 90);
    moonGlow.addColorStop(0, "rgba(255,240,200,0.35)");
    moonGlow.addColorStop(1, "rgba(255,240,200,0)");
  }
  g.fillStyle = skyGrad;
  g.fillRect(0, 0, VW, FLOOR);
  for (const s of STARS) {
    g.globalAlpha = 0.45 + 0.4 * Math.sin(time * 2 + s.p);
    g.fillStyle = "#fff8e0";
    g.fillRect(s.x * VW, s.y * FLOOR, s.s, s.s);
  }
  g.globalAlpha = 1;
  const mx = VW * 0.76 - (scroll * 0.02) % (VW + 200);
  const my = 92;
  g.save();
  g.translate(mx < -60 ? mx + VW + 200 : mx, my);
  g.fillStyle = moonGlow!;
  g.fillRect(-90, -90, 180, 180);
  g.beginPath();
  g.arc(0, 0, 26, 0, Math.PI * 2);
  g.fillStyle = "#fff1c9";
  g.fill();
  g.fillStyle = "rgba(220,200,160,0.5)";
  for (const [cx, cy, r] of [[-8, -6, 5], [7, 5, 7], [-4, 11, 3]]) {
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// due file di palazzi in parallasse, con finestre accese (qualcuna con la TV)
function drawCity(par: number, slot: number, minH: number, maxH: number, body: string, layer: number) {
  const off = scroll * par;
  const i0 = Math.floor(off / slot) - 1;
  const i1 = i0 + Math.ceil(VW / slot) + 2;
  for (let i = i0; i <= i1; i++) {
    const w = slot * (0.72 + hash(i, layer) * 0.26);
    const h = minH + hash(i, layer + 10) * (maxH - minH);
    const x = i * slot - off;
    const top = FLOOR - h;
    g.fillStyle = body;
    g.fillRect(x, top, w, h);
    // tetto: antenna o cisterna
    const roof = hash(i, layer + 20);
    g.strokeStyle = body;
    g.lineWidth = 2;
    if (roof < 0.4) {
      g.beginPath();
      g.moveTo(x + w * 0.3, top);
      g.lineTo(x + w * 0.3, top - 16);
      g.moveTo(x + w * 0.3 - 8, top - 12);
      g.lineTo(x + w * 0.3 + 8, top - 12);
      g.moveTo(x + w * 0.3 - 5, top - 7);
      g.lineTo(x + w * 0.3 + 5, top - 7);
      g.stroke();
    } else if (roof < 0.6) g.fillRect(x + w * 0.6, top - 9, 14, 9);
    // finestre
    const fw = layer ? 9 : 5;
    const fh = layer ? 12 : 7;
    const gx = layer ? 20 : 12;
    const gy = layer ? 26 : 16;
    const cols = Math.max(1, Math.floor((w - 8) / gx));
    const pad = (w - cols * gx) / 2 + (gx - fw) / 2;
    for (let r = 0, y = top + 10; y + fh < FLOOR - 4; r++, y += gy) {
      for (let c = 0; c < cols; c++) {
        const k = hash(i * 131 + r * 17 + c, layer + 30);
        if (k > 0.22) continue;
        const wx = x + pad + c * gx;
        g.fillStyle = layer ? "rgba(255,207,107,0.85)" : "rgba(255,210,120,0.45)";
        g.fillRect(wx, y, fw, fh);
      }
    }
  }
}

function drawGround() {
  const y = FLOOR;
  g.fillStyle = "#c9653f";
  g.fillRect(0, y, VW, GH);
  // piastrelle di cotto
  const tile = 34;
  const off = scroll % tile;
  g.strokeStyle = "rgba(70,25,20,0.45)";
  g.lineWidth = 2;
  g.beginPath();
  for (let x = -off - tile; x < VW + tile; x += tile) {
    g.moveTo(x, y + 14);
    g.lineTo(x - 14, VH);
  }
  for (const yy of [y + 14, y + 40]) {
    g.moveTo(0, yy);
    g.lineTo(VW, yy);
  }
  g.stroke();
  g.fillStyle = "#e88a5c";
  g.fillRect(0, y, VW, 6);
  g.fillStyle = INK;
  g.fillRect(0, y - 2, VW, 3);
}

// ---------- racchette ----------
function racket(cx: number, edge: number, dir: 1 | -1, color: string, spark: number) {
  // edge = bordo della testa verso il varco; dir = 1 se la racchetta scende dall'alto
  const top = dir === 1 ? edge - HEAD : edge;
  g.lineWidth = 3;
  g.strokeStyle = INK;
  // manico fino al bordo dello schermo (o del pavimento)
  const hs = dir === 1 ? -10 : edge + HEAD;
  const he = dir === 1 ? edge - HEAD : FLOOR + 10;
  rr(cx - HANDLE / 2, Math.min(hs, he), HANDLE, Math.abs(he - hs), 5);
  g.fillStyle = color;
  g.fill();
  g.stroke();
  // collo
  const ny = dir === 1 ? edge - HEAD : edge + HEAD;
  g.beginPath();
  g.moveTo(cx - HANDLE / 2, ny - dir * 14);
  g.lineTo(cx - 16, ny + dir * 4);
  g.lineTo(cx + 16, ny + dir * 4);
  g.lineTo(cx + HANDLE / 2, ny - dir * 14);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.stroke();
  // testa: ovale di plastica con la rete elettrica
  rr(cx - CW / 2, top, CW, HEAD, 22);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = 3;
  g.stroke();
  rr(cx - CW / 2 + 7, top + 7, CW - 14, HEAD - 14, 16);
  g.fillStyle = "#1c1836";
  g.fill();
  g.stroke();
  g.save();
  g.clip();
  const hot = spark < 0.18;
  g.strokeStyle = hot ? "rgba(160,250,255,0.95)" : "rgba(62,240,255,0.35)";
  g.lineWidth = 1.2;
  g.beginPath();
  for (let x = cx - CW / 2 + 11; x < cx + CW / 2 - 6; x += 8) {
    g.moveTo(x, top);
    g.lineTo(x, top + HEAD);
  }
  for (let y = top + 11; y < top + HEAD - 6; y += 8) {
    g.moveTo(cx - CW / 2, y);
    g.lineTo(cx + CW / 2, y);
  }
  g.stroke();
  if (hot) {
    // scintilla a zigzag sulla rete
    g.strokeStyle = "#fffbd0";
    g.lineWidth = 2;
    g.beginPath();
    let x = cx - 16;
    let y = top + 16 + hash(Math.floor(time * 30), cx | 0) * (HEAD - 32);
    g.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += 7;
      y += (hash(k, Math.floor(time * 30) + (cx | 0)) - 0.5) * 16;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
  // lucido del vinile
  g.strokeStyle = "rgba(255,255,255,0.55)";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx - CW / 2 + 16, top + 16, 9, Math.PI * 1.05, Math.PI * 1.45);
  g.stroke();
  // mano che regge la racchetta, dal bordo
}

// ---------- zanzara tigre ----------
function mosquito(x: number, y: number, rot: number, scale = 1) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(scale, scale);
  const burnt = z.burnt && z.dead && scale === 1;
  const body = burnt ? "#2b2420" : "#1d1b2e";
  const white = burnt ? "#7a6a5e" : "#f4f1ff";
  g.lineJoin = "round";
  g.lineCap = "round";
  // zampe a bande bianche e nere, lunghe e penzolanti
  const sway = Math.sin(time * 6) * 0.15;
  for (let i = 0; i < 3; i++) {
    const bx = -2 + i * 4;
    const a = 1.15 + i * 0.28 + sway;
    const kx = bx + Math.cos(a + 0.6) * 10;
    const ky = 6 + Math.sin(a + 0.6) * 10;
    const fx = kx - 8 + i * 2;
    const fy = ky + 13;
    g.strokeStyle = INK;
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(bx, 5);
    g.lineTo(kx, ky);
    g.lineTo(fx, fy);
    g.stroke();
    g.strokeStyle = white;
    g.lineWidth = 1.6;
    g.setLineDash([2.5, 2.5]);
    g.beginPath();
    g.moveTo(kx, ky);
    g.lineTo(fx, fy);
    g.stroke();
    g.setLineDash([]);
  }
  // ali trasparenti che vibrano
  const beat = Math.sin(time * (z.wing > 0 ? 90 : 60));
  for (const [ox, k] of [[-2, 1], [3, 0.8]]) {
    g.save();
    g.translate(ox, -6);
    g.rotate(-0.5 - beat * 0.5 * k - z.wing * 0.4);
    g.beginPath();
    g.ellipse(-11, 0, 13, 5.5, 0, 0, Math.PI * 2);
    g.fillStyle = burnt ? "rgba(60,50,45,0.5)" : "rgba(215,235,255,0.55)";
    g.fill();
    g.strokeStyle = "rgba(20,18,43,0.75)";
    g.lineWidth = 1.5;
    g.stroke();
    g.beginPath();
    g.moveTo(-20, 0);
    g.lineTo(-2, 0);
    g.strokeStyle = "rgba(20,18,43,0.35)";
    g.stroke();
    g.restore();
  }
  // addome a strisce
  g.save();
  g.translate(-10, 2);
  g.rotate(0.22);
  g.beginPath();
  g.ellipse(0, 0, 13, 6.5, 0, 0, Math.PI * 2);
  g.fillStyle = body;
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = white;
  for (let sx = -10; sx < 12; sx += 5.5) g.fillRect(sx, -8, 2.2, 16);
  g.restore();
  g.strokeStyle = INK;
  g.lineWidth = 2.2;
  g.stroke();
  g.restore();
  // torace con la riga bianca sul dorso (il segno della tigre)
  g.beginPath();
  g.arc(2, 0, 8.5, 0, Math.PI * 2);
  g.fillStyle = body;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2.2;
  g.stroke();
  g.strokeStyle = white;
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-2, -7);
  g.quadraticCurveTo(3, -9, 7, -5);
  g.stroke();
  g.fillStyle = "rgba(255,255,255,0.6)";
  g.beginPath();
  g.ellipse(-1, -3, 2.5, 1.5, -0.5, 0, Math.PI * 2);
  g.fill();
  // proboscide
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(15, 3);
  g.quadraticCurveTo(22, 6, 29, 9);
  g.stroke();
  // testa con occhioni
  g.beginPath();
  g.arc(12, 1, 6.5, 0, Math.PI * 2);
  g.fillStyle = body;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.stroke();
  if (z.dead && scale === 1) {
    g.strokeStyle = white;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(10.5, -3);
    g.lineTo(15.5, 2);
    g.moveTo(15.5, -3);
    g.lineTo(10.5, 2);
    g.stroke();
  } else {
    g.beginPath();
    g.ellipse(13.5, -0.5, 4.2, 4.8, 0, 0, Math.PI * 2);
    g.fillStyle = "#fff";
    g.fill();
    g.lineWidth = 1.4;
    g.stroke();
    g.beginPath();
    g.arc(14.8, 0, 2.4, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
    g.fillStyle = "#fff";
    g.fillRect(15, -1.6, 1.2, 1.2);
    // antenne
    g.strokeStyle = INK;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(13, -5);
    g.quadraticCurveTo(15, -12, 20, -13);
    g.moveTo(11, -5);
    g.quadraticCurveTo(11, -13, 15, -16);
    g.stroke();
  }
  g.restore();
}

// ---------- HUD e schermate ----------
function drawHud() {
  if (state === "play" || state === "dying") {
    const s = 44 * (1 + bump * 0.25);
    text(String(score), VW / 2, 58, s, "#fff", { shadow: "#ff4f8b" });
  }
  if (state === "ready") {
    text("PRONTA?", VW / 2, 118, 40, "#ffd23f", { font: MARKER, shadow: "#ff4f8b" });
    const p = 0.5 + 0.5 * Math.sin(time * 5);
    g.globalAlpha = 0.6 + 0.4 * p;
    text(hasPad ? "PREMI VOLA" : "SPAZIO O CLICK PER VOLARE", VW / 2, 330, hasPad ? 24 : 19, "#fff");
    g.globalAlpha = 1;
    text("schiva le racchette", VW / 2, 362, 15, "#e6e0ff", { stroke: 3 });
    if (best > 0) text(`RECORD ${best}`, VW / 2, 392, 16, "#3ef0ff", { stroke: 3 });
  }
  if (state === "title") {
    const wob = Math.sin(time * 3) * 0.04;
    g.save();
    g.translate(VW / 2, 92);
    g.rotate(-0.06 + wob);
    text("ZANZARA", 0, 0, 52, "#fff", { font: MARKER, shadow: "#ff4f8b" });
    g.restore();
    g.save();
    g.translate(VW / 2 + 20, 148);
    g.rotate(0.05 - wob);
    text("TIGRE", 0, 0, 56, "#ffd23f", { font: MARKER, shadow: "#3a8bff" });
    g.restore();
    if (COVER) return;
    placeForm(FLOOR * 0.45 + 62);
    drawTitleBoard();
  }
  if (state === "over") drawOver();
  if (paused) {
    g.fillStyle = "rgba(13,11,31,0.6)";
    g.fillRect(0, 0, VW, VH);
    text("PAUSA", VW / 2, VH / 2 - 20, 46, "#fff", { font: MARKER, shadow: "#ff4f8b" });
    text("tocca per riprendere", VW / 2, VH / 2 + 26, 16, "#e6e0ff", { stroke: 3 });
  }
}

function drawOver() {
  const t = Math.min(1, (0.9 - overDelay) * 3);
  const ease = 1 - Math.pow(1 - t, 3);
  g.save();
  g.translate(0, (1 - ease) * 40);
  g.globalAlpha = ease;
  g.save();
  g.translate(VW / 2, 62);
  g.rotate(-0.05);
  text(overLine, 0, 0, overLine.length > 12 ? 30 : 40, "#fff", { font: MARKER, shadow: "#ff4f8b" });
  g.restore();
  const pw = Math.min(290, VW - 20);
  const px = (VW - pw) / 2;
  const top = 98;
  rr(px, top, pw, 318, 18);
  g.fillStyle = PAPER;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.stroke();
  text("PUNTI", px + 18, top + 18, 13, MUTED, { stroke: 0, align: "left" });
  text(String(score), px + 18, top + 48, 40, "#ff4f8b", { stroke: 5, align: "left" });
  text("RECORD", px + pw - 18, top + 18, 13, MUTED, { stroke: 0, align: "right" });
  text(String(best), px + pw - 18, top + 44, 26, "#3a8bff", { stroke: 4, align: "right" });
  if (newBest) {
    g.save();
    g.translate(px + pw / 2 + 10, top + 30);
    g.rotate(-0.12 + Math.sin(time * 6) * 0.05);
    rr(-34, -11, 68, 22, 8);
    g.fillStyle = "#ffd23f";
    g.fill();
    g.lineWidth = 2;
    g.stroke();
    text("NUOVO!", 0, 1, 14, INK, { stroke: 0 });
    g.restore();
  }
  const base = top + 158;
  if (lbState === "loading" && !lb) text("...", VW / 2, base, 18, MUTED, { stroke: 0 });
  else if (!lb) text("classifica offline", VW / 2, base, 15, MUTED, { stroke: 0 });
  else if (!lb.rows.length) text("ancora vuota: sei la prima!", VW / 2, base, 15, MUTED, { stroke: 0 });
  else {
    podium(lb.rows, VW / 2, base, pw - 28, 1);
    // linea del podio, da bordo a bordo
    g.fillStyle = INK;
    g.fillRect(px, base, pw, 3);
    const step = 20;
    const slots = 6;
    const rest = lb.rows.slice(3);
    const shown = rest.slice(0, slots);
    const meShown = lb.rows.slice(0, 3 + slots).some((r) => r.me);
    let y = base + 18;
    if (!meShown && lb.me?.rank) {
      for (const r of rest.slice(0, slots - 2)) (listRow(r, px, pw, y), (y += step));
      text("···", VW / 2, y - 2, 16, MUTED, { stroke: 0 });
      y += step;
      listRow({ rank: lb.me.rank, tag: lb.me.tag, name: lb.me.name, score: lb.me.score, me: true }, px, pw, y);
    } else for (const r of shown) (listRow(r, px, pw, y), (y += step));
    const ny = top + 304;
    if (lb.me?.rank === 1) text("Sei in testa!", VW / 2, ny, 14, GREEN, { stroke: 0 });
    else if (lb.me && lb.next) {
      const pre = `+${lb.next.score - lb.me.score + 1} punti e superi "`;
      const post = `" (${lb.next.rank}°)`;
      g.font = `13px ${FONT}`;
      const room = pw - 24 - g.measureText(pre + post).width;
      text(pre + fit(displayName(lb.next), room, 13) + post, VW / 2, ny, 13, GREEN, { stroke: 0 });
    } else if (!lb.me) text("fai almeno un punto per entrare", VW / 2, ny, 13, MUTED, { stroke: 0 });
  }
  if (overDelay <= 0) {
    g.globalAlpha = 0.6 + 0.4 * Math.sin(time * 5);
    text(hasPad ? "VOLA PER RIPROVARE" : "SPAZIO PER RIPROVARE", VW / 2, 436, 20, "#fff");
    g.globalAlpha = 1;
    if (!hasPad) text("esc: cambia nick", VW / 2, 457, 13, "#e6e0ff", { stroke: 3 });
  }
  g.restore();
}

// ---------- classifica: podio (fine partita e titolo) ----------
const PAPER = "#fff4e0";
const MUTED = "#8a6a8f";
const GREEN = "#1f9d55";
const MEDAL = ["#ffd23f", "#cfd3e6", "#e0915a"]; // oro, argento, bronzo nei colori del gioco

// tronca con … perché stia in w unità
function fit(s: string, w: number, size: number): string {
  g.font = `${size}px ${FONT}`;
  if (g.measureText(s).width <= w) return s;
  let t = s;
  while (t.length > 1 && g.measureText(t + "…").width > w) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}

function pill(x: number, y: number, k: number): number {
  const w = 24 * k;
  const h = 15 * k;
  rr(x, y - h / 2, w, h, h / 2);
  g.fillStyle = "#ff4f8b";
  g.fill();
  g.lineWidth = 2 * k;
  g.strokeStyle = INK;
  g.stroke();
  text("TU", x + w / 2, y + 0.5 * k, 10 * k, "#fff", { stroke: 0 });
  return w;
}

// nome (o "Zanzara #TAG" in grigio) con la pillola TU; align centro o sinistra
function who(r: { tag: string; name: string | null; me?: boolean }, x: number, y: number, w: number, size: number, align: "center" | "left", k: number) {
  const pw = r.me ? 24 * k + 4 * k : 0;
  const full = displayName(r);
  g.font = `${size}px ${FONT}`;
  // un nome lungo prima si stringe un po', poi si tronca
  if (g.measureText(full).width > w - pw) size = Math.max(size * 0.82, Math.min(size, (size * (w - pw)) / g.measureText(full).width));
  const s = fit(full, w - pw, size);
  g.font = `${size}px ${FONT}`;
  const tw = g.measureText(s).width;
  const x0 = align === "center" ? x - (tw + pw) / 2 : x;
  text(s, x0, y, size, r.name ? INK : MUTED, { stroke: 0, align: "left" });
  if (r.me) pill(x0 + tw + 4 * k, y, k);
}

function crown(x: number, y: number, k: number) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.beginPath();
  g.moveTo(-11, 6);
  g.lineTo(-12, -5);
  g.lineTo(-6, 0);
  g.lineTo(0, -8);
  g.lineTo(6, 0);
  g.lineTo(12, -5);
  g.lineTo(11, 6);
  g.closePath();
  g.fillStyle = "#ffd23f";
  g.fill();
  g.lineWidth = 2.2;
  g.lineJoin = "round";
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = "#ff4f8b";
  g.beginPath();
  g.arc(0, 2, 2, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// podio dei primi 3: 2° a sinistra, 1° al centro più alto, 3° a destra; base = linea su cui poggiano
function podium(rows: Row[], cx: number, base: number, w: number, k: number) {
  const gap = 6 * k;
  const cw = (w - gap * 2) / 3.1;
  const order = [1, 0, 2];
  const hs = [44, 30, 20];
  let x = cx - w / 2;
  for (const i of order) {
    const colW = i === 0 ? cw * 1.1 : cw;
    const r = rows[i];
    if (r) {
      const h = hs[i] * k;
      const t = base - h;
      rr(x, t, colW, h + 2, [9 * k, 9 * k, 0, 0]);
      g.fillStyle = MEDAL[i];
      g.fill();
      g.lineWidth = 3 * k;
      g.strokeStyle = INK;
      g.stroke();
      // riflesso da giocattolo in vinile
      g.fillStyle = "rgba(255,255,255,0.45)";
      rr(x + 5 * k, t + 4 * k, colW - 10 * k, 4 * k, 2 * k);
      g.fill();
      text(String(i + 1), x + colW / 2, t + h / 2 + 2 * k, (i === 0 ? 24 : 20) * k, "#fff", { stroke: 4 * k });
      text(String(r.score), x + colW / 2, t - 10 * k, 15 * k, r.me ? "#ff4f8b" : INK, { stroke: 0 });
      who(r, x + colW / 2, t - 25 * k, colW + gap - 2, 13 * k, "center", k);
      if (i === 0) crown(x + colW / 2, t - 44 * k, k);
    }
    x += colW + gap;
  }
}

function listRow(r: { rank: number; tag: string; name: string | null; score: number; me?: boolean }, px: number, pw: number, y: number) {
  if (r.me) {
    rr(px + 8, y - 10, pw - 16, 20, 8);
    g.fillStyle = "#ffe0ec";
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = INK;
    g.stroke();
  }
  text(String(r.rank), px + 18, y, 14, MUTED, { stroke: 0, align: "left" });
  const sc = String(r.score);
  g.font = `16px ${FONT}`;
  const sw = g.measureText(sc).width;
  text(sc, px + pw - 18, y, 16, r.me ? "#ff4f8b" : INK, { stroke: 0, align: "right" });
  who(r, px + 46, y, pw - 18 - sw - 10 - 46, 14, "left", 1);
}

// titolo: il podio piccolo poggia sul pavimento del balcone, la tua posizione sulle piastrelle
function drawTitleBoard() {
  if (lb && lb.rows.length) {
    const w = Math.min(240, VW - 40);
    rr(VW / 2 - w / 2 - 8, FLOOR - 74, w + 16, 76, 12);
    g.fillStyle = "rgba(255,244,224,0.88)";
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = INK;
    g.stroke();
    podium(lb.rows, VW / 2, FLOOR, w, 0.72);
  }
  const me = lb?.me;
  if (me?.rank) {
    const inTop = me.rank <= 3;
    const line = inTop ? `sei ${me.rank}° in classifica` : `TU: ${me.rank}° con ${me.score}`;
    text(line, VW / 2, FLOOR + 22, 14, "#fff", { stroke: 3 });
    text("tocca (o spazio) per volare", VW / 2, FLOOR + 48, 13, "#ffe9d6", { stroke: 3 });
  } else text("tocca (o spazio) per volare", VW / 2, FLOOR + 30, 14, "#fff", { stroke: 3 });
}

function drawParts() {
  for (const p of parts) {
    const a = Math.max(0, p.life / p.max);
    g.globalAlpha = p.kind === "smoke" ? a * 0.5 : a;
    g.fillStyle = p.color;
    if (p.kind === "spark") {
      g.strokeStyle = p.color;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      g.stroke();
    } else {
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

function draw() {
  g.setTransform(R, 0, 0, R, 0, 0);
  if (shake > 0) g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawSky();
  drawCity(0.12, 64, 70, 190, "#2a2156", 0);
  drawCity(0.32, 104, 90, 250, "#1f1940", 1);
  // foschia calda sopra i tetti
  g.fillStyle = "rgba(255,140,120,0.08)";
  g.fillRect(0, FLOOR - 120, VW, 120);
  if (state !== "title" || COVER) for (const c of cols) {
    if (c.x < -CW || c.x > VW + CW) continue;
    racket(c.x, c.gy - GAP / 2, 1, c.color, c.spark);
    racket(c.x, c.gy + GAP / 2, -1, c.color, c.spark);
  }
  drawGround();
  drawParts();
  mosquito(state === "title" ? VW / 2 - 6 : ZX, state === "title" ? z.y - 10 : z.y, z.rot, state === "title" ? 1.9 : 1);
  if (flash > 0) {
    g.fillStyle = `rgba(220,255,255,${flash * 0.7})`;
    g.fillRect(-20, -20, VW + 40, VH + 40);
  }
  drawHud();
}

// ---------- bot per screenshot e prove (?bot) ----------
function bot() {
  if (state !== "play") return;
  const next = cols.find((c) => c.x + CW / 2 > ZX - ZR - 4) ?? cols[0];
  const target = next.gy + 22;
  if (z.y > target && z.vy > -60) flap();
}

// ---------- ciclo ----------
let last = performance.now();
let acc = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) {
    acc += dt;
    while (acc >= DT) {
      if (BOT) bot();
      step(DT);
      acc -= DT;
    }
  }
  // disegno interpolato tra gli ultimi due passi fissi: fluido a qualsiasi refresh (60/120/144 Hz)
  const a = paused ? 1 : acc / DT;
  const sy = z.y, sr = z.rot, ss = scroll;
  const xs = cols.map((c) => c.x);
  z.y = z.py + (sy - z.py) * a;
  z.rot = z.prot + (sr - z.prot) * a;
  scroll = pscroll + (ss - pscroll) * a;
  cols.forEach((c) => (c.x = c.px + (c.x - c.px) * a));
  draw();
  z.y = sy;
  z.rot = sr;
  scroll = ss;
  cols.forEach((c, i) => (c.x = xs[i]));
  requestAnimationFrame(frame);
}

layout();
reset();
if (qs.has("via")) {
  // ?via: si salta il titolo (prove headless)
  state = "ready";
} else if (COVER) {
  state = "title";
  cols = [
    { x: 62, px: 62, gy: 300, passed: true, color: PLASTIC[2], spark: 0.1 },
    { x: VW - 62, px: VW - 62, gy: 250, passed: true, color: PLASTIC[0], spark: 1 },
  ];
} else toTitle();
(window as unknown as { zt: unknown }).zt = {
  get state() {
    return state;
  },
  get score() {
    return score;
  },
  press,
};
requestAnimationFrame(frame);
document.fonts?.ready.then(() => layout());
