import { createHash } from "node:crypto";

/**
 * QSC (QRVM) address utilities.
 *
 * QSC Mainnet accounts are 64-byte addresses written as "Q" followed by 128 hex
 * characters, checksummed with QIP-55: SHAKE256 over the 128 lowercase ASCII hex
 * characters; hex letter i is upper-cased when nibble i of the digest is >= 8.
 * (Same rule as go-qrl common/types.go qip55AddressHex.)
 *
 * The live public RPC only accepts the "Q" prefix, so the SDK accepts "0x" + 128
 * hex locally and normalises it to "Q...". Standard 20-byte EVM addresses
 * ("0x" + 40 hex, e.g. Base wQSC) are handled separately with EIP-55.
 */

export const QSC_ADDRESS_BYTES = 64;

export class AddressError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AddressError";
  }
}

const HEX128 = /^[0-9a-fA-F]{128}$/;
const HEX40 = /^[0-9a-fA-F]{40}$/;

/** Return the 128 lowercase hex chars of a QSC address, accepting Q/q + 128 hex or 0x + 128 hex. */
export function addressHex(input: string): string {
  if (typeof input !== "string") throw new AddressError("address must be a string");
  const s = input.trim();
  let body: string;
  if (s[0] === "Q" || s[0] === "q") body = s.slice(1);
  else if (s.startsWith("0x") || s.startsWith("0X")) body = s.slice(2);
  else throw new AddressError(`address must start with "Q" or "0x": ${s}`);
  if (!HEX128.test(body)) {
    throw new AddressError(`QSC address must be 128 hex characters (64 bytes), got ${body.length}`);
  }
  return body.toLowerCase();
}

/** True if input is a syntactically valid QSC address (Q or 0x prefix, 128 hex). */
export function isValidAddress(input: unknown): boolean {
  try {
    addressHex(input as string);
    return true;
  } catch {
    return false;
  }
}

/** True if input is a 20-byte EVM address ("0x" + 40 hex). */
export function isEvmAddress(input: unknown): boolean {
  return typeof input === "string" && /^0[xX]/.test(input.trim()) && HEX40.test(input.trim().slice(2));
}

/** QIP-55 checksummed "Q" + 128 mixed-case hex. */
export function toChecksumAddress(input: string): string {
  const lower = addressHex(input);
  const digest = shake256(new TextEncoder().encode(lower), 64);
  let out = "Q";
  for (let i = 0; i < 128; i++) {
    const c = lower[i];
    const byte = digest[i >> 1];
    const nibble = i % 2 === 0 ? byte >> 4 : byte & 0x0f;
    out += nibble >= 8 ? c.toUpperCase() : c;
  }
  return out;
}

/** Canonical QSC form: QIP-55 checksummed "Q..." address (alias of toChecksumAddress). */
export const toQAddress = toChecksumAddress;

/** Lowercase "0x" + 128 hex form of a QSC address. */
export function toHexAddress(input: string): string {
  return "0x" + addressHex(input);
}

export type ChecksumStatus = "valid" | "invalid" | "unchecksummed";

/**
 * "unchecksummed" when the input is all-lower or all-upper hex (no checksum info),
 * otherwise "valid"/"invalid" against QIP-55.
 */
export function checksumStatus(input: string): ChecksumStatus {
  const s = input.trim();
  const body = s.replace(/^(Q|q|0x|0X)/, "");
  addressHex(s);
  if (body === body.toLowerCase() || body === body.toUpperCase()) return "unchecksummed";
  const expected = toChecksumAddress(s).slice(1);
  const given = s[0] === "Q" || s[0] === "q" ? body : body;
  return given === expected ? "valid" : "invalid";
}

/** Short display form, e.g. "Q1968…36Eb". */
export function shortenAddress(input: string, head = 4, tail = 4): string {
  const q = toChecksumAddress(input);
  return `${q.slice(0, 1 + head)}…${q.slice(q.length - tail)}`;
}

// ---- EIP-55 for 20-byte EVM addresses (Keccak-256) ----

export function toEvmChecksumAddress(input: string): string {
  if (!isEvmAddress(input)) throw new AddressError("not a 20-byte EVM address");
  const lower = input.trim().slice(2).toLowerCase();
  const hash = keccak256Hex(new TextEncoder().encode(lower));
  let out = "0x";
  for (let i = 0; i < 40; i++) {
    out += parseInt(hash[i], 16) >= 8 ? lower[i].toUpperCase() : lower[i];
  }
  return out;
}

// ---- Hash primitives (Node.js built-in crypto, no external dependencies) ----


/** SHAKE256 (FIPS 202) with arbitrary output length. */
export function shake256(data: Uint8Array, outLen: number): Uint8Array {
  return new Uint8Array(createHash("shake256", { outputLength: outLen }).update(data).digest());
}

/** Keccak-256 (original Keccak padding, as used by Ethereum). */
export function keccak256(data: Uint8Array): Uint8Array {
  return new Uint8Array(createHash("keccak256").update(data).digest());
}

export function keccak256Hex(data: Uint8Array): string {
  return Buffer.from(keccak256(data)).toString("hex");
}

/** SHA-256 hex digest. */
export function sha256Hex(data: Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}
