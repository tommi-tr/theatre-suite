import { useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { FixtureSymbol } from "../../common/FixtureSymbol";
import { CHANNEL_INFO, channelColor, channelLabel, fixtureType, isOnOff } from "../../model/fixtureTypes";
import { byNumber, intensityOf } from "../../model/desk";
import { intensityIndexes, valuesOf, visibleLight } from "../../model/universe";
import { isHead, type Ties } from "../../model/heads";
import type { FaderStop } from "../../model/looks";
import type { Fixture, FixtureValues, Group, Id, StagePoint } from "../../model/types";
import type { Units } from "../../store/settings";
import { lightName, symbolRotation } from "../setup/common";
import { Fader } from "./Fader";
import { InlineEdit, cardId } from "./parts";

/**
 * The fader area of the desk, as props-only components (no stores) so that Banco and Show use the very same ones:
 * - `extended`: a card per light with one fader per channel;
 * - `narrow` ("Stretto"): every channel of every light, with the least room between them;
 * - `compact`: a narrow card per light with one fader for its intensity;
 * - `mini` ("Gruppi"): no lights, only the groups and the Grand Master (`Masters`).
 */
export type Density = "extended" | "narrow" | "compact" | "mini";

export type SelectMode = "one" | "add";

export interface LightCardsProps {
  fixtures: readonly Fixture[];
  values: FixtureValues;
  selection: readonly Id[];
  density: Density;
  units: Units;
  onSelect: (id: Id, mode: SelectMode) => void;
  onChannel: (id: Id, index: number, value: number) => void;
  onIntensity: (id: Id, level: number) => void;
  /** Points of the stage and the heads tied to them (or untied by moving them by hand). */
  points?: readonly StagePoint[];
  ties?: Ties;
  loose?: Ties;
  onTie?: (id: Id, pointId: Id | null) => void;
  /** What the controller moves. */
  current?: { id: Id; stop: FaderStop } | null;
  /** Every fader still (Show: Lock, emergency). */
  disabled?: boolean;
  /** The faders chosen to be copied (Banco). */
  picked?: { id: Id; indexes: readonly number[] } | null;
  onPick?: (id: Id, index: number, add: boolean) => void;
  /** Copying: the light copied, the ones that can take it, the ones that already have; a click on a card copies there. */
  copy?: { from: Id; targets: ReadonlySet<Id>; done: ReadonlySet<Id>; onCopy: (id: Id) => void } | null;
  /** The channels a dynamic memory moves, light by light, and where they are now (null = not on stage). */
  controlled?: ReadonlyMap<Id, ReadonlySet<number>>;
  moving?: FixtureValues | null;
  /** Opens the code on a light (Banco). */
  onCode?: (id: Id) => void;
}

/** What the single fader of the compact density moves: the intensity, or the first channel of a light that has none (smoke). */
export const compactTarget = (f: Pick<Fixture, "channels">): "intensity" | "first" => (intensityIndexes(f).length ? "intensity" : "first");

export function LightCards({ fixtures, values, selection, density, units, onSelect, onChannel, onIntensity, points = [], ties = {}, loose = {}, onTie, current = null, disabled = false, picked = null, onPick, copy = null, controlled, moving = null, onCode }: LightCardsProps) {
  const t = useT();
  if (density === "mini") return null;
  const sel = new Set(selection);
  // Always by number, in every density: the order never depends on the file nor on the addresses.
  const list = byNumber(fixtures);
  const perChannel = density === "extended" || density === "narrow";
  return (
    <div className={`gv-lcards gv-lcards--${density}`} role="group" aria-label={t("Lights")}>
      {list.map((f) => {
        const row = valuesOf(f, values);
        const type = fixtureType(f.typeId);
        const vis = visibleLight(f, row);
        const lens = vis.hue && vis.level > 0 ? vis.color : null;
        const off = f.unused;
        const still = off || disabled;
        const name = lightName(t, f);
        const head = points.length > 0 && isHead(f);
        const tied = head ? points.find((p) => p.id === ties[f.id]) : undefined;
        const was = head && !tied ? points.find((p) => p.id === loose[f.id]) : undefined;
        const tieText = tied ? t("tied to {point}", { point: tied.name }) : was ? t("untied from {point}", { point: was.name }) : null;
        const moved = controlled?.get(f.id);
        const now = moved && moving ? valuesOf(f, moving) : null;
        const stop = current?.id === f.id ? current.stop : null;
        const isCurrent = (i: number) => !!stop && (stop.kind === "channel" ? stop.index === i : stop.kind === "level" && intensityIndexes(f).includes(i));
        return (
          <section
            key={f.id}
            id={cardId(f.id)}
            className="gv-lcard"
            data-selected={sel.has(f.id) ? "" : undefined}
            data-unused={off ? "" : undefined}
            data-copy={!copy ? undefined : copy.from === f.id ? "from" : copy.targets.has(f.id) ? "to" : "no"}
            aria-label={`${f.number} ${name}`}
          >
            {copy && copy.targets.has(f.id) ? (
              <button type="button" className="gv-lcard__copy" aria-label={t("Copy on light {n}", { n: f.number })} onClick={() => copy.onCopy(f.id)}>
                <span>
                  <Icon name={copy.done.has(f.id) ? "check" : "copy"} size={14} />
                  {copy.done.has(f.id) ? t("Copied") : t("Copy here")}
                </span>
              </button>
            ) : null}
            {onCode && density === "extended" && !off ? (
              <button type="button" className="gv-lcard__code" data-on={moved ? "" : undefined} title={moved ? t("This light moves by itself: open its code") : t("Make this light move by itself: fire, lightning, music…")} aria-label={t("Code of light {n}", { n: f.number })} onClick={() => onCode(f.id)}>
                <Icon name="sparkle" size={13} />
              </button>
            ) : null}
            <button
              type="button"
              className="gv-lcard__head"
              title={[name, off ? t("not used in this production") : f.address === null ? t("no address") : null, tieText].filter(Boolean).join(" · ")}
              onClick={(e) => onSelect(f.id, e.shiftKey || e.ctrlKey || e.metaKey ? "add" : "one")}
            >
              {density !== "narrow" ? <FixtureSymbol kind={type.symbol} state={off ? "unused" : "normal"} rotate={symbolRotation(f)} size={density === "compact" ? 18 : 22} lens={lens} /> : null}
              <span className="gv-lcard__num">{f.number}</span>
              {density === "extended" ? <span className="gv-lcard__name ts-ellipsis">{name}</span> : null}
              {moved && !(onCode && density === "extended") ? (
                <span className="gv-movemark" title={t("Moves by itself")}>
                  <Icon name="sparkle" size={11} />
                </span>
              ) : null}
              {density !== "extended" && (tied || was) ? (
                <span className="gv-tiemark" data-state={tied ? "tied" : "loose"}>
                  <Icon name={tied ? "link" : "alert"} size={11} />
                </span>
              ) : null}
            </button>
            {density === "extended" && head && !off ? (
              <select
                className="gv-tie"
                data-state={tied ? "tied" : was ? "loose" : "free"}
                data-current={stop?.kind === "point" ? "" : undefined}
                aria-label={t("Point of the stage for light {n}", { n: f.number })}
                title={tied ? t("This head follows the point “{point}”. Moving it by hand unties it.", { point: tied.name }) : was ? t("Moved by hand: it no longer follows “{point}”. Choose the point again to tie it.", { point: was.name }) : t("Choose a point: the head turns there and follows it if it is moved in the Stage page.")}
                value={tied ? tied.id : was ? "loose" : ""}
                disabled={disabled}
                onChange={(e) => onTie?.(f.id, e.currentTarget.value || null)}
              >
                {was ? (
                  <option value="loose" disabled>
                    {t("Untied from {point}", { point: was.name })}
                  </option>
                ) : null}
                <option value="">{t("No point")}</option>
                {points.map((p) => (
                  <option key={p.id} value={p.id}>
                    {`◎ ${p.name}`}
                  </option>
                ))}
              </select>
            ) : density === "extended" ? (
              <div className="gv-lcard__note">{off ? t("not used") : f.address === null ? t("no address") : " "}</div>
            ) : null}
            <div className="gv-lcard__faders">
              {perChannel
                ? f.channels.map((ch, i) => {
                    const lab = channelLabel(ch);
                    const text = lab.custom ? lab.text : t(lab.text);
                    const info = CHANNEL_INFO[ch.function];
                    return (
                      <Fader
                        key={i}
                        value={row[i]}
                        onChange={(v) => onChannel(f.id, i, v)}
                        label={`${f.number} · ${text}`}
                        shortLabel={density === "narrow" ? text.slice(0, 3) : text}
                        color={channelColor(ch.function, f.typeId)}
                        swatch={density === "extended" && (info.kind === "color" || ch.function === "dimmer")}
                        sub={f.address === null ? "–" : String(f.address + i)}
                        units={units}
                        disabled={still}
                        tight={density === "narrow"}
                        onOff={isOnOff(f) && ch.function === "dimmer"}
                        current={isCurrent(i)}
                        picked={picked?.id === f.id && picked.indexes.includes(i)}
                        moving={now && moved!.has(i) ? now[i] : undefined}
                        onPick={onPick && !still ? (add) => onPick(f.id, i, add) : undefined}
                      />
                    );
                  })
                : (() => {
                    const first = compactTarget(f) === "first";
                    const level = first ? (row[0] ?? 0) : intensityOf(f, row);
                    return (
                      <Fader
                        value={level}
                        onChange={(v) => (first ? onChannel(f.id, 0, v) : onIntensity(f.id, v))}
                        label={`${f.number} · ${name}`}
                        shortLabel=""
                        color={vis.hue ?? "var(--text-2)"}
                        units={units}
                        disabled={still}
                        narrow
                        onOff={isOnOff(f)}
                        moving={now ? (first ? now[0] : intensityOf(f, now)) : undefined}
                        current={!!stop && (stop.kind === "level" || (stop.kind === "channel" && (first ? stop.index === 0 : intensityIndexes(f).includes(stop.index))))}
                      />
                    );
                  })()}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export interface MastersProps {
  groups: readonly Group[];
  grandMaster: number;
  density: Density;
  units: Units;
  /** Groups and Grand Master cannot be moved (Blind: the stage does not change). */
  disabled?: boolean;
  onGroupLevel: (id: Id, level: number) => void;
  onGrandMaster: (level: number) => void;
  /** Click on a group name: selects its lights. */
  onSelectGroup?: (id: Id) => void;
  /** Banco only: make a group from the selected lights, rename, delete. */
  onCreate?: () => void;
  canCreate?: boolean;
  onRename?: (id: Id, name: string) => void;
  onDelete?: (id: Id) => void;
  /** Show the group faders (default yes). */
  showGroups?: boolean;
  /** Show the Grand Master (default yes). */
  showMain?: boolean;
  /** Opens the table of the groups (which lights in which group). */
  onEditGroups?: () => void;
}

/** The group faders and the Grand Master. */
export function Masters({ groups, grandMaster, density, units, disabled, onGroupLevel, onGrandMaster, onSelectGroup, onCreate, canCreate, onRename, onDelete, showGroups = true, showMain = true, onEditGroups }: MastersProps) {
  const t = useT();
  const [renaming, setRenaming] = useState<Id | null>(null);
  const narrow = density !== "extended";
  const tight = density === "narrow";
  return (
    <div className={`gv-masters gv-masters--${density}`}>
      {showGroups ? (
      <div className="gv-masters__groups" role="group" aria-label={t("Groups")}>
        {groups.map((g) => (
          <div key={g.id} className="gv-group">
            <Fader
              value={g.level}
              onChange={(v) => onGroupLevel(g.id, v)}
              label={t("Group {name}", { name: g.name })}
              shortLabel={g.name}
              color="var(--text-2)"
              units={units}
              disabled={disabled}
              narrow={narrow}
              tight={tight}
              resetTo={255}
            />
            <div className="gv-group__tools">
              {renaming === g.id ? (
                <InlineEdit
                  value={g.name}
                  label={t("Group name")}
                  onCommit={(v) => {
                    setRenaming(null);
                    if (v.trim()) onRename?.(g.id, v);
                  }}
                  onCancel={() => setRenaming(null)}
                  width={64}
                />
              ) : (
                <>
                  {onSelectGroup ? (
                    <button type="button" className="gv-group__sel" title={t("Select the lights of this group")} aria-label={t("Select the lights of this group")} onClick={() => onSelectGroup(g.id)}>
                      <Icon name="check" size={12} />
                    </button>
                  ) : null}
                  {onRename ? (
                    <button type="button" className="gv-group__sel" title={t("Rename")} aria-label={t("Rename")} onClick={() => setRenaming(g.id)}>
                      <Icon name="pencil" size={12} />
                    </button>
                  ) : null}
                  {onDelete ? (
                    <button type="button" className="gv-group__sel" title={t("Delete the group")} aria-label={t("Delete the group")} onClick={() => onDelete(g.id)}>
                      <Icon name="trash" size={12} />
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        ))}
        {onCreate || onEditGroups ? (
          <div className="gv-group gv-group--new">
            {onCreate ? <Button variant="ghost" iconOnly icon="plus" disabled={!canCreate} aria-label={t("Make a group from the selected lights")} title={canCreate ? t("Make a group from the selected lights") : t("Select some lights first")} onClick={onCreate} /> : null}
            {onEditGroups ? <Button variant="ghost" iconOnly icon="pencil" aria-label={t("Choose the lights of each group")} title={t("Choose the lights of each group")} onClick={onEditGroups} /> : null}
          </div>
        ) : null}
        {!groups.length && !onCreate ? <p className="gv-empty">{t("No groups.")}</p> : null}
      </div>
      ) : null}
      {showMain ? (
      <div className="gv-masters__gm">
        <Fader
          value={grandMaster}
          onChange={onGrandMaster}
          label={t("Grand Master")}
          shortLabel={t("Grand Master")}
          color="var(--accent)"
          units={units}
          disabled={disabled}
          narrow={narrow}
          resetTo={255}
        />
      </div>
      ) : null}
    </div>
  );
}
