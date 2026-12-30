import { describe, expect, it, vi } from "vitest";
import { makeT } from "@theatre-suite/core";
import { DICTS } from "../i18n";
import { demoDoc } from "../model/demo";
import { emptyValues } from "../model/desk";
import { phoneView, plotMarkup, runPhoneCommand, type PhoneHandlers, type PhoneInputs } from "./phone";

const t = makeT(DICTS, "it");
const inputs = (over: Partial<PhoneInputs> = {}): PhoneInputs => ({
  doc: demoDoc(),
  values: emptyValues(demoDoc()),
  mode: "desk",
  lang: "it",
  units: "dmx",
  locked: false,
  blindMemoryId: null,
  grandMaster: 255,
  show: { liveId: null, readyId: null, fading: false, paused: false, emergency: false, dark: false },
  output: "sim",
  ...over,
});
const handlers = (): PhoneHandlers => ({
  go: vi.fn(),
  back: vi.fn(),
  pause: vi.fn(),
  setChannel: vi.fn(),
  setIntensity: vi.fn(),
  setGroup: vi.fn(),
  setGrandMaster: vi.fn(),
});

describe("phone view", () => {
  it("lists every light with its DMX addresses and channels", () => {
    const doc = demoDoc();
    const v = phoneView(inputs(), t);
    expect(v.open).toBe(true);
    expect(v.lights).toHaveLength(doc.fixtures.length);
    const withAddr = v.lights.find((l) => l.addr0 !== null)!;
    expect(withAddr.ch[0].a).toBe(withAddr.addr0);
    expect(withAddr.ch.length).toBe(doc.fixtures.find((f) => f.id === withAddr.id)!.channels.length);
    expect(v.groups).toHaveLength(doc.groups.length);
    expect(v.deskLive).toBe(true);
  });
  it("is empty without a show and not live while the stage is being built", () => {
    expect(phoneView(inputs({ doc: null }), t).lights).toEqual([]);
    expect(phoneView(inputs({ mode: "stage" }), t).deskLive).toBe(false);
  });
});

describe("phone commands", () => {
  const ctx = { mode: "desk" as const, locked: false, emergency: false };
  it("moves a channel, clamped to 0–255", () => {
    const h = handlers();
    expect(runPhoneCommand({ action: "ch", id: "fx-01", i: 2, v: 300 }, ctx, h)).toBe(true);
    expect(h.setChannel).toHaveBeenCalledWith("fx-01", 2, 255);
  });
  it("refuses faders with Lock, in emergency or outside Desk and Show", () => {
    const h = handlers();
    expect(runPhoneCommand({ action: "gm", v: 10 }, { ...ctx, locked: true }, h)).toBe(false);
    expect(runPhoneCommand({ action: "gm", v: 10 }, { ...ctx, emergency: true }, h)).toBe(false);
    expect(runPhoneCommand({ action: "gm", v: 10 }, { ...ctx, mode: "stage" }, h)).toBe(false);
    expect(h.setGrandMaster).not.toHaveBeenCalled();
  });
  it("GO only in Show", () => {
    const h = handlers();
    expect(runPhoneCommand({ action: "go" }, ctx, h)).toBe(false);
    expect(runPhoneCommand({ action: "go" }, { ...ctx, mode: "show" }, h)).toBe(true);
    expect(h.go).toHaveBeenCalledOnce();
  });
  it("ignores malformed commands", () => {
    const h = handlers();
    expect(runPhoneCommand({ action: "in", id: "fx-01", v: Number.NaN }, ctx, h)).toBe(false);
    expect(runPhoneCommand({ action: "nope" } as never, ctx, h)).toBe(false);
  });
});

describe("the light plot on the phone", () => {
  it("is one drawing with every light, in the colours the page gives it", async () => {
    const doc = demoDoc();
    const html = await plotMarkup(doc, t, "it");
    expect(html.startsWith("<svg")).toBe(true);
    for (const f of doc.fixtures) expect(html).toContain(`data-light="${f.id}"`);
    expect(html).toContain("var(--gp-ink)");
    expect(html).not.toMatch(/Courier/);
  });
});
