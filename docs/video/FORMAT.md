# Video — the `.tvideo` file, format 1

A **zip** with `show.json` and the pictures of the show. No backward-compatibility promise until the first public
release. Code: `crates/projection/src/tvideo.rs` (zip, atomic save), `packages/projection/src/types.ts` (every field,
commented) and `parse.ts` (defaults, limits, unknown fields kept).

| Entry | Content |
|---|---|
| `show.json` | the show, UTF-8 JSON, first entry, deflated |
| `images/<hash>.<ext>` | pictures and slides; the name is the start of their SHA-256, so the same picture is there once |
| `thumbs/<name>.jpg` | pictures of the list |

- **Videos stay outside**, in the folder of the show (`video/` when Video copies them): path relative to the
  `.tvideo`, with `/`, plus SHA-256. A video outside that folder is not played.
- Writing is atomic (temporary file, then rename); unchanged parts are copied without recompressing. Entries and
  fields that are not known are kept. A higher `formatVersion` is refused with a message.

## `show.json`

```json
{
  "format": "theatre.video", "formatVersion": 1, "id": "…", "title": "La locandiera",
  "transition": { "type": "dissolve", "duration": 1 },
  "color": { "brightness": 0, "contrast": 0, "temperature": 0, "saturation": 0 },
  "safety": { "image": null, "fade": 1 }, "blackFade": 2,
  "textStyles": [{ "id": "surtitle", "name": "", "font": "sans", "size": 5.5, "position": "bottom" }],
  "outputs": [{ "id": "main", "shows": "program", "monitor": null, "corners": [[0,0],[1,0],[1,1],[0,1]], "masks": [] }],
  "entries": [
    { "id": "s1", "kind": "image", "name": "Locanda", "image": { "part": "images/ab….png", "width": 1920, "height": 1080 } },
    { "id": "g1", "kind": "group", "name": "Sopratitoli", "source": null, "auto": null, "loop": false,
      "steps": [{ "id": "t1", "kind": "text", "layer": "titles", "text": { "text": "…", "style": "surtitle" } }] }
  ]
}
```

- **entries**: steps, or groups of steps (one level only). Ids are stable: Cue refers to them.
- **kind** of a step: `image`, `video`, `color`, `text`, `timer`, `camera`, `black`, `live`; each has the object of its
  name (`video` also has `play`: in, out, volume, speed, `end` = `hold`/`black`/`loop`, fades).
- **layer**: `background`, `overlay`, `titles`. **outputs**: ids, or `null` for every screen.
- **transition**, **color** of a step: `null` = the ones of the show. Types: `cut`, `dissolve`, `black`, `wipe`, `push`, `iris`.
- **follow**: `null` or `{ "when": "after" | "end", "seconds": n }`.
- **source** of a group: `{ "type": "pptx" | "pdf", "path", "sha256" }`; its steps have `slide` (PowerPoint's id of the
  slide, number, title and notes as they were), used by "Update slides".
- Sizes and positions are fractions of the picture; text sizes are % of its height; times are seconds.
