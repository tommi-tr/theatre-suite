import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { padButtonName, useLang, usePadState, useT } from "@theatre-suite/core";
import { keptButtons } from "@theatre-suite/show-files/granvelo/livePad";
import { Button, Dialog, Icon, Segmented, Switch, confirmYesNo } from "@theatre-suite/ui";
import { advice, forAI, helpAt, messageText, writeHint, type Fn } from "@theatre-suite/light-code";
import { codeFx, codeRig, compileFor } from "@theatre-suite/show-files/granvelo/dynamic";
import { SoundChoice, SoundMeter } from "../../common/SoundPane";
import { copyText } from "../../lib/dmx";
import { KEPT_KEYS, isKey, keepsButton, padUsesText } from "../../lib/pad";
import { deskUniverse, emptyValues, memoryNumberFree, memoryValues, saveMemoryCode, saveNewMemory } from "../../model/desk";
import { nextMemoryNumber } from "../../model/memories";
import { DMX_MAX, type FixtureValues, type Id } from "../../model/types";
import { StageView2D, type OnStagePress } from "../../stage";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useOutput } from "../../store/output";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";
import { selectLight } from "../desk/DeskFaders";
import { CodeField, type CodeFieldHandle } from "./CodeField";
import { EffectsPanel, FunctionCard, ManualPanel } from "./SidePanels";
import { lightsText } from "./actions";
import { insertEffect, insertExample, type Insert } from "./insert";
import { usePlayed } from "./usePlayed";
import "./code.css";

const PICK = { lights: true };

/** A value a little late: what is said about the code waits for the hands to stop. */
function useSettled<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/**
 * The code of a dynamic memory: the lines on the left, the stage that already does them and all the effects on the
 * right. It writes the desk (live or Blind), a saved memory or a new one (`codeTarget`). The real stage changes only
 * with "Try it on stage", and goes back as it was when the window is closed without using the code.
 */
export function CodeDialog() {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const target = useUi((s) => s.codeTarget);
  const selection = useUi((s) => s.selection);
  const desk = useDesk();
  const field = useRef<CodeFieldHandle>(null);

  const on = desk.blind ?? desk;
  const deskMemory = doc.memories.find((m) => m.id === (desk.blind ? desk.blind.memoryId : desk.liveMemoryId)) ?? null;
  const memory = target.kind === "memory" ? (doc.memories.find((m) => m.id === target.id) ?? null) : target.kind === "desk" ? deskMemory : null;
  const [first] = useState(() => (target.kind === "desk" ? on.code : target.kind === "memory" ? (memory?.code ?? "") : ""));
  const [code, setCode] = useState(first);
  const [cursor, setCursor] = useState(code.length);
  const [others, setOthers] = useState<"off" | "now">("off");
  const [number, setNumber] = useState(() => String(nextMemoryNumber(doc)));
  const [label, setLabel] = useState("");
  const [trying, setTrying] = useState(false);
  const [restart, setRestart] = useState(0);
  const [chosen, setChosen] = useState<Fn | null>(null);
  const [panel, setPanel] = useState<"effects" | "manual">("effects");
  const [copied, setCopied] = useState(false);

  // A new memory has the scenery there is now, or that of the end of the show: it is not a bare stage.
  const lastInShow = doc.memories.find((m) => m.id === doc.sequence.at(-1));
  const scenery = (memory ?? doc.memories.find((m) => m.id === desk.liveMemoryId) ?? lastInShow)?.scenery;
  const values = useMemo<FixtureValues>(
    () => (target.kind === "memory" ? (memory ? memoryValues(doc, memory) : emptyValues(doc)) : target.kind === "new" && others === "off" ? emptyValues(doc) : on.values),
    [target.kind, memory, doc.fixtures, others, on.values],
  );
  const compiled = useMemo(() => compileFor(doc, values, code), [doc.fixtures, doc.groups, doc.stage, doc.trusses, values, code]);
  const calm = useSettled(code, 500);
  const messages = useMemo(() => {
    if (calm !== code) return [];
    const c = compileFor(doc, values, calm);
    return [...c.messages, ...advice(c)];
  }, [calm, code, doc.fixtures, doc.groups, values]);
  const wrong = compiled.messages.some((m) => m.level === "error");
  const lights = lightsText(doc, selection);
  const help = useMemo(() => helpAt(code, cursor, { groups: doc.groups.map((g) => g.name), lights: lights?.slice(6, -1) }), [code, cursor, doc.groups, lights]);
  // The card follows the function being written.
  useEffect(() => {
    if (help.fn) setChosen(help.fn);
  }, [help.fn]);

  /* ---- the hands it is played with ---- */
  const { pad } = usePadState();
  const padOn = useSettings((s) => s.settings.gamepad);
  const padMap = useSettings((s) => s.settings.padMap);
  const uses = compiled.program.pad ?? [];
  // The button of the GO stays the GO, and so does the letter of the Emergency.
  const taken = [...keptButtons(padMap, keepsButton).filter((b) => uses.includes(b)).map((b) => padButtonName(b, pad?.kind)), ...KEPT_KEYS.filter((k) => uses.includes(k)).map((k) => k.toUpperCase())];

  /* ---- the picture ---- */
  const played = usePlayed(doc, values, code, DMX_MAX, restart);
  const shown = useDeferredValue(played ?? deskUniverse(doc, values));
  const stageDoc = useMemo(() => ({ stage: doc.stage, trusses: doc.trusses, fixtures: doc.fixtures, scenery: doc.scenery }), [doc.stage, doc.trusses, doc.fixtures, doc.scenery]);
  const onPress: OnStagePress = (hit) => {
    if (hit.kind === "light") selectLight(hit.id, "add");
    else if (hit.kind === "empty") useUi.getState().setSelection([]);
    return null;
  };

  /* ---- on the real stage ---- */
  const canTry = desk.active && !desk.blind;
  const fading = useOutput((s) => s.live.fade.active);
  const liveId = desk.liveMemoryId;
  const [tryOf, setTryOf] = useState<Id | null>(null);
  useEffect(() => {
    // Something else took the stage (GO, a memory from the phone): it wins.
    if (trying && (!canTry || fading || liveId !== tryOf)) setTrying(false);
  }, [trying, canTry, fading, liveId, tryOf]);
  const tried = useRef(false);
  const fromStart = useRef(0);
  useEffect(() => {
    if (!trying || wrong) return;
    tried.current = true;
    const fx = codeFx(doc, values, code);
    const again = fromStart.current !== restart;
    fromStart.current = restart;
    useOutput
      .getState()
      .setUniverse(deskUniverse(doc, values), fx && again ? { ...fx, restart: true } : fx)
      .catch((e) => useUi.getState().showToast(String(e), "error"));
  }, [trying, wrong, code, values, doc, restart]);
  const giveBack = useCallback(() => {
    if (!tried.current) return;
    tried.current = false;
    useDesk.getState().resend();
  }, []);
  useEffect(() => {
    if (!trying) giveBack();
  }, [trying, giveBack]);
  useEffect(() => giveBack, [giveBack]);

  /* ---- writing ---- */
  const put = (i: Insert) => field.current?.write(i.from, i.to, i.text, i.back);
  const choose = (f: Fn) => {
    setChosen(f);
    put(insertEffect(code, cursor, `${f.name}()`, lights));
  };
  const example = (x: string) => put(insertExample(code, cursor, x, lights));

  /* ---- saving ---- */
  const numberOk = memoryNumberFree(doc, Number(number.trim() || NaN));
  const asNew = target.kind === "new" || (target.kind === "desk" && !memory);
  const close = () => useUi.getState().closeDialog();
  const ask = async () => {
    if (code.trim() !== first.trim()) {
      const leave = await confirmYesNo({ title: t("Leave the code?"), message: t("What you wrote has not been used yet: it will be lost."), confirm: t("Leave it"), cancel: t("Go on writing"), close: t("Close") });
      if (!leave) return;
    }
    close();
  };
  const use = () => {
    useDesk.getState().setCode(code.trimEnd());
    close();
  };
  const save = () => {
    const text = code.trimEnd();
    if (target.kind === "memory") {
      useDoc.getState().change((d) => saveMemoryCode(d, target.id, text));
    } else if (target.kind === "desk") {
      const d = useDesk.getState();
      d.setCode(text);
      if (memory ? !d.save() : !d.saveAsNew(Number(number), label)) return;
    } else {
      let id: Id | null = null;
      useDoc.getState().change((d) => {
        const r = saveNewMemory(d, values, Number(number), label, scenery, text);
        id = r?.id ?? null;
        return r?.doc ?? d;
      });
      if (!id) return;
      useDesk.getState().setCursor(id);
      useUi.getState().showToast(t("Memory {n} is in the list: click it to put it on stage.", { n: number.trim() }));
    }
    close();
  };
  const copyForAI = async () => {
    try {
      await copyText(forAI(lang, codeRig(doc, values)));
      setCopied(true);
    } catch (e) {
      useUi.getState().showToast(String(e), "error");
    }
  };
  const name = memory ? memory.label || t("Memory {n}", { n: memory.number }) : "";
  const title = target.kind === "new" ? t("New dynamic memory") : memory ? t("Code of {name}", { name: memory.label ? `${memory.number} · ${name}` : name }) : t("Code of the desk");

  return (
    <Dialog
      title={title}
      icon="sparkle"
      width={1180}
      closeLabel={t("Close")}
      onClose={() => void ask()}
      description={t("On the left of = which lights, on the right what they do. Click an effect to write it, or write by hand.")}
      footer={
        <>
          {asNew ? (
            <>
              <input className="ts-input gv-code__num" inputMode="numeric" value={number} aria-invalid={!numberOk} aria-label={t("Number")} title={numberOk ? t("Number") : t("The number must be a whole number above zero, not used by another memory.")} onChange={(e) => setNumber(e.currentTarget.value)} />
              <input className="ts-input gv-code__name" value={label} placeholder={t("Name of the memory")} aria-label={t("Name of the memory")} onChange={(e) => setLabel(e.currentTarget.value)} />
            </>
          ) : null}
          <span className="ts-spacer" />
          <Button variant="ghost" onClick={() => void ask()}>
            {t("Cancel")}
          </Button>
          {target.kind === "desk" ? (
            <Button onClick={use} title={t("The lights do it, the memory is not saved yet")}>
              {t("Use without saving")}
            </Button>
          ) : null}
          <Button variant="primary" icon="save" disabled={asNew && (!numberOk || !code.trim())} onClick={save}>
            {asNew ? t("Create the memory") : t("Save in memory {n}", { n: memory?.number ?? "" })}
          </Button>
        </>
      }
    >
      <div className="gv-code">
        <div className="gv-code__write">
          <div className="gv-code__bar">
            <Button variant="sm" icon={copied ? "check" : "copy"} title={t("The instructions of the language and the list of your lights, ready to paste")} onClick={() => void copyForAI()}>
              {copied ? t("Copied") : t("Have an AI write it")}
            </Button>
            <span className="ts-spacer" />
            <Button variant="ghost" icon="eraser" disabled={!code} onClick={() => field.current?.write(0, code.length, "")}>
              {t("Empty")}
            </Button>
          </div>
          {copied ? <p className="gv-code__ai">{t("The instructions are copied. Paste them in a chat with an AI, say what you want in your own words (“a storm on the back lights, a candle on the table”), then paste its answer here.")}</p> : null}
          <CodeField ref={field} value={code} onChange={setCode} onCursor={setCursor} messages={messages} help={help} label={t("Code")} placeholder={"light(1-4) = fire()"} />
          <div className="gv-code__hints" aria-label={t("Suggestions")}>
            {help.hints.slice(0, 14).map((h, i) => (
              <button
                type="button"
                key={h.label}
                title={i === 0 && help.to > help.from ? "Tab" : undefined}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const r = writeHint(code, help, h);
                  const end = r.source.length - (code.length - help.to);
                  field.current?.write(help.from, help.to, r.source.slice(help.from, end), end - r.cursor);
                }}
              >
                {h.label}
              </button>
            ))}
          </div>
          <ul className="gv-code__says" role="status">
            {messages.map((m, i) => (
              <li key={i} data-level={m.level}>
                <button type="button" onClick={() => field.current?.show(m.start, Math.max(m.end, m.start))}>
                  <Icon name={m.level === "error" ? "alert" : "info"} size={13} />
                  <b>{t("Line {n}", { n: m.line })}</b>
                  <span>{messageText(m, lang)}</span>
                </button>
              </li>
            ))}
            {!messages.length && calm === code && compiled.controlled.size ? (
              <li data-level="ok">
                <Icon name="check" size={13} />
                <span>{compiled.controlled.size === 1 ? t("1 light moves") : t("{n} lights move", { n: compiled.controlled.size })}</span>
              </li>
            ) : null}
          </ul>
          {chosen ? <FunctionCard f={chosen} onExample={example} /> : null}
        </div>
        <div className="gv-code__see">
          <div className="gv-code__stage">
            <StageView2D doc={stageDoc} view="front" margin={0.3} values={shown} selected={selection} scenery={scenery ?? "all"} pick={PICK} onPress={onPress} label={t("Stage seen from the audience")} />
          </div>
          <div className="gv-code__stagebar">
            <span className="gv-code__chosen ts-ellipsis">{lights ? t("Effects go to {lights}", { lights }) : t("Click the lights on the stage to choose them")}</span>
            <span className="ts-spacer" />
            <Button variant="ghost" icon="reset" title={t("The effects start again from the beginning")} onClick={() => setRestart((n) => n + 1)}>
              {t("From the start")}
            </Button>
          </div>
          <div className="gv-code__try">
            <Switch
              checked={trying}
              label={t("Try it on stage")}
              disabled={!canTry}
              onChange={(v) => {
                setTryOf(liveId);
                setTrying(v);
              }}
            />
            <span>{t("Try it on stage")}</span>
            <span className="ts-muted">{!canTry ? t("not in Blind") : trying ? (wrong ? t("the stage waits for the line to be right") : t("the real lights are doing it")) : t("now only this picture moves")}</span>
          </div>
          {target.kind === "new" ? (
            <div className="gv-code__try">
              <span>{t("The other lights")}</span>
              <Segmented<"off" | "now">
                small
                ariaLabel={t("The other lights")}
                value={others}
                onChange={setOthers}
                options={[
                  { value: "off", label: t("Off (lights)") },
                  { value: "now", label: t("As on the desk now") },
                ]}
              />
            </div>
          ) : null}
          {compiled.program.sound ? (
            <div className="gv-code__try" title={t("In this picture the music is pretended; on stage the lights follow the real one.")}>
              <Icon name="music" size={14} />
              <SoundChoice />
              <SoundMeter />
            </div>
          ) : null}
          {uses.length ? (
            <div className="gv-code__try" data-warn={taken.length ? "" : undefined} role="status">
              <Icon name="gamepad" size={15} />
              <span>
                {taken.length
                  ? t("{b} already gives the GO or the Emergency, and stays so: write another one.", { b: taken.join(", ") })
                  : t("You play it with {uses}", { uses: padUsesText(t, uses, { pad: true, stage: true }, pad?.kind) })}
              </span>
              <span className="ts-muted">{trying ? (uses.some(isKey) ? t("for the keys, click outside the text first") : null) : pad && padOn ? null : t("this picture pretends the hands")}</span>
            </div>
          ) : null}
          <Segmented<"effects" | "manual">
            small
            ariaLabel={t("Help")}
            value={panel}
            onChange={setPanel}
            options={[
              { value: "effects", label: t("Effects"), icon: "sparkle" },
              { value: "manual", label: t("Manual"), icon: "book" },
            ]}
          />
          <div className="gv-code__panel">{panel === "effects" ? <EffectsPanel chosen={chosen} onChoose={choose} /> : <ManualPanel onExample={example} />}</div>
        </div>
      </div>
    </Dialog>
  );
}
