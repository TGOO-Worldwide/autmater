/**
 * Motor dos cartões da landing AUTMATER.
 *
 * Um único sistema de 124 cartões desenhados num <canvas> fixo. Cada secção
 * define uma "formação" (grelha, relógio, funil, colunas, linha do tempo,
 * baralho) e os cartões seguem-na com física de mola. Tudo corre num só
 * requestAnimationFrame e escreve diretamente no canvas — nada de estado React
 * por frame (ver .claude/skills/animation-performance).
 */

export type FormationId =
  | "hero-grid"
  | "hero-scatter"
  | "clock"
  | "funnel"
  | "priority"
  | "timeline"
  | "deck";
export type AnchorId = "hero" | "features" | "timeline" | "deck";
export type TriggerTarget = Exclude<FormationId, "hero-grid" | "hero-scatter"> | "hero";
export type HeroCounts = [number, number, number];

type RGBA = [number, number, number, number];

export const CARD_COUNT = 124;
const N = CARD_COUNT;

const INK: RGBA = [21, 18, 16, 1];
const CREAM: RGBA = [244, 239, 232, 1];
const ORANGE: RGBA = [255, 107, 0, 1];
const WHITE: RGBA = [255, 255, 255, 1];
const NONE: RGBA = [0, 0, 0, 0];

const ANCHOR_OF: Record<FormationId, AnchorId> = {
  "hero-grid": "hero",
  "hero-scatter": "hero",
  clock: "features",
  funnel: "features",
  priority: "features",
  timeline: "timeline",
  deck: "deck",
};

export const HERO_COUNTS: HeroCounts = [32, 71, 21];
const HERO_SUBS = [4, 10, 3];
const HERO_GAP = 1.6;
/** Largura total da grelha do hero, em células (usada também pelo CSS dos contadores). */
export const HERO_TOTAL_CELLS = HERO_SUBS.reduce((a, b) => a + b, 0) + HERO_GAP * 2;

export const GROUPINGS = [
  { labels: ["Alta", "Média", "Baixa"], counts: [30, 52, 42], subs: [5, 5, 5] },
  { labels: ["E-mail", "WhatsApp", "Site", "Telefone"], counts: [35, 40, 28, 21], subs: [4, 4, 4, 4] },
  { labels: ["Seg", "Ter", "Qua", "Qui", "Sex"], counts: [27, 24, 29, 22, 22], subs: [3, 3, 3, 3, 3] },
] as const;

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assignGroups(counts: readonly number[], seed: number) {
  const rand = mulberry32(seed);
  const perm = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const group = new Array<number>(N);
  const rank = new Array<number>(N);
  let p = 0;
  counts.forEach((c, g) => {
    for (let k = 0; k < c; k++) {
      const idx = perm[p++];
      group[idx] = g;
      rank[idx] = k;
    }
  });
  return { group, rank };
}

const HERO = assignGroups(HERO_COUNTS, 7);
const GROUPS = GROUPINGS.map((g, k) => assignGroups(g.counts, 11 + k));

type Slot = { x: number; y: number; cell: number; groupX: number; groupW: number };

/** Posição de um cartão numa grelha de colunas agrupadas. */
function columnSlot(
  W: number,
  H: number,
  counts: readonly number[],
  subs: readonly number[],
  gap: number,
  g: number,
  rank: number,
  mode: "hero" | "bars",
): Slot {
  const totalCols = subs.reduce((a, b) => a + b, 0) + gap * (counts.length - 1);
  let rows = 0;
  counts.forEach((c, k) => (rows = Math.max(rows, Math.ceil(c / subs[k]))));
  const pitch = 1.12;
  const cell = Math.min(W / totalCols, (H * (mode === "hero" ? 0.98 : 0.8)) / (rows * pitch));
  let x0 = mode === "hero" ? 0 : (W - cell * totalCols) / 2;
  for (let k = 0; k < g; k++) x0 += (subs[k] + gap) * cell;
  const col = rank % subs[g];
  const row = Math.floor(rank / subs[g]);
  const x = x0 + col * cell + cell / 2;
  const py = cell * pitch;
  const y =
    mode === "hero"
      ? H - rows * py + row * py + py / 2
      : H * 0.86 - row * py - py / 2;
  return { x, y, cell, groupX: x0, groupW: subs[g] * cell };
}

interface Target {
  x: number;
  y: number;
  rot: number;
  w: number;
  h: number;
  tilt: number;
  fill: RGBA;
  stroke: RGBA;
  line: RGBA;
}

interface Card {
  i: number;
  r: number[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  w: number;
  h: number;
  tilt: number;
  fill: RGBA;
  stroke: RGBA;
  line: RGBA;
  k: number;
  c: number;
  formation: FormationId;
  pending: FormationId;
  startAt: number;
  lastTx: number;
  hasLast: boolean;
  landed: boolean;
}

type Anchor = { el: HTMLElement; x: number; y: number; w: number; h: number; dx: number; dy: number; seen: boolean };

function set(out: RGBA, c: RGBA, a = c[3]) {
  out[0] = c[0];
  out[1] = c[1];
  out[2] = c[2];
  out[3] = a;
}
function mix(out: RGBA, a: RGBA, b: RGBA, t: number, alpha = 1) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
  out[3] = alpha;
}
function lerpC(cur: RGBA, to: RGBA, f: number) {
  // Ao aparecer do transparente, adota logo a cor de destino (sem "lama" cinzenta).
  if (cur[3] < 0.02) {
    cur[0] = to[0];
    cur[1] = to[1];
    cur[2] = to[2];
  } else {
    cur[0] += (to[0] - cur[0]) * f;
    cur[1] += (to[1] - cur[1]) * f;
    cur[2] += (to[2] - cur[2]) * f;
  }
  cur[3] += (to[3] - cur[3]) * f;
}
function css(c: RGBA) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${c[3].toFixed(3)})`;
}
const QUIET_FRAMES = 45;
const frac = (v: number) => v - Math.floor(v);
const TAU = Math.PI * 2;
function angleDiff(a: number) {
  return ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
}

export interface EngineOptions {
  onHeroProgress?: (counts: HeroCounts, done: boolean) => void;
}

export class CardEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: EngineOptions;
  private cards: Card[] = [];
  private anchors: Partial<Record<AnchorId, Anchor>> = {};
  private triggers: { el: HTMLElement; target: TriggerTarget }[] = [];
  private active: FormationId | null = null;
  private heroMode: "grid" | "scatter" = "grid";
  private executeNext = true;
  private heroRunning = true;
  private heroStartedAt = 0;
  private lastCountsKey = "";
  private lastEmit = 0;
  private groupMode = 0;
  private nowH = 15.7;
  private raf = 0;
  private lastT = 0;
  private time = 0;
  private dpr = 1;
  private vw = 0;
  private vh = 0;
  private reduced = false;
  private pointer = { x: 0, y: 0, on: false, t: 0 };
  private fontFamily = "system-ui, sans-serif";
  private deco: Record<FormationId, number> = {
    "hero-grid": 0,
    "hero-scatter": 0,
    clock: 0,
    funnel: 0,
    priority: 0,
    timeline: 0,
    deck: 0,
  };
  private T: Target = {
    x: 0,
    y: 0,
    rot: 0,
    w: 10,
    h: 12,
    tilt: 0,
    fill: [0, 0, 0, 0],
    stroke: [0, 0, 0, 0],
    line: [0, 0, 0, 0],
  };
  private cleanups: (() => void)[] = [];
  /** Frames seguidos sem nada a mexer; acima de QUIET_FRAMES o motor deixa de desenhar. */
  private quiet = 0;

  constructor(canvas: HTMLCanvasElement, opts: EngineOptions = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível");
    this.ctx = ctx;
    this.opts = opts;
    for (let i = 0; i < N; i++) {
      const rand = mulberry32(1000 + i * 17);
      const r = Array.from({ length: 8 }, () => rand());
      // Rigidez ligeiramente diferente por cartão: o grupo não se mexe como um metrónomo.
      const k = 150 + r[6] * 70;
      this.cards.push({
        i,
        r,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        rot: (r[2] - 0.5) * 1.2,
        vr: 0,
        w: 14,
        h: 16,
        tilt: 0,
        fill: [CREAM[0], CREAM[1], CREAM[2], 0.95],
        stroke: [0, 0, 0, 0],
        line: [INK[0], INK[1], INK[2], 0.3],
        k,
        c: 2 * 0.72 * Math.sqrt(k),
        formation: "hero-grid",
        pending: "hero-grid",
        startAt: 0,
        lastTx: 0,
        hasLast: false,
        landed: false,
      });
    }
  }

  setAnchor(id: AnchorId, el: HTMLElement | null) {
    if (!el) return;
    this.anchors[id] = { el, x: 0, y: 0, w: 0, h: 0, dx: 0, dy: 0, seen: false };
  }
  setTriggers(list: { el: HTMLElement | null; target: TriggerTarget }[]) {
    this.triggers = list.filter((t): t is { el: HTMLElement; target: TriggerTarget } => !!t.el);
  }
  setGroupMode(m: number) {
    this.groupMode = m;
    this.wake();
  }
  setNowHours(h: number) {
    this.nowH = h;
    this.wake();
  }

  /** Volta a desenhar depois de uma pausa (ver `quiet` em frame). */
  private wake() {
    this.quiet = 0;
  }

  /** "Embaralhar": os cartões explodem e ficam espalhados. */
  shuffle() {
    this.heroMode = "scatter";
    this.heroRunning = false;
    this.wake();
  }
  /** "Executar": os cartões voam um a um para as três colunas. */
  execute() {
    this.wake();
    this.heroMode = "grid";
    this.executeNext = true;
    this.heroRunning = true;
    this.heroStartedAt = performance.now() / 1000;
    this.lastCountsKey = "";
    for (const c of this.cards) c.landed = false;
  }

  start() {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reduced = mq.matches;
    const onMq = () => (this.reduced = mq.matches);
    mq.addEventListener("change", onMq);
    this.cleanups.push(() => mq.removeEventListener("change", onMq));

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const onMove = (e: PointerEvent) => {
      if (!fine.matches || e.pointerType !== "mouse") return;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.on = true;
      this.pointer.t = performance.now() / 1000;
      this.wake();
    };
    const onLeave = () => {
      this.pointer.on = false;
      this.wake();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    this.cleanups.push(() => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    });

    const resize = () => {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.vw = this.canvas.clientWidth;
      this.vh = this.canvas.clientHeight;
      this.canvas.width = Math.round(this.vw * this.dpr);
      this.canvas.height = Math.round(this.vh * this.dpr);
      this.wake();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(this.canvas);
    this.cleanups.push(() => ro.disconnect());

    this.fontFamily = getComputedStyle(this.canvas).fontFamily || this.fontFamily;

    // Entrada: os cartões começam acima do ecrã e caem para a grelha do hero.
    for (const c of this.cards) {
      c.x = c.r[0] * this.vw;
      c.y = -40 - c.r[1] * this.vh * 0.9;
    }
    this.heroStartedAt = performance.now() / 1000;
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.cleanups.forEach((f) => f());
    this.cleanups = [];
  }

  private computeActive(): FormationId {
    let target: TriggerTarget = "hero";
    // Em ecrãs estreitos a animação fica no topo e o texto lê-se por baixo dela,
    // por isso o título de cada bloco só ativa a forma quando chega à zona de leitura.
    const line = this.vh * (this.vw <= 900 ? 0.8 : 0.6);
    for (const t of this.triggers) {
      if (t.el.getBoundingClientRect().top < line) target = t.target;
    }
    if (target === "hero") return this.heroMode === "grid" ? "hero-grid" : "hero-scatter";
    return target;
  }

  private delayFor(f: FormationId, c: Card, execute: boolean): number {
    if (this.reduced) return 0;
    switch (f) {
      case "hero-grid":
        // Um a um, com ritmo irregular, como trabalho a ser processado.
        return execute ? 0.12 + c.r[5] * 1.3 : c.r[5] * 0.25;
      case "hero-scatter":
        return c.r[5] * 0.08;
      case "timeline":
        return c.r[3] * 0.45 + c.r[5] * 0.15;
      case "deck":
        return (c.i / N) * 0.45;
      default:
        return c.r[5] * 0.3;
    }
  }

  private setActive(f: FormationId, nowS: number) {
    const execute = f === "hero-grid" && this.executeNext;
    if (f === "hero-grid") this.executeNext = false;
    for (const c of this.cards) {
      c.pending = f;
      c.startAt = nowS + this.delayFor(f, c, execute);
      if (f === "hero-scatter" && !this.reduced && c.formation.startsWith("hero")) {
        // Explosão: impulso para cima e para os lados.
        c.vy -= 500 + c.r[4] * 700;
        c.vx += (c.r[0] - 0.5) * 900;
        c.vr += (c.r[2] - 0.5) * 14;
      }
    }
    this.active = f;
  }

  private target(f: FormationId, c: Card, W: number, H: number, t: number, o: Target) {
    const i = c.i;
    const r = c.r;
    o.rot = 0;
    o.tilt = 0;
    switch (f) {
      case "hero-grid": {
        const g = HERO.group[i];
        const s = columnSlot(W, H, HERO_COUNTS, HERO_SUBS, HERO_GAP, g, HERO.rank[i], "hero");
        o.x = s.x;
        o.y = s.y;
        o.w = s.cell * 0.78;
        o.h = s.cell * 0.9;
        if (g === 0) {
          set(o.fill, INK);
          set(o.stroke, NONE);
          set(o.line, CREAM, 0.45);
        } else if (g === 1) {
          set(o.fill, CREAM);
          set(o.stroke, NONE);
          set(o.line, INK, 0.3);
        } else {
          set(o.fill, ORANGE, 0);
          set(o.stroke, INK, 0.75);
          set(o.line, INK, 0.4);
        }
        return;
      }
      case "hero-scatter": {
        const cell = Math.min(W / HERO_TOTAL_CELLS, (H * 0.98) / (8 * 1.12));
        o.x = (-0.04 + r[0] * 1.08) * W;
        o.y = (-0.5 + r[1] * 1.4) * H;
        o.rot = (r[2] - 0.5) * 1.6;
        o.w = cell * 0.78;
        o.h = cell * 0.9;
        set(o.fill, CREAM, 0.95);
        set(o.stroke, NONE);
        set(o.line, INK, 0.3);
        return;
      }
      case "clock": {
        const spokes = 31;
        const spoke = i % spokes;
        const ring = Math.floor(i / spokes);
        const R = Math.min(W, H) * 0.47;
        const ang = (spoke / spokes) * TAU - Math.PI / 2;
        const rad = R * (0.44 + ring * 0.17);
        o.x = W / 2 + Math.cos(ang) * rad;
        o.y = H / 2 + Math.sin(ang) * rad;
        o.rot = ang + Math.PI / 2;
        o.w = R * (0.07 + ring * 0.011);
        o.h = o.w * 1.22;
        // O ponteiro laranja dá uma volta a cada ~10 s.
        const hand = (t * 0.6) % TAU;
        const behind = (((hand - (ang + Math.PI / 2)) % TAU) + TAU) % TAU;
        const glow = behind < 1.4 ? 1 - behind / 1.4 : 0;
        mix(o.fill, CREAM, ORANGE, glow, 0.94);
        set(o.stroke, NONE);
        set(o.line, INK, 0.3);
        return;
      }
      case "funnel": {
        const S = Math.min(W, H) * 0.26;
        const cx = W * 0.42;
        const cy = H / 2;
        const w = Math.max(7, Math.min(W * 0.026, S * 0.17));
        o.w = w;
        o.h = w * 1.22;
        set(o.stroke, NONE);
        if (i < 44) {
          // Trabalho solto a ser sugado para o agente.
          const p = frac(r[0] + t * 0.08);
          const x0 = W * 0.03;
          const x1 = cx - S * 0.5;
          o.x = x0 + (x1 - x0) * p;
          o.y = cy + (r[1] * 2 - 1) * H * 0.4 * (1 - p * 0.9);
          o.rot = (r[2] - 0.5) * 1.8 * (1 - p);
          const a = p > 0.85 ? (1 - p) / 0.15 : Math.min(1, p / 0.08);
          set(o.fill, CREAM, 0.94 * a);
          set(o.line, INK, 0.3 * a);
        } else {
          // Saída arrumada em cinco filas.
          const j = i - 44;
          const row = j % 5;
          const col = Math.floor(j / 5);
          const xs = cx + S * 0.62;
          // Quantos cartões cabem por fila sem se colarem; os restantes ficam invisíveis.
          const cols = Math.max(5, Math.min(16, Math.floor((W - xs) / (w * 1.7))));
          const q = frac((col % cols) / cols + t * 0.045);
          o.x = xs + q * (W - xs - w);
          o.y = cy + (row - 2) * o.h * 1.45;
          const fade = q > 0.86 ? (1 - q) / 0.14 : Math.min(1, q / 0.06);
          const a = col < cols ? fade : 0;
          set(o.fill, ORANGE, a);
          set(o.line, INK, 0.4 * a);
        }
        return;
      }
      case "priority": {
        const gp = GROUPINGS[this.groupMode];
        const G = GROUPS[this.groupMode];
        const s = columnSlot(W, H, gp.counts, gp.subs, 1.5, G.group[i], G.rank[i], "bars");
        o.x = s.x;
        o.y = s.y;
        o.w = s.cell * 0.78;
        o.h = s.cell * 0.9;
        const prio = GROUPS[0].group[i];
        if (prio === 0) {
          set(o.fill, ORANGE);
          set(o.stroke, NONE);
          set(o.line, INK, 0.45);
        } else if (prio === 1) {
          set(o.fill, CREAM);
          set(o.stroke, NONE);
          set(o.line, INK, 0.3);
        } else {
          set(o.fill, CREAM, 0);
          set(o.stroke, CREAM, 0.6);
          set(o.line, CREAM, 0.35);
        }
        return;
      }
      case "timeline": {
        // Uma fila por agente, um cartão por hora (de 2 em 2 horas em ecrãs estreitos).
        // Os cartões a mais aterram no mesmo lugar e desaparecem: a fila fica limpa.
        const slots = W < 420 ? 12 : 24;
        const row = i % 3;
        const k = Math.floor(i / 3);
        const slot = k % slots;
        const extra = k >= slots;
        const rowH = H / 3;
        const slotW = W / slots;
        const w = Math.max(6, Math.min(slotW * 0.66, rowH * 0.32, 30));
        o.w = w;
        o.h = w * 1.3;
        o.x = (slot + 0.5) * slotW;
        o.y = row * rowH + rowH / 2;
        const hours = 24 / slots;
        const cur = Math.floor(this.nowH / hours);
        const a = extra ? 0 : 1;
        if (slot < cur) {
          set(o.fill, INK, a);
          set(o.stroke, NONE);
          set(o.line, CREAM, 0.4 * a);
        } else if (slot === cur) {
          set(o.fill, ORANGE, a);
          set(o.stroke, NONE);
          set(o.line, INK, 0.4 * a);
        } else {
          set(o.fill, WHITE, 0.6 * a);
          set(o.stroke, INK, 0.3 * a);
          set(o.line, INK, 0.25 * a);
        }
        return;
      }
      case "deck": {
        const w = Math.min(W, H) * 0.4;
        const sc = H / 420;
        o.w = w;
        o.h = w * 1.32;
        o.x = W / 2 + Math.sin(i * 0.9) * 2 * sc;
        o.y = H * 0.5 + (N / 2 - i) * 0.85 * sc;
        o.tilt = 1;
        if (i === N - 1) {
          set(o.fill, INK);
          set(o.stroke, NONE);
        } else {
          set(o.fill, WHITE, 0.05);
          set(o.stroke, WHITE, 0.38);
        }
        set(o.line, NONE);
        return;
      }
    }
  }

  private frame = (ms: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const nowS = ms / 1000;
    const dt = Math.min(this.lastT ? nowS - this.lastT : 1 / 60, 1 / 30);
    this.lastT = nowS;
    if (!this.reduced) this.time += dt;
    else this.time = 1.2; // ponteiro e fluxo parados

    // Âncoras: posição atual e quanto se moveram desde o último frame (scroll).
    let anchorsMoved = false;
    for (const id of Object.keys(this.anchors) as AnchorId[]) {
      const a = this.anchors[id]!;
      const rect = a.el.getBoundingClientRect();
      a.dx = a.seen ? rect.left - a.x : 0;
      a.dy = a.seen ? rect.top - a.y : 0;
      if (a.dx !== 0 || a.dy !== 0 || rect.width !== a.w || rect.height !== a.h) anchorsMoved = true;
      a.x = rect.left;
      a.y = rect.top;
      a.w = rect.width;
      a.h = rect.height;
      a.seen = true;
    }

    const f = this.computeActive();
    if (f !== this.active) {
      this.setActive(f, nowS);
      this.wake();
    }
    if (anchorsMoved) this.wake();

    // Tudo parado (sem scroll, sem rato, cartões assentes numa forma estática):
    // não vale a pena recalcular nem redesenhar 124 cartões a cada frame.
    if (this.quiet > QUIET_FRAMES) return;

    const lerp = 1 - Math.exp(-dt * 9);
    const T = this.T;
    const p = this.pointer;
    const R = 90;
    let energy = 0;

    for (const c of this.cards) {
      if (c.pending !== c.formation) energy += 1000;
      if (c.pending !== c.formation && nowS >= c.startAt) {
        c.formation = c.pending;
        c.hasLast = false;
        c.landed = false;
      }
      const an = this.anchors[ANCHOR_OF[c.formation]];
      if (!an) continue;
      c.x += an.dx;
      c.y += an.dy;
      this.target(c.formation, c, an.w, an.h, this.time, T);
      const tx = an.x + T.x;
      const ty = an.y + T.y;

      // Um cartão que dá a volta no fluxo do funil teletransporta-se (está invisível).
      if (c.hasLast && Math.abs(T.x - c.lastTx) > an.w * 0.3) {
        c.x = tx;
        c.y = ty;
        c.vx = c.vy = 0;
      }
      c.lastTx = T.x;
      c.hasLast = true;

      if (this.reduced) {
        c.x = tx;
        c.y = ty;
        c.rot = T.rot;
        c.vx = c.vy = c.vr = 0;
      } else {
        c.vx += (-c.k * (c.x - tx) - c.c * c.vx) * dt;
        c.vy += (-c.k * (c.y - ty) - c.c * c.vy) * dt;
        c.vr += (-c.k * angleDiff(c.rot - T.rot) - c.c * c.vr) * dt;
        if (p.on) {
          const dx = c.x - p.x;
          const dy = c.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < R * R && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const force = (1 - d / R) ** 2 * 3200;
            c.vx += (dx / d) * force * dt;
            c.vy += (dy / d) * force * dt;
            c.vr += (dx / d) * force * dt * 0.004;
          }
        }
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
      }
      c.w += (T.w - c.w) * lerp;
      c.h += (T.h - c.h) * lerp;
      c.tilt += (T.tilt - c.tilt) * lerp;
      lerpC(c.fill, T.fill, lerp);
      lerpC(c.stroke, T.stroke, lerp);
      lerpC(c.line, T.line, lerp);

      if (c.formation === "hero-grid" && !c.landed) {
        const dx = c.x - tx;
        const dy = c.y - ty;
        if (dx * dx + dy * dy < 16 && c.vx * c.vx + c.vy * c.vy < 3600) c.landed = true;
      }

      energy +=
        Math.abs(c.x - tx) +
        Math.abs(c.y - ty) +
        Math.abs(c.vx) +
        Math.abs(c.vy) +
        Math.abs(c.vr) * 20 +
        Math.abs(c.w - T.w) +
        Math.abs(c.fill[3] - T.fill[3]) * 50;
    }

    for (const k of Object.keys(this.deco) as FormationId[]) {
      const goal = this.active === k ? 1 : 0;
      this.deco[k] += (goal - this.deco[k]) * lerp;
      energy += Math.abs(goal - this.deco[k]) * 50;
    }

    this.reportHero(nowS);
    this.draw();

    // O relógio e o funil mexem-se sempre (a não ser com movimento reduzido).
    const live = !this.reduced && (this.active === "clock" || this.active === "funnel");
    const pointerBusy = p.on && nowS - p.t < 0.6;
    const settled = !live && !this.heroRunning && !pointerBusy && energy < N * 0.3;
    this.quiet = settled ? this.quiet + 1 : 0;
  };

  private reportHero(nowS: number) {
    if (!this.heroRunning || !this.opts.onHeroProgress) return;
    const counts: HeroCounts = [0, 0, 0];
    for (const c of this.cards) if (c.landed && c.formation === "hero-grid") counts[HERO.group[c.i]]++;
    const done =
      counts[0] + counts[1] + counts[2] === N || nowS - this.heroStartedAt > 5 || this.active !== "hero-grid";
    const key = counts.join(",");
    if (done) {
      this.heroRunning = false;
      this.opts.onHeroProgress([...HERO_COUNTS], true);
      return;
    }
    if (key !== this.lastCountsKey && nowS - this.lastEmit > 0.07) {
      this.lastCountsKey = key;
      this.lastEmit = nowS;
      this.opts.onHeroProgress(counts, false);
    }
  }

  private draw() {
    const { ctx, dpr, vw, vh } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const hasRound = typeof ctx.roundRect === "function";

    for (const c of this.cards) {
      const ext = Math.max(c.w, c.h) * 2;
      if (c.y < -ext || c.y > vh + ext || c.x < -ext || c.x > vw + ext) continue;
      if (c.fill[3] < 0.01 && c.stroke[3] < 0.01) continue;
      const cos = Math.cos(c.rot);
      const sin = Math.sin(c.rot);
      const t = c.tilt;
      const a = cos * (1 - t) + 0.866 * t;
      const b = sin * (1 - t) + 0.5 * t;
      const cc = -sin * (1 - t) - 0.866 * t;
      const d = cos * (1 - t) + 0.5 * t;
      ctx.setTransform(a * dpr, b * dpr, cc * dpr, d * dpr, c.x * dpr, c.y * dpr);
      const w = c.w;
      const h = c.h;
      ctx.beginPath();
      if (hasRound) ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.14);
      else ctx.rect(-w / 2, -h / 2, w, h);
      if (c.fill[3] > 0.01) {
        ctx.fillStyle = css(c.fill);
        ctx.fill();
      }
      if (c.stroke[3] > 0.01) {
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = css(c.stroke);
        ctx.stroke();
      }
      if (c.line[3] > 0.01 && w > 8) {
        ctx.fillStyle = css(c.line);
        const lw = Math.max(1, h * 0.06);
        ctx.fillRect(-w * 0.3, -h * 0.28, w * 0.5, lw);
        ctx.fillRect(-w * 0.3, -h * 0.28 + lw * 2.4, w * 0.32, lw);
      }
      if (c.i === N - 1 && this.deco.deck > 0.02) {
        ctx.fillStyle = `rgba(255,107,0,${(this.deco.deck * c.fill[3]).toFixed(3)})`;
        ctx.font = `800 ${Math.round(w * 0.5)}px ${this.fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("A", 0, h * 0.03);
      }
    }
    this.drawDecorations();
  }

  private drawDecorations() {
    const { ctx, dpr } = this;
    const fa = this.anchors.features;
    if (!fa) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const W = fa.w;
    const H = fa.h;

    if (this.deco.clock > 0.02) {
      const R = Math.min(W, H) * 0.47;
      ctx.fillStyle = `rgba(244,239,232,${this.deco.clock.toFixed(3)})`;
      ctx.font = `800 ${Math.round(R * 0.3)}px ${this.fontFamily}`;
      ctx.fillText("24h", fa.x + W / 2, fa.y + H / 2);
    }
    if (this.deco.funnel > 0.02) {
      const S = Math.min(W, H) * 0.26;
      const cx = fa.x + W * 0.42;
      const cy = fa.y + H / 2;
      const s = S * (0.94 + 0.06 * this.deco.funnel);
      ctx.fillStyle = `rgba(255,107,0,${this.deco.funnel.toFixed(3)})`;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") ctx.roundRect(cx - s / 2, cy - s / 2, s, s, s * 0.14);
      else ctx.rect(cx - s / 2, cy - s / 2, s, s);
      ctx.fill();
      ctx.fillStyle = `rgba(21,18,16,${this.deco.funnel.toFixed(3)})`;
      ctx.font = `800 ${Math.round(s * 0.5)}px ${this.fontFamily}`;
      ctx.fillText("A", cx, cy + s * 0.03);
    }
    if (this.deco.priority > 0.02) {
      const gp = GROUPINGS[this.groupMode];
      ctx.fillStyle = `rgba(244,239,232,${(0.6 * this.deco.priority).toFixed(3)})`;
      ctx.font = `600 13px ${this.fontFamily}`;
      gp.labels.forEach((label, g) => {
        const s = columnSlot(W, H, gp.counts, gp.subs, 1.5, g, 0, "bars");
        ctx.fillText(label, fa.x + s.groupX + s.groupW / 2, fa.y + H * 0.86 + 20);
      });
    }
  }
}
