import { beforeEach, describe, expect, it } from "vitest";
import { demoDoc } from "../../model/demo";
import { valuesOf } from "../../model/universe";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";
import { copyOn, copySource, endCopy, pickFader, startCopy, useCopy } from "./copy";

const t = (s: string) => s;
const light = (n: number) => useDoc.getState().doc!.fixtures.find((f) => f.number === n)!;
const row = (n: number) => valuesOf(light(n), useDesk.getState().values);

describe("copying in the Banco", () => {
  beforeEach(() => {
    useDoc.setState({ doc: demoDoc() });
    useCopy.setState({ picked: null, run: null });
    useUi.setState({ selection: [], toast: null });
    useDesk.getState().apply((_, v) => ({ ...v, [light(1).id]: [200, 100, 50, 25], [light(2).id]: [0, 0, 0, 0] }));
  });

  it("copies the selected light on every light clicked, until it is ended", () => {
    useUi.setState({ selection: [light(1).id] });
    startCopy(t);
    copyOn(t, light(2).id);
    copyOn(t, light(3).id);
    expect(row(2)).toEqual([200, 100, 50, 25]);
    expect(row(3)).toEqual([200, 100, 50, 25]);
    expect(useCopy.getState().run!.done).toHaveLength(2);
    expect(endCopy()).toBe(true);
    expect(endCopy()).toBe(false);
  });

  it("copies only the chosen faders, leaving the others", () => {
    pickFader(light(1).id, 2, false);
    pickFader(light(1).id, 0, true);
    expect(useCopy.getState().picked!.indexes).toEqual([0, 2]);
    startCopy(t);
    copyOn(t, light(2).id);
    expect(row(2)).toEqual([200, 0, 50, 0]);
  });

  it("a click on a chosen fader leaves it, a fader of another light starts again", () => {
    pickFader(light(1).id, 0, false);
    pickFader(light(1).id, 0, false);
    expect(useCopy.getState().picked).toBeNull();
    pickFader(light(1).id, 0, false);
    pickFader(light(2).id, 1, true);
    expect(useCopy.getState().picked).toEqual({ id: light(2).id, indexes: [1] });
  });

  it("does not copy a whole light on a different one, and needs exactly one light", () => {
    useUi.setState({ selection: [light(1).id] });
    startCopy(t);
    const before = row(5);
    copyOn(t, light(5).id);
    expect(row(5)).toEqual(before);
    expect(copySource([light(1).id, light(2).id], null)).toBeNull();
    expect(copySource([], null)).toBeNull();
  });
});
