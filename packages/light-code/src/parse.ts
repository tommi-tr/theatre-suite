/**
 * Reading the code: from the text to a list of statements, with the place of everything (for the messages and the
 * colours of the editor). One statement per line; a line goes on while a bracket is open. Capitals do not matter.
 *
 *   light(1-4) = fire(speed=0.8)        a target and what it does
 *   night = #102040 * 0.4               a name for a value
 *   flash(x) = max(0, sin(x)) ^ 8       a function of one's own
 *   // a comment
 */

export type TokenKind = "number" | "color" | "string" | "name" | "op" | "comment" | "newline" | "bad";

export interface Token {
  kind: TokenKind;
  /** As written (names in small letters). */
  text: string;
  start: number;
  end: number;
  line: number;
  /** Numbers: the value, with the unit worked out (2s → 2, 50% → 0.5, 120bpm → 0.5 seconds). */
  value?: number;
}

export interface Problem {
  /** Key of the message (messages.ts). */
  code: string;
  params?: Record<string, string | number>;
  /** 1-based. */
  line: number;
  start: number;
  end: number;
}

export class CodeError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.code);
  }
}

/* ------------------------------------------------------------------ */
/* Words                                                                */
/* ------------------------------------------------------------------ */

/** Units, as what a number is multiplied by; bpm and hz are "times": they become the seconds between two of them. */
const UNITS: Record<string, (v: number) => number> = {
  s: (v) => v,
  sec: (v) => v,
  ms: (v) => v / 1000,
  min: (v) => v * 60,
  "%": (v) => v / 100,
  bpm: (v) => (v > 0 ? 60 / v : 0),
  hz: (v) => (v > 0 ? 1 / v : 0),
};

/** What programs that write text put in place of the plain signs. Same length, so places do not move. */
const PLAIN: Record<string, string> = { "×": "*", "·": "*", "÷": "/", "−": "-", "–": "-", "“": '"', "”": '"', "„": '"', "«": '"', "»": '"', "\u00a0": " ", "\t": " " };

const isDigit = (c: string) => c >= "0" && c <= "9";
const isWord = (c: string) => /[\p{L}_]/u.test(c);

export function tokenize(source: string): Token[] {
  const text = source.replace(/[×·÷−–“”„«»\u00a0\t]/g, (c) => PLAIN[c]);
  const out: Token[] = [];
  let i = 0;
  let line = 1;
  let first = true;
  const put = (kind: TokenKind, end: number, extra: Partial<Token> = {}) => {
    out.push({ kind, text: text.slice(i, end), start: i, end, line, ...extra });
    i = end;
    first = false;
  };
  const toEol = () => {
    const e = text.indexOf("\n", i);
    return e < 0 ? text.length : e;
  };
  while (i < text.length) {
    const c = text[i];
    if (c === "\n") {
      put("newline", i + 1);
      line++;
      first = true;
    } else if (c === " " || c === "\r") i++;
    else if (c === "/" && text[i + 1] === "/") put("comment", toEol());
    // The fences around code copied from a chat, and # as a comment (a colour never starts a line).
    else if (first && text.startsWith("```", i)) put("comment", toEol());
    else if (c === "#" && (first || !/[0-9a-f]/i.test(text[i + 1] ?? ""))) put("comment", toEol());
    else if (c === "#") {
      const m = /^#[0-9a-z]+/i.exec(text.slice(i))![0];
      put(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(m) ? "color" : "bad", i + m.length);
    } else if (isDigit(c) || (c === "." && isDigit(text[i + 1] ?? ""))) {
      const m = /^(\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(text.slice(i))![0];
      let end = i + m.length;
      const unit = /^(%|[a-z]+)/i.exec(text.slice(end))?.[0].toLowerCase();
      let value = Number(m);
      if (unit && UNITS[unit]) {
        value = UNITS[unit](value);
        end += unit.length;
      } else if (unit && unit !== "%") {
        put("bad", end + unit.length);
        continue;
      }
      put("number", end, { value });
    } else if (c === '"' || c === "'") {
      const e = text.indexOf(c, i + 1);
      const eol = toEol();
      if (e < 0 || e > eol) put("bad", eol);
      // The name as written in the source, not with the signs replaced.
      else put("string", e + 1, { text: source.slice(i + 1, e) });
    } else if (isWord(c)) {
      let e = i + 1;
      while (e < text.length && (isWord(text[e]) || isDigit(text[e]))) e++;
      put("name", e, { text: text.slice(i, e).toLowerCase() });
    } else {
      const two = text.slice(i, i + 2);
      if (["==", "<=", ">=", "!="].includes(two)) put("op", i + 2);
      else if ("+-*/^()[]=,.;<>".includes(c)) put("op", i + 1);
      else put("bad", i + 1);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Sentences                                                            */
/* ------------------------------------------------------------------ */

interface At {
  start: number;
  end: number;
  line: number;
}

export type Expr = At &
  (
    | { k: "num"; v: number }
    | { k: "color"; hex: string }
    | { k: "str"; v: string }
    | { k: "list"; items: Expr[] }
    | { k: "name"; name: string }
    | { k: "call"; id: number; name: string; args: Arg[] }
    | { k: "op"; op: string; a: Expr; b: Expr }
    | { k: "neg"; a: Expr }
  );

export interface Arg {
  name: string | null;
  value: Expr;
}

/** One light, channel or name inside the brackets of a target: 3, 1-4, "Front left". */
export type Pick = At & ({ k: "num"; from: number; to: number } | { k: "name"; name: string });

export interface Target extends At {
  kind: "light" | "group" | "dmx" | "all";
  picks: Pick[];
  /** `.red`, `.pan`…; null = the whole light. */
  part: string | null;
}

export type Statement = At &
  ({ k: "set"; targets: Target[]; value: Expr } | { k: "let"; name: string; value: Expr } | { k: "def"; name: string; params: { name: string; def: Expr | null }[]; value: Expr });

export const TARGET_WORDS: Record<string, Target["kind"]> = { light: "light", lights: "light", group: "group", groups: "group", dmx: "dmx", all: "all" };

export interface Parsed {
  statements: Statement[];
  problems: Problem[];
  tokens: Token[];
}

export function parse(source: string): Parsed {
  const tokens = tokenize(source);
  const statements: Statement[] = [];
  const problems: Problem[] = [];
  let ids = 0;

  // Lines: a newline inside brackets is not the end of the statement.
  const lines: Token[][] = [];
  let now: Token[] = [];
  let depth = 0;
  const flush = () => {
    if (now.length) lines.push(now);
    now = [];
    depth = 0;
  };
  const code = tokens.filter((x) => x.kind !== "comment");
  code.forEach((x, i) => {
    if (x.kind === "newline") {
      // A bracket left open must not swallow the rest: a line that starts a new statement ends it.
      const next = code.slice(i + 1).findIndex((y) => y.kind === "newline");
      const after = code.slice(i + 1, next < 0 ? undefined : i + 1 + next);
      if (depth <= 0 || (after[0]?.kind === "name" && after[0].text in TARGET_WORDS)) flush();
      return;
    }
    if (x.kind === "op" && x.text === ";" && depth <= 0) return flush();
    if (x.kind === "op" && (x.text === "(" || x.text === "[")) depth++;
    if (x.kind === "op" && (x.text === ")" || x.text === "]")) depth--;
    now.push(x);
  });
  flush();

  for (const l of lines) {
    try {
      statements.push(new Reader(l, () => ++ids).statement());
    } catch (e) {
      if (!(e instanceof CodeError)) throw e;
      problems.push(e.problem);
    }
  }
  return { statements, problems, tokens };
}

class Reader {
  private i = 0;
  constructor(
    private readonly l: Token[],
    private readonly id: () => number,
  ) {}

  private get cur(): Token | undefined {
    return this.l[this.i];
  }
  private is(text: string, ahead = 0): boolean {
    const x = this.l[this.i + ahead];
    return x?.kind === "op" && x.text === text;
  }
  private fail(code: string, at: Token | At | undefined = this.cur, params?: Problem["params"]): never {
    const last = this.l[this.l.length - 1];
    const p = at ?? { start: last.end, end: last.end, line: last.line };
    throw new CodeError({ code, params, line: p.line, start: p.start, end: p.end });
  }
  /** Something else was expected here: says what is wrong with what is there, if it can. */
  private unexpected(): never {
    const c = this.cur;
    if (!c) return this.fail("unfinished");
    if (c.kind === "bad") {
      if (c.text[0] === "#") return this.fail("badColor", c, { text: c.text });
      if (c.text[0] === '"' || c.text[0] === "'") return this.fail("openString", c);
      if (isDigit(c.text[0])) return this.fail("badUnit", c, { text: c.text });
      return this.fail("badSign", c, { text: c.text });
    }
    return this.fail("unexpected", c, { text: c.text });
  }
  private take(text: string): Token {
    if (!this.is(text)) {
      if (text === ")" || text === "]") {
        if (!this.cur) return this.fail("missingClose", undefined, { text });
      }
      return this.unexpected();
    }
    return this.l[this.i++];
  }
  private from(a: At, end = this.l[this.i - 1].end): At {
    return { start: a.start, end, line: a.line };
  }

  statement(): Statement {
    const first = this.cur!;
    if (first.kind === "bad") this.unexpected();
    if (first.kind !== "name") return this.fail("startTarget", first);
    if (!this.l.some((x) => x.kind === "op" && x.text === "=")) return this.fail("noEquals", first);
    if (first.text in TARGET_WORDS) {
      const targets = [this.target()];
      while (this.is(",") || this.is("+")) {
        this.i++;
        targets.push(this.target());
      }
      this.take("=");
      const value = this.whole();
      return { k: "set", targets, value, ...this.from(first) };
    }
    this.i++;
    if (this.is("(")) {
      this.i++;
      const params: { name: string; def: Expr | null }[] = [];
      while (!this.is(")")) {
        const p = this.cur;
        if (p?.kind !== "name") return this.unexpected();
        this.i++;
        let def: Expr | null = null;
        if (this.is("=")) {
          this.i++;
          def = this.expr();
        }
        params.push({ name: p.text, def });
        if (this.is(",")) this.i++;
        else if (!this.is(")")) this.unexpected();
      }
      this.i++;
      this.take("=");
      const value = this.whole();
      return { k: "def", name: first.text, params, value, ...this.from(first) };
    }
    if (!this.is("=")) return this.fail("startTarget", first);
    this.i++;
    const value = this.whole();
    return { k: "let", name: first.text, value, ...this.from(first) };
  }

  /** The rest of the line is one expression. */
  private whole(): Expr {
    const e = this.expr();
    if (this.cur) this.unexpected();
    return e;
  }

  private target(): Target {
    const w = this.cur;
    if (w?.kind !== "name" || !(w.text in TARGET_WORDS)) return this.unexpected();
    this.i++;
    const kind = TARGET_WORDS[w.text];
    const picks: Pick[] = [];
    if (kind !== "all" || this.is("(")) {
      this.take("(");
      while (!this.is(")")) {
        picks.push(this.pick());
        if (this.is(",")) this.i++;
        else if (!this.is(")")) this.unexpected();
      }
      this.take(")");
      if (!picks.length && kind !== "all") return this.fail("emptyTarget", w);
    }
    let part: string | null = null;
    if (this.is(".")) {
      this.i++;
      const p = this.cur;
      if (p?.kind !== "name") return this.unexpected();
      this.i++;
      part = p.text;
    }
    return { kind, picks, part, ...this.from(w) };
  }

  private pick(): Pick {
    const a = this.cur;
    if (a?.kind === "string") {
      this.i++;
      return { k: "name", name: a.text, ...this.from(a) };
    }
    if (a?.kind === "number") {
      this.i++;
      let to = a.value!;
      if (this.is("-")) {
        this.i++;
        const b = this.cur;
        if (b?.kind !== "number") return this.unexpected();
        this.i++;
        to = b.value!;
      }
      return { k: "num", from: a.value!, to, ...this.from(a) };
    }
    // A name without quotes, up to the comma: light(Front left).
    if (a?.kind === "name") {
      const words: string[] = [];
      while (this.cur && !this.is(",") && !this.is(")")) words.push(this.l[this.i++].text);
      return { k: "name", name: words.join(" "), ...this.from(a) };
    }
    return this.unexpected();
  }

  /* Expressions, from the weakest sign to the strongest. */

  expr(): Expr {
    let a = this.sum();
    while (["<", ">", "<=", ">=", "==", "!="].some((o) => this.is(o))) {
      const op = this.l[this.i++].text;
      const b = this.sum();
      a = { k: "op", op, a, b, ...this.from(a) };
    }
    return a;
  }
  private sum(): Expr {
    let a = this.product();
    while (this.is("+") || this.is("-")) {
      const op = this.l[this.i++].text;
      const b = this.product();
      a = { k: "op", op, a, b, ...this.from(a) };
    }
    return a;
  }
  private product(): Expr {
    let a = this.unary();
    while (this.is("*") || this.is("/")) {
      const op = this.l[this.i++].text;
      const b = this.unary();
      a = { k: "op", op, a, b, ...this.from(a) };
    }
    return a;
  }
  private unary(): Expr {
    const s = this.cur;
    if (s && this.is("-")) {
      this.i++;
      const a = this.unary();
      return { k: "neg", a, ...this.from(s) };
    }
    if (this.is("+")) this.i++;
    return this.power();
  }
  private power(): Expr {
    const a = this.atom();
    if (!this.is("^")) return a;
    this.i++;
    const b = this.unary();
    return { k: "op", op: "^", a, b, ...this.from(a) };
  }
  private atom(): Expr {
    const x = this.cur;
    if (!x) return this.fail("unfinished");
    if (x.kind === "number") {
      this.i++;
      return { k: "num", v: x.value!, ...this.from(x) };
    }
    if (x.kind === "color") {
      this.i++;
      return { k: "color", hex: x.text, ...this.from(x) };
    }
    if (x.kind === "string") {
      this.i++;
      return { k: "str", v: x.text, ...this.from(x) };
    }
    if (this.is("(")) {
      this.i++;
      const e = this.expr();
      this.take(")");
      return e;
    }
    if (this.is("[")) {
      this.i++;
      const items: Expr[] = [];
      while (!this.is("]")) {
        items.push(this.expr());
        if (this.is(",")) this.i++;
        else if (!this.is("]")) this.take("]");
      }
      this.i++;
      return { k: "list", items, ...this.from(x) };
    }
    if (x.kind === "name") {
      this.i++;
      if (!this.is("(")) return { k: "name", name: x.text, ...this.from(x) };
      this.i++;
      const args: Arg[] = [];
      while (!this.is(")")) {
        const n = this.cur;
        if (!n) this.take(")");
        const named = n?.kind === "name" && this.is("=", 1);
        if (named) this.i += 2;
        else if (args.some((a) => a.name)) {
          // fire(speed=0,9): the comma separates the arguments, decimals want the point.
          const v = args[args.length - 1].value;
          if (n?.kind === "number" && v.k === "num" && Number.isInteger(v.v) && /^\d/.test(n.text) && !/^\d+\./.test(n.text)) return this.fail("decimalComma", { start: v.start, end: n.end, line: n.line }, { text: `${v.v}.${n.text}` });
          // Otherwise it can only be a word that is on or off (sync, reverse…): compile.ts knows which ones are.
        }
        args.push({ name: named ? n!.text : null, value: this.expr() });
        if (this.is(",")) this.i++;
        else if (!this.is(")")) this.take(")");
      }
      this.i++;
      return { k: "call", id: this.id(), name: x.text, args, ...this.from(x) };
    }
    return this.unexpected();
  }
}
