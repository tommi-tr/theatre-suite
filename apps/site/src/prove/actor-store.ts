/** One actor's answers: every tap is shown at once and saved by itself; only what changed is sent. */
import { api, ApiProblem } from "./client";
import type { ActorView, PersonPatch } from "../lib/prove/model";

const merge = (a: PersonPatch, b: PersonPatch): PersonPatch => ({ ...a, ...b, ...(a.answers || b.answers ? { answers: { ...a.answers, ...b.answers } } : {}) });

export class ActorStore {
  token: string;
  private base: ActorView | null = null;
  private pending: PersonPatch | null = null;
  private sending: PersonPatch | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  problem = "";
  save: "saved" | "saving" | "waiting" = "saved";
  view: ActorView | null = null;

  constructor(token: string) {
    this.token = token;
  }

  subscribe(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private emit(): void {
    this.view = this.base;
    const patch = merge(this.sending ?? {}, this.pending ?? {});
    if (this.base?.me) {
      const answers = { ...this.base.me.answers };
      for (const [d, a] of Object.entries(patch.answers ?? {})) {
        if (a) answers[d] = a;
        else delete answers[d];
      }
      this.view = { ...this.base, me: { ...this.base.me, name: patch.name ?? this.base.me.name, roles: patch.roles ?? this.base.me.roles, answers } };
    }
    for (const f of this.listeners) f();
  }

  get dirty(): boolean {
    return !!this.pending || !!this.sending;
  }

  async refresh(): Promise<void> {
    if (this.sending) return;
    try {
      this.base = (await api<{ view: ActorView }>("session", "GET", this.token)).view;
      if (this.problem === "offline" || this.problem === "storage") this.problem = "";
    } catch (e) {
      this.problem = (e as ApiProblem).code;
    }
    this.emit();
  }

  edit(patch: PersonPatch): void {
    this.pending = merge(this.pending ?? {}, patch);
    this.save = "saving";
    this.emit();
    this.schedule(400);
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  async flush(leaving = false): Promise<void> {
    clearTimeout(this.timer);
    if (!this.pending || (this.sending && !leaving)) return;
    this.sending = this.pending;
    this.pending = null;
    try {
      this.base = (await api<{ view: ActorView }>("people", "PATCH", this.token, this.sending, leaving)).view;
      this.sending = null;
      this.problem = "";
      this.save = this.pending ? "saving" : "saved";
      if (this.pending) this.schedule(50);
    } catch (e) {
      const p = e as ApiProblem;
      this.problem = p.code;
      const refused = p.status === 400 || p.status === 404 || p.code === "name_taken";
      this.pending = refused ? this.pending : merge(this.sending ?? {}, this.pending ?? {});
      this.sending = null;
      this.save = this.pending ? "waiting" : "saved";
      if (this.pending) this.schedule(4000);
    }
    this.emit();
  }

  /** A new name goes at once, because the answer may be "already taken". */
  async rename(name: string): Promise<void> {
    this.base = (await api<{ view: ActorView }>("people", "PATCH", this.token, { name })).view;
    this.emit();
  }

  async join(body: { name: string } | { person: string }): Promise<string> {
    const r = await api<{ view: ActorView; token: string }>("people", "POST", this.token, body);
    this.token = r.token;
    this.base = r.view;
    this.problem = "";
    this.emit();
    return r.token;
  }

  leave = () => api("people", "DELETE", this.token, {});
}
