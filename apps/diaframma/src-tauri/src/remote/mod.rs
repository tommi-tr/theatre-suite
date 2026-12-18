//! Connections that are OFF until the user turns them on (see 03_sicurezza_installazione.md):
//! - `ext`: a WebSocket on 127.0.0.1 only, for the Diaframma extension for Chrome;
//! - `phone`: a small web page on the local Wi-Fi, protected by an access code.

pub mod ext;
pub mod phone;

/// Random code of `n` easy-to-read characters (no 0/O, 1/I), from the system's secure random source.
pub fn random_code(n: usize) -> String {
    const ALPHABET: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut bytes = vec![0u8; n];
    getrandom::fill(&mut bytes).expect("system random source");
    // 32 letters: `b % 32` picks each one with the same chance.
    bytes.iter().map(|b| ALPHABET[*b as usize % ALPHABET.len()] as char).collect()
}
