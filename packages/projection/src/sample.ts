/** A small show for the tests. */
import { newGroup, newOutput, newShow, newStep } from "./defaults";
import type { Show, Step } from "./types";

export const image = (id: string, extra: Partial<Step> = {}): Step => newStep("image", id, { id, image: { part: `images/${id}.png`, width: 1920, height: 1080 }, ...extra });
export const video = (id: string, duration = 10, extra: Partial<Step> = {}): Step => newStep("video", id, { id, video: { path: `video/${id}.mp4`, sha256: "", size: 1, duration, width: 1920, height: 1080 }, ...extra });
export const text = (id: string, extra: Partial<Step> = {}): Step => newStep("text", id, { id, text: { text: id, style: "surtitle" }, ...extra });

export function sampleShow(): Show {
  const s = newShow("La locandiera");
  s.outputs = [newOutput("main", "Proiettore"), newOutput("side", "Laterale")];
  s.entries = [
    image("a"),
    video("v", 10),
    text("t1"),
    text("t2"),
    newGroup("Giro", [image("g1"), image("g2", { skip: true }), image("g3")], { id: "loop", auto: 5, loop: true }),
    newGroup("Slide", [image("p1"), image("p2")], { id: "ppt", auto: 4 }),
    image("z"),
  ];
  return s;
}
