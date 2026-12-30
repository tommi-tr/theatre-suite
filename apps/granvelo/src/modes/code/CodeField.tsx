import { forwardRef, useImperativeHandle, useMemo, useRef, type KeyboardEvent } from "react";
import { cleanPaste, highlight, writeHint, type Help, type Hint, type Message } from "@theatre-suite/light-code";

export interface CodeFieldHandle {
  focus: () => void;
  /** Writes over a part of the code as if it were typed (Ctrl Z takes it back); `back` = letters from the end where the cursor stops. */
  write: (from: number, to: number, text: string, back?: number) => void;
  /** Shows a place of the code. */
  show: (from: number, to: number) => void;
}

/**
 * Where the code is written: a plain text field with the coloured words drawn under it, so that everything a text field
 * does (undo, selection, dictation, accessibility) works as everywhere. Tab writes the first suggestion of a word begun.
 */
export const CodeField = forwardRef<CodeFieldHandle, { value: string; onChange: (v: string) => void; onCursor: (at: number) => void; messages: readonly Message[]; help: Help; label: string; placeholder: string }>(function CodeField(
  { value, onChange, onCursor, messages, help, label, placeholder },
  ref,
) {
  const area = useRef<HTMLTextAreaElement>(null);
  const write = (from: number, to: number, text: string, back = 0) => {
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(from, to);
    // The only way that keeps the undo of the field; `onChange` follows by itself.
    const done = text ? document.execCommand("insertText", false, text) : from === to || document.execCommand("delete");
    if (!done) onChange(value.slice(0, from) + text + value.slice(to));
    const at = from + text.length - back;
    // After React has written the new value.
    requestAnimationFrame(() => {
      el.setSelectionRange(at, at);
      onCursor(at);
    });
  };
  useImperativeHandle(ref, () => ({
    focus: () => area.current?.focus(),
    write,
    show: (from, to) => {
      area.current?.focus();
      area.current?.setSelectionRange(from, to);
      onCursor(to);
    },
  }));
  const pieces = useMemo(() => {
    let at = 0;
    return highlight(value).map((p) => {
      const from = at;
      at += p.text.length;
      const m = messages.find((x) => from < Math.max(x.end, x.start + 1) && at > x.start && p.text.trim());
      return { ...p, level: m?.level };
    });
  }, [value, messages]);
  const lines = value.split("\n").length;
  const accept = (h: Hint) => {
    const r = writeHint(value, help, h);
    write(help.from, help.to, r.source.slice(help.from, r.source.length - (value.length - help.to)), help.from + (r.source.length - (value.length - help.to) - help.from) - r.cursor);
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (e.key === "Tab" && !e.shiftKey && !e.ctrlKey && !e.altKey && el.selectionStart === el.selectionEnd && help.to > help.from && help.hints.length) {
      e.preventDefault();
      accept(help.hints[0]);
    }
  };
  return (
    <div className="gv-code__field">
      <div className="gv-code__inner">
        <div className="gv-code__nums" aria-hidden>
          {Array.from({ length: lines }, (_, i) => (
            <span key={i} data-level={messages.find((m) => m.line === i + 1)?.level}>
              {i + 1}
            </span>
          ))}
        </div>
        <div className="gv-code__paper">
          <pre aria-hidden>
            {pieces.map((p, i) => (
              <span key={i} data-ink={p.ink} data-level={p.level} style={p.sample ? { textDecorationColor: p.sample } : undefined}>
                {p.text}
              </span>
            ))}
            {"\n"}
          </pre>
          <textarea
            ref={area}
            value={value}
            aria-label={label}
            placeholder={placeholder}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            wrap="off"
            autoFocus
            onChange={(e) => {
              onChange(e.currentTarget.value);
              onCursor(e.currentTarget.selectionStart);
            }}
            onSelect={(e) => onCursor(e.currentTarget.selectionStart)}
            onKeyDown={onKey}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text/plain");
              const clean = cleanPaste(text);
              if (clean === text) return;
              e.preventDefault();
              write(e.currentTarget.selectionStart, e.currentTarget.selectionEnd, clean);
            }}
          />
        </div>
      </div>
    </div>
  );
});
