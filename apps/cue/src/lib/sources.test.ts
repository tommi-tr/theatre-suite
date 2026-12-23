import { describe, expect, it } from "vitest";
import { newShow } from "../model/show";
import { movePaths } from "./sources";

describe("the files of a show saved in another folder", () => {
  const at = "/home/ada/Locandiera/Serata.tcue";
  const show = {
    ...newShow("Prova"),
    sources: [{ id: "a", app: "granvelo" as const, path: "Luci/Luci.granvelo" }],
    script: { kind: "pdf" as const, part: "script.pdf", fileName: "x.bardo", sha256: "", pageCount: 1, bardo: { path: "../Copioni/x.bardo", sha256: "1" } },
  };

  it("finds them again from there", async () => {
    const moved = await movePaths(show, at, "/home/ada/Copie/Serata.tcue");
    expect(moved.sources[0].path).toBe("../Locandiera/Luci/Luci.granvelo");
    expect(moved.script?.bardo?.path).toBe("../Copioni/x.bardo");
  });

  it("makes absolute paths relative at the first save, and leaves the rest alone", async () => {
    const fresh = { ...show, sources: [{ id: "a", app: "granvelo" as const, path: "/home/ada/Locandiera/Luci.granvelo" }], script: null };
    expect((await movePaths(fresh, null, at)).sources[0].path).toBe("Luci.granvelo");
    expect(await movePaths(show, at, "/home/ada/Locandiera/Copia.tcue")).toBe(show);
  });
});
