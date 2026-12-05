import type { Lang } from "../i18n";

/** The guides are Markdown files in src/content/guide/ (Italian) and src/content/guide/en/ (English). The file name is the address. */
export interface GuideMeta {
  title: string;
  /** One sentence under the title. */
  description: string;
  /** Group shown above the title ("Per iniziare"). */
  section: string;
  /** Order in the list of guides. */
  order: number;
  /** File name (without .md) of the guide to read next. */
  next?: string;
}

export interface Guide extends GuideMeta {
  slug: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Content: any;
}

type Mods = Record<string, { frontmatter: GuideMeta; Content: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any

const it = import.meta.glob("../content/guide/*.md", { eager: true }) as Mods;
const en = import.meta.glob("../content/guide/en/*.md", { eager: true }) as Mods;

function build(modules: Mods): Guide[] {
  return Object.entries(modules)
    .map(([path, mod]) => ({ ...mod.frontmatter, slug: path.split("/").pop()!.replace(/\.md$/, ""), Content: mod.Content }))
    .sort((a, b) => a.order - b.order);
}

const all: Record<Lang, Guide[]> = { it: build(it), en: build(en) };

export function guidesFor(lang: Lang): Guide[] {
  return all[lang];
}

export function guideBySlug(lang: Lang, slug: string): Guide | undefined {
  return all[lang].find((g) => g.slug === slug);
}
