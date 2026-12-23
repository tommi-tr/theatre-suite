/**
 * The session as the organiser sees it, while the actors are answering and maybe another device of
 * the organiser is open too.
 *
 * Every change is a function on the document. It is shown at once and kept in a queue until the
 * server has it. If the server says that the document has moved in the meantime, the same changes
 * are applied to the fresh one: nobody's work is lost. People and answers are separate and always
 * come from the server.
 */
import { api, ApiProblem } from "./client";
import type { OrganiserPerson, OrganiserView, PersonPatch, SessionDoc } from "../lib/prove/model";

export type DocChange = (doc: SessionDoc) => SessionDoc;
export type SaveState = "saved" | "saving" | "waiting";

export class OrganiserStore {
  readonly token: string;
  private base: OrganiserView | null = null;
  private queue: DocChange[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private working: Promise<void> | null = null;
  private listeners = new Set<() => void>();
  /** Problem to show: "not_found" closes the page, the others are temporary. */
  problem = "";
  save: SaveState = "saved";
  view: OrganiserView | null = null;
  /** Counts the changes made here: an "undo" is offered only until the next one. */
  changes = 0;

  constructor(token: string) {
    this.token = token;
  }

  subscribe(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private emit(): void {
    if (this.base) this.view = { ...this.base, doc: this.queue.reduce((d, f) => f(d), this.base.doc) };
    for (const f of this.listeners) f();
  }

  private take(view: OrganiserView): void {
    // An answer that comes late never goes back over a newer document.
    if (!this.base || view.rev >= this.base.rev) this.base = view;
  }

  get dirty(): boolean {
    return this.queue.length > 0 || !!this.working;
  }

  async refresh(): Promise<void> {
    if (this.working) return;
    try {
      const { view } = await api<{ view: OrganiserView }>("session", "GET", this.token);
      this.take(view);
      if (this.problem === "offline" || this.problem === "storage") this.problem = "";
    } catch (e) {
      this.problem = (e as ApiProblem).code;
    }
    this.emit();
  }

  change(f: DocChange): void {
    this.queue.push(f);
    this.changes += 1;
    this.save = "saving";
    this.emit();
    this.schedule(500);
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** Sends what is waiting; resolves when the server has everything (or cannot be reached). */
  async flush(publish = false): Promise<boolean> {
    clearTimeout(this.timer);
    while (this.working) await this.working;
    if (!this.queue.length && !publish) return true;
    let ok = false;
    this.working = this.send(publish).then((r) => {
      ok = r;
    });
    await this.working;
    this.working = null;
    if (ok && this.queue.length) this.schedule(200);
    this.save = this.queue.length ? (ok ? "saving" : "waiting") : "saved";
    this.emit();
    return ok;
  }

  private async send(publish: boolean): Promise<boolean> {
    for (let turn = 0; turn < 6 && this.base; turn++) {
      const n = this.queue.length;
      const doc = this.queue.reduce((d, f) => f(d), this.base.doc);
      try {
        const { view } = await api<{ view: OrganiserView }>("session", "PUT", this.token, { rev: this.base.rev, doc, publish });
        this.queue.splice(0, n);
        this.take(view);
        this.problem = "";
        return true;
      } catch (e) {
        const p = e as ApiProblem;
        if (p.code === "conflict") {
          this.take(p.body.view as OrganiserView);
          continue;
        }
        this.problem = p.code;
        // What the server refuses will be refused again: back to what is saved, and say so.
        if (p.status === 400 || p.status === 413) this.queue.splice(0, n);
        else if (p.code !== "not_found") this.schedule(5000);
        return false;
      }
    }
    this.schedule(1000);
    return false;
  }

  /** Changes on people go straight to the server, each on its own. */
  private async people<T extends { view: OrganiserView }>(what: "people" | "links", method: string, body: unknown): Promise<T> {
    // Dates or characters just added must be there before an answer can refer to them.
    if (this.dirty) await this.flush();
    const r = await api<T>(what, method, this.token, body);
    this.take(r.view);
    this.emit();
    return r;
  }

  /** Shows the correction at once; if the server refuses it, the fresh data puts it back. */
  async editPerson(id: string, patch: PersonPatch): Promise<void> {
    if (this.base) {
      const apply = (p: OrganiserPerson): OrganiserPerson => {
        const answers = { ...p.answers };
        for (const [d, a] of Object.entries(patch.answers ?? {})) {
          if (a) answers[d] = a;
          else delete answers[d];
        }
        return { ...p, name: patch.name ?? p.name, roles: patch.roles ?? p.roles, answers };
      };
      this.base = { ...this.base, people: this.base.people.map((p) => (p.id === id ? apply(p) : p)) };
      this.emit();
    }
    try {
      await this.people("people", "PATCH", { person: id, ...patch });
    } catch (e) {
      await this.refresh();
      throw e;
    }
  }

  addPerson = (name: string) => this.people<{ view: OrganiserView; person: string }>("people", "POST", { name });
  removePerson = (person: string) => this.people("people", "DELETE", { person });
  newLink = (body: { person: string } | { actors: true }) => this.people<{ view: OrganiserView; token: string }>("links", "POST", body);
  deleteAll = () => api("session", "DELETE", this.token, {});
}
