import { useEffect, useState, type CSSProperties } from "react";
import { formatTime } from "@theatre-suite/core";
import type { StageInfo } from "../state";
import { FONTS } from "./Item";

const dim: CSSProperties = { color: "#8E919C", fontSize: "3cqh", fontWeight: 600, letterSpacing: "0.04em" };

/** The monitor for who is on (or behind) the stage: what is on, notes, what comes next, time left, clock. */
export function Stage({ info, paused }: { info: StageInfo; paused: number | null }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  const d = new Date(now);
  const clock = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const left = info.endsAt === null ? null : (info.endsAt - (paused ?? now)) / 1000;
  const L = info.labels;
  return (
    <div style={{ position: "absolute", inset: 0, background: "#0B0C0F", color: "#F4F4F6", fontFamily: FONTS.sans, display: "flex", flexDirection: "column", padding: "5cqh", boxSizing: "border-box", gap: "3cqh" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontVariantNumeric: "tabular-nums" }}>
        <span style={{ fontSize: "9cqh", fontWeight: 700 }}>{clock}</span>
        {info.message ? <span style={{ fontSize: "5cqh", fontWeight: 700, color: "#F2B84B" }}>{L[info.message]}</span> : null}
        {left !== null && left > 0 ? <span style={{ fontSize: "9cqh", fontWeight: 700, color: left < 10 ? "#F2B84B" : undefined }}>−{formatTime(Math.ceil(left))}</span> : null}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
        <div style={dim}>{L.now}</div>
        <div style={{ fontSize: "8cqh", fontWeight: 700, lineHeight: 1.15 }}>{info.now?.name ?? "–"}</div>
        {info.now?.notes ? <div style={{ fontSize: "5cqh", lineHeight: 1.3, marginTop: "2cqh", whiteSpace: "pre-wrap", color: "#D5D6DC" }}>{info.now.notes}</div> : null}
      </div>
      <div style={{ borderTop: "0.3cqh solid #2E3038", paddingTop: "2.5cqh" }}>
        <div style={dim}>{L.next}</div>
        <div style={{ fontSize: "6cqh", fontWeight: 600, color: "#D5D6DC", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{info.next?.name ?? L.end}</div>
      </div>
    </div>
  );
}
