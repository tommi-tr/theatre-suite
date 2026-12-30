import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { docWith, light } from "../../model/testkit";
import { LightCards, type Density } from "./Faders";

describe("the cards of the lights", () => {
  // As in a real show file: the numbers follow neither the file nor the addresses.
  const numbers = [8, 9, 12, 13, 10, 11, 14];
  const doc = docWith(numbers.map((_, i) => light(`l${i}`, "pc", i + 1)));
  const fixtures = doc.fixtures.map((f, i) => ({ ...f, number: numbers[i] }));
  it.each<Density>(["extended", "compact", "narrow"])("are in the order of their numbers: %s", (density) => {
    const nothing = () => {};
    const html = renderToStaticMarkup(createElement(LightCards, { fixtures, values: {}, selection: [], density, units: "dmx", onSelect: nothing, onChannel: nothing, onIntensity: nothing } as never));
    expect([...html.matchAll(/gv-lcard__num">(\d+)</g)].map((m) => Number(m[1]))).toEqual([8, 9, 10, 11, 12, 13, 14]);
  });
});
