import type { Place } from "../model/edit";

/**
 * The place of the list under the pointer, from the rows on screen (`data-row`: "step" or "group", `data-group`,
 * `data-index`, `data-open`). `whole`: only between the entries of the show (a group is being moved).
 */
export function placeAt(x: number, y: number, whole: boolean): Place | null {
  const list = document.querySelector<HTMLElement>("[data-steplist]");
  const box = list?.getBoundingClientRect();
  if (!list || !box || x < box.left || x > box.right || y < box.top || y > box.bottom) return null;
  const rows = [...list.querySelectorAll<HTMLElement>("[data-row]")];
  let last: Place = { group: null, index: 0 };
  for (const r of rows) {
    const b = r.getBoundingClientRect();
    const group = r.dataset.group || null;
    const index = Number(r.dataset.index);
    const isGroup = r.dataset.row === "group";
    if (group && whole) {
      last = { group: null, index: Number(r.dataset.parent) + 1 };
      if (y < b.bottom) return last;
      continue;
    }
    if (isGroup && !whole) {
      // Its upper quarter is before the group, the rest is inside.
      if (y < b.top + b.height * 0.3) return { group: null, index };
      if (y < b.bottom) return { group: r.dataset.id!, index: r.dataset.open ? 0 : Number(r.dataset.count) };
    } else {
      if (y < b.top + b.height / 2) return { group, index };
      if (y < b.bottom) return isGroup && r.dataset.open ? { group: null, index: index + 1 } : { group, index: index + 1 };
    }
    last = group ? { group: null, index: Number(r.dataset.parent) + 1 } : { group: null, index: index + 1 };
  }
  return last;
}
