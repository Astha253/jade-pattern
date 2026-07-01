/**
 * Generates a short, human-friendly room code, e.g. "JADE-7K2Q".
 *
 * Characters intentionally exclude easily-confused glyphs (0/O, 1/I/L) so codes
 * are easy to read aloud and type. This is purely client-side for now; once a
 * backend exists, room creation should be authoritative server-side and this can
 * become an optimistic suggestion or be removed.
 */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateRoomCode(length = 4): string {
  let code = "";
  const cryptoObj = globalThis.crypto;

  if (cryptoObj?.getRandomValues) {
    const values = new Uint32Array(length);
    cryptoObj.getRandomValues(values);
    for (let i = 0; i < length; i++) {
      code += ALPHABET[values[i] % ALPHABET.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    }
  }

  return `JADE-${code}`;
}

/** Normalizes user input (trim, uppercase, collapse spaces) into a room code. */
export function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

/** Loose validation for a room code shaped like our generated ones. */
export function isValidRoomCode(code: string): boolean {
  return /^[A-Z0-9-]{3,16}$/.test(normalizeRoomCode(code));
}
