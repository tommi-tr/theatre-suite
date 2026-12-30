/**
 * One actor's answers: every tap is shown at once and saved by itself; only what changed is sent.
 *
 * With the link of the group the page is usable at once, without asking who it is first: the taps
 * wait here in a draft. The person is created as soon as there is an answer and we know what to call
 * them: the character is enough, and a nickname is asked only when the character does not say who.
 */
import { api, ApiProblem } from "./client";
import { LIMITS, type ActorView, type PersonPatch } from "../lib/prove/model";

const merge = (a: PersonPatch, b: PersonPatch): PersonPatch => ({ ...a, ...b, ...(a.answers || b.answers ? { answers: { ...a.answers, ...b.answers } } : {}) });

export class ActorStore {
  token: string;
  private base: ActorView | null = null;
  private pending: PersonPatch | null = null;
  private sending: PersonPatch | null = null;
  private joining = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();
  problem = "";
  /** `draft` = nothing can be saved yet, because we do not know who is answering. */
  save: "saved" | "saving" | "waiting" | "draft" = "saved";
  view: ActorView | null = null;
  /** "I have no character": a nickname is needed. */
  noRole = false;
  /** The name typed when the character is not enough. */
  nick = "";
  /** The server says that this name already belongs to someone. */
  refused = false;

  constructor(token: string) {
    this.token = token;
  }

  subscribe(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  /** Has this device already said who it is? */
  get joined(): boolean {
    return !!this.base?.me;
  }

  private emit(): void {
    this.view = this.base;
    if (this.base) {
      const patch = merge(this.sending ?? {}, this.pending ?? {});
      const me = this.base.me ?? { id: "", name: "", roles: [], answers: {} };
      const answers = { ...me.answers };
      for (const [d, a] of Object.entries(patch.answers ?? {})) {
        if (a) answers[d] = a;
        else delete answers[d];
      }
      this.view = { ...this.base, me: { ...me, name: patch.name ?? me.name, roles: patch.roles ?? me.roles, answers } };
    }
    for (const f of this.listeners) f();
  }

  /** What a person with these characters is called: "" when someone else already plays one of them. */
  private nameFrom(roles: string[]): string {
    const mine = this.base?.characters.filter((c) => roles.includes(c.id)) ?? [];
    return mine.some((c) => c.taken) ? "" : mine.map((c) => c.name).join(", ").slice(0, LIMITS.name).trim();
  }

  /** Must the page ask for a nickname? */
  get needsNick(): boolean {
    if (!this.base || this.joined) return false;
    const roles = this.pending?.roles ?? [];
    return this.noRole || !this.base.characters.length || this.refused || (roles.length > 0 && !this.nameFrom(roles));
  }

  get dirty(): boolean {
    return !!this.pending || !!this.sending;
  }

  async refresh(): Promise<void> {
    if (this.sending || this.joining) return;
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
    if (this.joined) {
      this.save = "saving";
      this.emit();
      this.schedule(400);
    } else {
      this.save = "draft";
      this.emit();
      void this.tryJoin();
    }
  }

  setRoles(roles: string[]): void {
    const me = this.view?.me;
    this.noRole = false;
    // A name that came from the characters follows them; one chosen by hand stays.
    const follows = this.joined && !!me?.name && me.name === this.nameFrom(me.roles);
    const name = follows ? this.nameFrom(roles) : "";
    if (!this.joined) this.refused = false;
    this.edit({ roles, ...(name ? { name } : {}) });
  }

  setNoRole(): void {
    this.noRole = !this.noRole;
    this.refused = false;
    this.edit({ roles: [] });
  }

  setNick(name: string): void {
    this.nick = name.trim();
    this.refused = false;
    this.edit({});
  }

  /** Creates the person when there is a name and something to save. */
  private async tryJoin(): Promise<void> {
    if (this.joined || this.joining || !this.base) return;
    const name = this.needsNick ? this.nick : this.nameFrom(this.pending?.roles ?? []);
    const answered = Object.values(this.pending?.answers ?? {}).some(Boolean);
    if (!name || this.refused || (!answered && this.base.dates.length > 0)) return;
    await this.join({ name });
  }

  /** `person` = a name the organiser had prepared. */
  async join(body: { name: string } | { person: string }): Promise<void> {
    if (this.joining) return;
    this.joining = true;
    this.save = "saving";
    this.emit();
    try {
      const r = await api<{ view: ActorView; token: string }>("people", "POST", this.token, body);
      this.token = r.token;
      this.base = r.view;
      this.problem = "";
      this.joining = false;
      // Characters already given by the organiser stay, if nothing else was chosen here.
      if (this.pending && !this.pending.roles?.length) delete this.pending.roles;
      if (this.pending && Object.keys(this.pending).length) this.schedule(0);
      else {
        this.pending = null;
        this.save = "saved";
      }
    } catch (e) {
      const p = e as ApiProblem;
      this.joining = false;
      this.save = "draft";
      if (p.code === "name_taken") {
        this.refused = true;
        this.nick = "";
        void this.refresh();
      } else {
        this.problem = p.code;
        if (p.status === 0 || p.status >= 500) this.schedule(4000);
      }
    }
    this.emit();
  }

  private schedule(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void (this.joined ? this.flush() : this.tryJoin()), ms);
  }

  async flush(leaving = false): Promise<void> {
    if (!this.joined) return;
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
      if (p.code === "name_taken") {
        // Only the name that followed the character is refused: everything else goes again without it.
        const { name: _, ...rest } = merge(this.sending ?? {}, this.pending ?? {});
        this.pending = rest;
        this.sending = null;
        this.schedule(0);
        this.emit();
        return;
      }
      this.problem = p.code;
      const refused = p.status === 400 || p.status === 404;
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

  leave = () => api("people", "DELETE", this.token, {});
}
