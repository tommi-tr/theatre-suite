import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { APPS } from "../lib/apps";
import { GUIDES, guideOf, pagesOf } from "./index";

const site = fileURLToPath(new URL("../../", import.meta.url));
const pages = (app: string) => `${site}src/pages/app/${app}/istruzioni/`;

describe.each(GUIDES)("guide of $app", (guide) => {
  const slugs = pagesOf(guide).map((c) => c.slug);
  const source = (slug: string) => readFileSync(`${pages(guide.app)}${slug}.astro`, "utf8");

  it("belongs to one app of the site", () => {
    expect(APPS.map((a) => a.slug)).toContain(guide.app);
    expect(guideOf(guide.app)).toBe(guide);
  });

  it("has one page for every chapter, and no page outside the list", () => {
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(readdirSync(pages(guide.app)).sort()).toEqual(slugs.map((s) => `${s}.astro`).sort());
  });

  it.each(slugs)("%s says its own name and uses pictures that exist", (slug) => {
    const text = source(slug);
    expect(/<Guide\b[^>]*\sslug="([^"]+)"/.exec(text)?.[1]).toBe(slug);
    const shots = text.match(/<Shot\b[^>]*>/g) ?? [];
    for (const shot of shots) {
      const name = /\sname="([^"]+)"/.exec(shot)?.[1];
      expect(name, `The name of a picture must be written in the page: ${shot}`).toBeTruthy();
      const file = `public/guide/${guide.app}/${name}.webp`;
      expect(existsSync(site + file), `Missing picture: ${file}`).toBe(true);
    }
  });
});

it("every app with chapters is registered", () => {
  const written = APPS.filter((a) => existsSync(pages(a.slug))).map((a) => a.slug);
  expect(GUIDES.map((g) => g.app).sort()).toEqual(written.sort());
});
