/**
 * For the tests only: a `fetch` that answers like the REST address of Upstash, talking to a real
 * Redis on this computer. So the scripts of RedisStore run where they will run online.
 */
import { connect } from "node:net";

/** Parses one RESP answer; `undefined` = more bytes are needed. */
function parse(buf: Buffer, at = 0): { value: unknown; next: number } | undefined {
  const end = buf.indexOf("\r\n", at);
  if (end < 0) return undefined;
  const head = buf.toString("utf8", at + 1, end);
  const next = end + 2;
  switch (String.fromCharCode(buf[at])) {
    case "+":
      return { value: head, next };
    case "-":
      return { value: new Error(head), next };
    case ":":
      return { value: Number(head), next };
    case "$": {
      const n = Number(head);
      if (n < 0) return { value: null, next };
      return buf.length < next + n + 2 ? undefined : { value: buf.toString("utf8", next, next + n), next: next + n + 2 };
    }
    default: {
      const list: unknown[] = [];
      let pos = next;
      for (let i = 0; i < Number(head); i++) {
        const item = parse(buf, pos);
        if (!item) return undefined;
        list.push(item.value);
        pos = item.next;
      }
      return { value: list, next: pos };
    }
  }
}

export function redisFetch(port: number): typeof fetch {
  return (async (_url: unknown, init?: RequestInit) => {
    const cmd = (JSON.parse(String(init?.body)) as Array<string | number>).map(String);
    const value = await new Promise<unknown>((ok, no) => {
      const s = connect(port, "127.0.0.1");
      let buf: Buffer = Buffer.alloc(0);
      s.on("error", no);
      s.on("data", (d: Buffer) => {
        buf = Buffer.concat([buf, d]);
        const r = parse(buf);
        if (r) {
          s.end();
          ok(r.value);
        }
      });
      s.write(`*${cmd.length}\r\n${cmd.map((c) => `$${Buffer.byteLength(c)}\r\n${c}\r\n`).join("")}`);
    });
    return value instanceof Error ? Response.json({ error: value.message }, { status: 400 }) : Response.json({ result: value });
  }) as typeof fetch;
}
