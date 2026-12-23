/** Words printed in the script (in the script language, not the interface language). */
export const DOC_WORDS = {
  it: { basedOn: "liberamente ispirato a", by: "di", actors: "Interpreti", version: "Versione", untitled: "Titolo dell’opera", continued: "(segue)", noCharacters: "Aggiungi i personaggi dalla scheda, oppure scrivi un nome a inizio riga e premi Tab." },
  en: { basedOn: "freely based on", by: "by", actors: "Cast", version: "Version", untitled: "Title of the play", continued: "(cont’d)", noCharacters: "Add characters from their sheet, or type a name at the start of a line and press Tab." },
};

/** Text for a header or footer field. */
export interface HeaderContext {
  title: string;
  actScene: string;
  page: number;
  pages: number;
  version: string;
  characters: string;
  lang: "it" | "en";
}

export function headerText(field: string, c: HeaderContext): string {
  switch (field) {
    case "title":
      return c.title;
    case "actScene":
      return c.actScene;
    case "page":
      return String(c.page);
    case "pageOfTotal":
      return c.lang === "it" ? `${c.page} di ${c.pages}` : `${c.page} of ${c.pages}`;
    case "version":
      return c.version;
    case "characters":
      return c.characters;
    default:
      return "";
  }
}
