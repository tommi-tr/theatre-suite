import { useT } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { open } from "@tauri-apps/plugin-dialog";
import { deleteNodeAt, setNodeAttrs } from "../../editor/commands";
import { api, isTauri } from "../../lib/api";
import { imageFromBytes } from "../../lib/images";
import type { ImageConfig } from "../../model/types";
import { useDoc } from "../../store/doc";
import { useUi } from "../../store/ui";
import { CommitInput, Field, Seg, useScript } from "./common";

function close() {
  useUi.getState().closeDialog();
  useDoc.getState().view?.focus();
}

/** An image of the script: size, alignment, caption. */
export function ImageDialog({ pos }: { pos?: number }) {
  const t = useT();
  const { view, state } = useScript();
  if (!view || !state || pos === undefined) return null;
  const node = state.doc.nodeAt(pos);
  if (!node || node.type.name !== "auto" || node.attrs.kind !== "image") return null;
  const cfg = node.attrs.config as ImageConfig;
  const set = (patch: Partial<ImageConfig>) => setNodeAttrs(view, pos, { config: { ...cfg, ...patch } });
  const replace = async () => {
    let file: { bytes: Uint8Array; ext: string } | null = null;
    if (isTauri) {
      const chosen = await open({ multiple: false, directory: false, title: t("Choose an image"), filters: [{ name: "Image", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"] }] });
      if (typeof chosen === "string") file = { bytes: await api.readBytes(chosen), ext: chosen.split(".").pop() ?? "png" };
    } else {
      file = await new Promise((resolve) => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.onchange = async () => {
          const f = input.files?.[0];
          resolve(f ? { bytes: new Uint8Array(await f.arrayBuffer()), ext: f.name.split(".").pop() ?? "png" } : null);
        };
        input.click();
      });
    }
    if (!file) return;
    const img = await imageFromBytes(file.bytes, file.ext);
    set({ src: img.src, w: img.w, h: img.h });
  };
  return (
    <Dialog
      title={t("Image")}
      icon="image"
      description={t("The image is kept inside the .bardo file. It is printed in the PDF and exported to Word and LibreOffice.")}
      onClose={close}
      width={560}
      footer={
        <>
          <Button
            icon="trash"
            iconColor="var(--stop)"
            onClick={() => {
              deleteNodeAt(view, pos);
              close();
            }}
          >
            {t("Delete image")}
          </Button>
          <Button icon="image" onClick={replace}>
            {t("Replace…")}
          </Button>
          <span className="ts-spacer" />
          <Button variant="primary" icon="check" onClick={close}>
            {t("Done")}
          </Button>
        </>
      }
    >
      <div className="bd-form">
        <div style={{ background: "var(--canvas)", borderRadius: 8, padding: 10, textAlign: cfg.align, maxHeight: 220, overflow: "hidden" }}>
          {cfg.src ? <img src={cfg.src} alt="" style={{ width: `${cfg.width}%`, maxHeight: 200, objectFit: "contain" }} /> : null}
        </div>
        <Field label={t("Width: {n} % of the text", { n: cfg.width })} htmlFor="img-w">
          <input id="img-w" type="range" min={10} max={100} step={5} value={cfg.width} style={{ width: "100%" }} onChange={(e) => set({ width: Number(e.currentTarget.value) })} />
        </Field>
        <Field label={t("Alignment")}>
          <Seg
            label={t("Alignment")}
            value={cfg.align}
            onChange={(v) => set({ align: v })}
            options={[
              { value: "left", label: t("Left") },
              { value: "center", label: t("Centre") },
              { value: "right", label: t("Right") },
            ]}
          />
        </Field>
        <Field label={t("Caption · printed under the image")} htmlFor="img-cap">
          <CommitInput id="img-cap" value={cfg.caption} onCommit={(v) => set({ caption: v })} />
        </Field>
      </div>
    </Dialog>
  );
}
