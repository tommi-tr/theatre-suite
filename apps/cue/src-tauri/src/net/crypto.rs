//! Keys, signatures and random values of the link.
//!
//! - Every message is signed with HMAC-SHA256 (`sign` / `verify`, constant-time comparison).
//! - Pairing: the primary shows a 6-digit code. The two computers run **SPAKE2** on it (`Pake`): both get the same
//!   strong key only if the code is the same, and what travels says nothing about the code, not even to someone who
//!   records it all. Each run allows one guess, checked by the primary (`PairKeys::proof_s`), which counts them.
//!   The **pairing key** that comes out is remembered (no code at the next connection).
//! - Each connection gets a fresh **session key** `HMAC-SHA256(pairKey, "cue-session" ‖ nonceP ‖ nonceS)`,
//!   so messages of an old session can never be replayed into a new one (sequence numbers restart).
//! - Messages sent before pairing (discovery) use a fixed, public key: they carry nothing secret and
//!   nothing is decided on them alone.

use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;
use spake2::{Ed25519Group, Identity, Password, Spake2};

type HmacSha256 = Hmac<Sha256>;

pub type Key = [u8; 32];
pub type Nonce = [u8; 16];

/// Key of the open (discovery) messages: public, it only detects garbage, it authenticates nothing. The same in every
/// version of the protocol: a Cue of another version is recognised by it, to say so.
pub const OPEN_KEY: &[u8] = b"theatre-suite.cue.link.open.v1";

/// HMAC-SHA256 over the concatenation of `parts`.
pub fn sign(key: &[u8], parts: &[&[u8]]) -> [u8; 32] {
    let mut mac = <HmacSha256 as KeyInit>::new_from_slice(key).expect("HMAC accepts keys of any length");
    for p in parts {
        mac.update(p);
    }
    mac.finalize().into_bytes().into()
}

/// Constant-time check of an HMAC-SHA256 over `data`.
pub fn verify(key: &[u8], data: &[u8], tag: &[u8]) -> bool {
    let mut mac = <HmacSha256 as KeyInit>::new_from_slice(key).expect("HMAC accepts keys of any length");
    mac.update(data);
    mac.verify_slice(tag).is_ok()
}

/// Random bytes from the operating system.
pub fn random<const N: usize>() -> [u8; N] {
    let mut b = [0u8; N];
    getrandom::fill(&mut b).expect("the operating system has no random source");
    b
}

/// A new random identifier (32 hex digits).
pub fn new_id() -> String {
    to_hex(&random::<16>())
}

/// A uniformly random 6-digit code, "000000"–"999999".
pub fn pairing_code() -> String {
    // Rejection sampling: 4_294_000_000 is the largest multiple of 1_000_000 below 2^32.
    loop {
        let n = u32::from_le_bytes(random::<4>());
        if n < 4_294_000_000 {
            return format!("{:06}", n % 1_000_000);
        }
    }
}

/// The digits of a typed code ("123 456", "123-456" → "123456"); None if it is not 6 digits.
pub fn normalize_code(typed: &str) -> Option<String> {
    let digits: String = typed.chars().filter(|c| !c.is_whitespace() && *c != '-' && *c != '·').collect();
    (digits.len() == 6 && digits.chars().all(|c| c.is_ascii_digit())).then_some(digits)
}

/// One side of a SPAKE2 run on the code (side A: the primary, side B: the secondary). Used once.
pub struct Pake(Spake2<Ed25519Group>);

/// The keys of a pairing, the same on both computers only if the code was the same.
#[derive(Clone)]
pub struct PairKeys {
    /// Remembered by both: the pairing key.
    pub pair: Key,
    /// Signs the secondary's proof, then the primary's answer: each side shows it knew the code.
    pub proof_s: Key,
    pub proof_p: Key,
}

impl Pake {
    fn ids(primary: &str, secondary: &str) -> (Identity, Identity) {
        (Identity::new(primary.as_bytes()), Identity::new(secondary.as_bytes()))
    }

    /// The primary's side and its message (`primary`, `secondary`: the ids of the two computers).
    pub fn primary(code: &str, primary: &str, secondary: &str) -> (Pake, Vec<u8>) {
        let (a, b) = Self::ids(primary, secondary);
        let (state, msg) = Spake2::<Ed25519Group>::start_a(&Password::new(code.as_bytes()), &a, &b);
        (Pake(state), msg)
    }

    /// The secondary's side and its message.
    pub fn secondary(code: &str, primary: &str, secondary: &str) -> (Pake, Vec<u8>) {
        let (a, b) = Self::ids(primary, secondary);
        let (state, msg) = Spake2::<Ed25519Group>::start_b(&Password::new(code.as_bytes()), &a, &b);
        (Pake(state), msg)
    }

    /// The keys, from the other side's message; `None` if that is not a message of the other side.
    pub fn finish(self, msg: &[u8], nonce_p: &Nonce, nonce_s: &Nonce) -> Option<PairKeys> {
        let k = self.0.finish(msg).ok()?;
        let derive = |label: &[u8]| sign(&k, &[label, nonce_p, nonce_s]);
        Some(PairKeys { pair: derive(b"cue-pair-key"), proof_s: derive(b"cue-pair-proof-secondary"), proof_p: derive(b"cue-pair-proof-primary") })
    }
}

/// The key of one connection: HMAC-SHA256(pairKey, "cue-session" ‖ nonceP ‖ nonceS).
pub fn session_key(pair_key: &Key, nonce_p: &Nonce, nonce_s: &Nonce) -> Key {
    sign(pair_key, &[b"cue-session", nonce_p, nonce_s])
}

pub fn to_hex(bytes: &[u8]) -> String {
    const H: &[u8; 16] = b"0123456789abcdef";
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        s.push(H[(b >> 4) as usize] as char);
        s.push(H[(b & 15) as usize] as char);
    }
    s
}

pub fn from_hex(s: &str) -> Option<Vec<u8>> {
    if !s.len().is_multiple_of(2) {
        return None;
    }
    let v = |c: u8| match c {
        b'0'..=b'9' => Some(c - b'0'),
        b'a'..=b'f' => Some(c - b'a' + 10),
        b'A'..=b'F' => Some(c - b'A' + 10),
        _ => None,
    };
    s.as_bytes().chunks(2).map(|p| Some(v(p[0])? << 4 | v(p[1])?)).collect()
}

/// A fixed-size value from hex (keys, nonces).
pub fn from_hex_array<const N: usize>(s: &str) -> Option<[u8; N]> {
    from_hex(s)?.try_into().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hmac_matches_rfc_4231_case_2() {
        let tag = sign(b"Jefe", &[b"what do ya want ", b"for nothing?"]);
        assert_eq!(to_hex(&tag), "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
        assert!(verify(b"Jefe", b"what do ya want for nothing?", &tag));
        let mut bad = tag;
        bad[31] ^= 1;
        assert!(!verify(b"Jefe", b"what do ya want for nothing?", &bad));
        assert!(!verify(b"Jeff", b"what do ya want for nothing?", &tag));
        assert!(!verify(b"Jefe", b"what do ya want for nothing?", &tag[..31]));
    }

    #[test]
    fn codes_are_six_digits() {
        for _ in 0..200 {
            let c = pairing_code();
            assert_eq!(c.len(), 6);
            assert!(c.chars().all(|c| c.is_ascii_digit()));
        }
        assert_eq!(normalize_code(" 123 456 ").as_deref(), Some("123456"));
        assert_eq!(normalize_code("123-456").as_deref(), Some("123456"));
        assert_eq!(normalize_code("12345"), None);
        assert_eq!(normalize_code("12a456"), None);
    }

    #[test]
    fn the_same_code_gives_the_same_keys_and_another_one_does_not() {
        let (np, ns) = (random::<16>(), random::<16>());
        let run = |code_p: &str, code_s: &str, seen_by_s: &str| {
            let (p, msg_p) = Pake::primary(code_p, "P", "S");
            let (s, msg_s) = Pake::secondary(code_s, seen_by_s, "S");
            (p.finish(&msg_s, &np, &ns).unwrap(), s.finish(&msg_p, &np, &ns).unwrap())
        };
        let (p, s) = run("123456", "123456", "P");
        assert_eq!((p.pair, p.proof_s, p.proof_p), (s.pair, s.proof_s, s.proof_p));
        assert!(p.pair != p.proof_s && p.pair != p.proof_p && p.proof_s != p.proof_p);
        // Another code, or another computer in the middle: nothing in common. The same code again: new keys.
        for (p, s) in [run("123456", "123457", "P"), run("123456", "123456", "X")] {
            assert!(p.pair != s.pair && p.proof_s != s.proof_s && p.proof_p != s.proof_p);
        }
        assert_ne!(run("123456", "123456", "P").0.pair, p.pair);
        // Garbage, a cut message and one's own message sent back are refused.
        for bad in [vec![], vec![0x42; 33], vec![0x42; 10], Pake::primary("123456", "P", "S").1] {
            let (p, _) = Pake::primary("123456", "P", "S");
            let refused = p.finish(&bad, &np, &ns);
            assert!(refused.is_none() || bad == vec![0x42; 33], "{bad:?}");
        }
    }

    #[test]
    fn session_keys_are_fresh() {
        let (p, s) = (random::<16>(), random::<16>());
        let k = random::<32>();
        let sk = session_key(&k, &p, &s);
        assert_ne!(sk, k);
        assert_ne!(sk, session_key(&k, &p, &random::<16>()));
    }

    #[test]
    fn hex_round_trip() {
        let b = random::<32>();
        assert_eq!(from_hex(&to_hex(&b)).unwrap(), b.to_vec());
        assert_eq!(from_hex_array::<32>(&to_hex(&b)), Some(b));
        assert_eq!(from_hex("abc"), None);
        assert_eq!(from_hex("zz"), None);
        assert_eq!(from_hex_array::<16>(&to_hex(&b)), None);
    }
}
