import { advice, cleanPaste, compile, highlight, messageText, overlay, Play, pretendPad, pretendSound, type Compiled, type Lang } from "@theatre-suite/light-code";
import { STAGE } from "../lib/lamps";

/** The manual of the dynamic memories: the lamps that move, and the box where the code can be tried. */

const page = document.querySelector<HTMLElement>(".lights")!;
const lang = page.dataset.lang as Lang;
const calmMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The colour of a lamp from its four channels: the white is added to the others. */
function paint(el: HTMLElement, u: Uint8Array, k: number) {
  const [r, g, b, w] = u.subarray(k * 4, k * 4 + 4);
  const top = Math.max(r, g, b, w);
  if (!top) return void el.style.removeProperty("--lamp");
  const mix = [r, g, b].map((c, i) => Math.min(255, c + w * [1, 0.93, 0.82][i]));
  const most = Math.max(...mix);
  // The hue at full, and how bright it is as transparency: a dim lamp still has its colour.
  el.style.setProperty("--lamp", `rgb(${mix.map((c) => Math.round((c / most) * 255)).join(" ")} / ${(0.12 + 0.88 * (top / 255) ** 0.7).toFixed(3)})`);
}

class Player {
  private lamps: HTMLElement[];
  private code: Compiled;
  /** What the controller has done so far: here there is none, so one is pretended. */
  private play: Play;
  private since = 0;
  playing = false;
  seen = false;
  constructor(
    readonly el: HTMLElement,
    source: string,
  ) {
    this.lamps = [...el.querySelectorAll<HTMLElement>("i")];
    this.code = compile(source, STAGE);
    this.play = this.fresh();
  }
  private fresh() {
    return new Play(this.code.program, 0, 0, undefined, pretendPad(this.code.program.pad));
  }
  set(code: Compiled) {
    this.code = code;
    this.play = this.play.goOn(code.program);
  }
  start(again = false) {
    if (again || !this.playing) {
      this.since = performance.now();
      this.play = this.fresh();
    }
    this.playing = true;
    this.el.dataset.playing = "";
    wake();
  }
  stop() {
    this.playing = false;
    delete this.el.dataset.playing;
    for (const l of this.lamps) l.style.removeProperty("--lamp");
  }
  draw(now: number) {
    const t = Math.max(0, now - this.since) / 1000;
    this.play.advance(t, pretendSound(t));
    const u = overlay(this.code.program, t, pretendSound(t), new Uint8Array(512), this.play);
    this.lamps.forEach((l, k) => paint(l, u, k));
  }
}

const players: Player[] = [];
let frame = 0;
let last = 0;
function tick(now: number) {
  const on = players.filter((p) => p.playing && p.seen);
  frame = on.length ? requestAnimationFrame(tick) : 0;
  if (now - last < 33) return;
  last = now;
  for (const p of on) p.draw(now);
}
function wake() {
  if (!frame) frame = requestAnimationFrame(tick);
}

const watch = new IntersectionObserver((list) => {
  for (const e of list) {
    const p = players.find((x) => x.el === e.target);
    if (p) p.seen = e.isIntersecting;
  }
  wake();
});
const add = (p: Player) => {
  players.push(p);
  watch.observe(p.el);
  return p;
};

/* ---- the lamps of each function: a click starts and stops them ---- */
for (const el of document.querySelectorAll<HTMLButtonElement>("button.lamps")) {
  const p = add(new Player(el, el.dataset.code!));
  el.addEventListener("click", () => (p.playing ? p.stop() : p.start()));
  if (!calmMotion && !("wait" in el.dataset)) p.start();
}

/* ---- the box ---- */
const box = document.querySelector<HTMLElement>("#prova")!;
const area = box.querySelector("textarea")!;
const paper = box.querySelector("pre")!;
const says = box.querySelector<HTMLElement>(".try__says")!;
const stage = add(new Player(box.querySelector<HTMLElement>(".lamps")!, area.value));
const words = JSON.parse(box.dataset.words!) as { line: string; ok: string };
let speaking = 0;

function ink() {
  paper.replaceChildren(
    ...highlight(area.value).map((p) => {
      const s = document.createElement("span");
      s.dataset.ink = p.ink;
      if (p.sample) s.style.textDecorationColor = p.sample;
      s.textContent = p.text;
      return s;
    }),
    "\n",
  );
}
function read(first = false) {
  ink();
  const code = compile(area.value, STAGE);
  stage.set(code);
  if (!first) stage.start();
  clearTimeout(speaking);
  says.replaceChildren();
  speaking = window.setTimeout(() => {
    const all = [...code.messages, ...advice(code)];
    says.replaceChildren(
      ...all.map((m) => {
        const li = document.createElement("li");
        li.dataset.level = m.level;
        const b = document.createElement("b");
        b.textContent = `${words.line} ${m.line}`;
        li.append(b, ` ${messageText(m, lang)}`);
        return li;
      }),
    );
    if (!all.length && code.controlled.size) says.append(Object.assign(document.createElement("li"), { textContent: words.ok }));
  }, 500);
}
area.addEventListener("input", () => read());
area.addEventListener("paste", (e) => {
  const text = e.clipboardData?.getData("text/plain") ?? "";
  const clean = cleanPaste(text);
  if (clean === text) return;
  e.preventDefault();
  area.setRangeText(clean, area.selectionStart, area.selectionEnd, "end");
  read();
});
box.querySelector("[data-again]")!.addEventListener("click", () => stage.start(true));
box.querySelector("[data-stop]")!.addEventListener("click", () => stage.stop());
read(true);
if (!calmMotion) stage.start();

/* ---- every example goes in the box ---- */
for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-try]"))
  b.addEventListener("click", () => {
    area.value = b.dataset.try!;
    read();
    stage.start(true);
    const r = box.getBoundingClientRect();
    if (r.top < 0 || r.top > innerHeight * 0.6) box.scrollIntoView({ block: "start" });
  });
for (const el of document.querySelectorAll<HTMLButtonElement>("button[disabled]")) el.disabled = false;

/* ---- the instructions for an AI ---- */
for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-copy]"))
  b.addEventListener("click", async () => {
    const was = b.textContent;
    try {
      const text = b.dataset.copy === "code" ? area.value : await (await fetch(b.dataset.copy!)).text();
      await navigator.clipboard.writeText(text);
      b.textContent = b.dataset.done!;
    } catch {
      if (b.dataset.copy !== "code") location.href = b.dataset.copy!;
    }
    setTimeout(() => (b.textContent = was), 2500);
  });

