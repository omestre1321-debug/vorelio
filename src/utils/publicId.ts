export const PUBLIC_ID_LENGTH = 8;
const PUBLIC_ID_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const PUBLIC_ID_PATTERN = /^[A-HJ-KM-NP-Z2-9]{8}$/;

export function isValidPublicId(value: string) {
  return PUBLIC_ID_PATTERN.test(value);
}

export function generatePublicId() {
  const bytes = crypto.getRandomValues(new Uint8Array(PUBLIC_ID_LENGTH));
  return [...bytes]
    .map((byte) => PUBLIC_ID_ALPHABET[byte % PUBLIC_ID_ALPHABET.length])
    .join("");
}
