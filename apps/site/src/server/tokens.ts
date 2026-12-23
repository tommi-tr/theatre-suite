/**
 * The links are the keys: whoever has one can use it, so they cannot be guessed.
 *
 *   o<session><secret>            organiser
 *   a<session><secret>            actors
 *   p<session><person><secret>    one actor, to change their own answers
 *
 * The secret is 22 characters of 62 (131 bits). On the server only its SHA-256 is kept. In the
 * address a token stays after `#`, which browsers never send; the page passes it to the API in the
 * `Authorization` header, so it does not end up in logs or in the referrer.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const SID = 12;
const PID = 10;
const SECRET = 22;

/** Uniform random text (bytes that would make some letters more likely are thrown away). */
export function randomText(length: number, alphabet = ALPHABET): string {
  const top = 256 - (256 % alphabet.length);
  let out = "";
  while (out.length < length) for (const b of randomBytes(length * 2)) if (b < top && out.length < length) out += alphabet[b % alphabet.length];
  return out;
}

export const newSid = (): string => randomText(SID);
export const newSecret = (): string => randomText(SECRET);
/** Same shape as the ids made in the browser. */
export const newPid = (): string => randomText(PID, "abcdefghijkmnpqrstuvwxyz23456789");

export type Token = { kind: "o" | "a"; sid: string; secret: string } | { kind: "p"; sid: string; pid: string; secret: string };

const SHAPE = new RegExp(`^(?:([oa])([A-Za-z0-9]{${SID}})|(p)([A-Za-z0-9]{${SID}})([a-z0-9]{${PID}}))([A-Za-z0-9]{${SECRET}})$`);

export function parseToken(text: string | null): Token | null {
  const m = SHAPE.exec(text ?? "");
  if (!m) return null;
  return m[1] ? { kind: m[1] as "o" | "a", sid: m[2], secret: m[6] } : { kind: "p", sid: m[4], pid: m[5], secret: m[6] };
}

export const tokenOf = (request: Request): Token | null => parseToken(/^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? null);

export const hash = (secret: string): string => createHash("sha256").update(secret).digest("hex");

/** Constant-time comparison of a secret with a stored hash. */
export function matches(secret: string, stored: string): boolean {
  const a = Buffer.from(hash(secret), "hex");
  const b = Buffer.from(stored, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * The secret of the actors link comes from the organiser's one: so the organiser can always see it
 * again without the server keeping it, while an actor cannot go back up. `turn` changes when the
 * organiser asks for a new link.
 */
export function actorsSecret(organiserSecret: string, turn: number): string {
  const bytes = createHmac("sha512", organiserSecret).update(`actors-link-${turn}`).digest();
  let n = BigInt(`0x${bytes.toString("hex")}`);
  let out = "";
  for (let i = 0; i < SECRET; i++) {
    out += ALPHABET[Number(n % 62n)];
    n /= 62n;
  }
  return out;
}
