/** The guides are Markdown files in src/content/guide/. The file name is the address. */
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
  // The Markdown component is rendered by Astro; its type is not useful here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Content: any;
}

const modules = import.meta.glob("../content/guide/*.md", { eager: true }) as Record<
  string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  { frontmatter: GuideMeta; Content: any }
>;

export const guides: Guide[] = Object.entries(modules)
  .map(([path, mod]) => ({
    ...mod.frontmatter,
    slug: path.split("/").pop()!.replace(/\.md$/, ""),
    Content: mod.Content,
  }))
  .sort((a, b) => a.order - b.order);

export function guideBySlug(slug: string): Guide | undefined {
  return guides.find((g) => g.slug === slug);
}
