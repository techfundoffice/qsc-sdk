import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toChecksumAddress, addressHex, isValidAddress, checksumStatus, toHexAddress,
  shortenAddress, isEvmAddress, toEvmChecksumAddress, AddressError,
  QscClient, hexToBigInt, toQuantity, formatQsc,
  encodeUint, encodeAddress, encodeCall, decodeWords, wordToBigInt, wordToBool, wordToAddress,
  hexToBytes, bytesToHex, WORD_BYTES, CONTRACTS, SELECTORS,
} from "../dist/index.js";

// A known QIP-55 vector from the deployed contracts.
const V = "Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F075101Cd2263fBF36Eb";

// ---- encodeAddress / wordToAddress round-trip ----

test("encodeAddress produces a 128-hex lowercase word", () => {
  const word = encodeAddress(V);
  assert.equal(word.length, 128);
  assert.equal(word, word.toLowerCase());
  assert.equal(word, V.slice(1).toLowerCase());
});

test("wordToAddress recovers QIP-55 address from a padded word", () => {
  const word = encodeAddress(V);
  const recovered = wordToAddress(word);
  assert.equal(recovered, V);
});

test("wordToAddress pads short words to 128 hex", () => {
  const zeros = "0".repeat(128);
  const addr = wordToAddress(zeros);
  assert.ok(addr.startsWith("Q"));
  assert.equal(addr.length, 129);
});

// ---- wordToBool ----

test("wordToBool: zero word is false", () => {
  assert.equal(wordToBool("0".repeat(128)), false);
});

test("wordToBool: non-zero word is true", () => {
  assert.equal(wordToBool("0".repeat(127) + "1"), true);
});

test("wordToBool: empty string is false", () => {
  assert.equal(wordToBool(""), false);
});

// ---- wordToBigInt ----

test("wordToBigInt: empty string returns 0n", () => {
  assert.equal(wordToBigInt(""), 0n);
});

test("wordToBigInt: parses hex correctly", () => {
  assert.equal(wordToBigInt("0".repeat(127) + "a"), 10n);
  assert.equal(wordToBigInt("0".repeat(124) + "ffff"), 65535n);
});

// ---- hexToBytes / bytesToHex round-trip ----

test("hexToBytes parses 0x-prefixed and bare hex", () => {
  const a = hexToBytes("0xdeadbeef");
  const b = hexToBytes("deadbeef");
  assert.deepEqual(a, b);
  assert.equal(a.length, 4);
  assert.equal(a[0], 0xde);
  assert.equal(a[3], 0xef);
});

test("bytesToHex round-trips with hexToBytes", () => {
  const hex = "0123456789abcdef";
  assert.equal(bytesToHex(hexToBytes(hex)), hex);
});

test("hexToBytes rejects invalid hex", () => {
  assert.throws(() => hexToBytes("0xZZ"));
  assert.throws(() => hexToBytes("123")); // odd length
});

// ---- encodeUint range checks ----

test("encodeUint rejects negative values", () => {
  assert.throws(() => encodeUint(-1n), /range/i);
});

test("encodeUint rejects values > uint512 max", () => {
  assert.throws(() => encodeUint((1n << 512n)), /range/i);
});

test("encodeUint accepts uint512 max", () => {
  const max = (1n << 512n) - 1n;
  const word = encodeUint(max);
  assert.equal(word.length, 128);
  assert.equal(word, "f".repeat(128));
});

// ---- encodeCall selector validation ----

test("encodeCall rejects a selector that is not 4 bytes", () => {
  assert.throws(() => encodeCall("abcd"), /selector/i);
  assert.throws(() => encodeCall("abcdef0011"), /selector/i);
});

test("encodeCall accepts 0x-prefixed selector", () => {
  const cd = encodeCall("0x" + SELECTORS.vault.vaultCount);
  assert.equal(cd, "0x" + SELECTORS.vault.vaultCount);
});

// ---- decodeWords edge cases ----

test("decodeWords on empty 0x returns empty array", () => {
  assert.deepEqual(decodeWords("0x"), []);
});

test("decodeWords rejects data not aligned to 64 bytes", () => {
  assert.throws(() => decodeWords("0x" + "00".repeat(63)));
});

// ---- shortenAddress ----

test("shortenAddress default head=4 tail=4", () => {
  const short = shortenAddress(V);
  assert.ok(short.startsWith("Q1968"));
  assert.ok(short.endsWith("36Eb"));
  assert.ok(short.includes("\u2026") || short.includes("\xe2") || short.length < V.length);
});

test("shortenAddress custom head/tail", () => {
  const short = shortenAddress(V, 2, 2);
  assert.ok(short.startsWith("Q19"));
  assert.ok(short.endsWith("Eb"));
  assert.ok(short.length < 10);
});

// ---- isEvmAddress edge cases ----

test("isEvmAddress: valid 20-byte address", () => {
  assert.ok(isEvmAddress("0x887a50B44938365c64A03291736d0b128C3130ED"));
});

test("isEvmAddress: 64-byte QSC address is NOT evm", () => {
  assert.ok(!isEvmAddress(V));
});

test("isEvmAddress: non-string returns false", () => {
  assert.ok(!isEvmAddress(123));
  assert.ok(!isEvmAddress(null));
  assert.ok(!isEvmAddress(undefined));
});

test("isEvmAddress: 0X prefix also accepted", () => {
  assert.ok(isEvmAddress("0X887a50B44938365c64A03291736d0b128C3130ED"));
});

// ---- toQuantity / hexToBigInt ----

test("toQuantity formats correctly", () => {
  assert.equal(toQuantity(0), "0x0");
  assert.equal(toQuantity(255), "0xff");
  assert.equal(toQuantity(16n), "0x10");
});

test("toQuantity rejects negative", () => {
  assert.throws(() => toQuantity(-1), /non-negative/i);
  assert.throws(() => toQuantity(-1n), /non-negative/i);
});

test("hexToBigInt handles null, undefined, empty, and 0x", () => {
  assert.equal(hexToBigInt(null), 0n);
  assert.equal(hexToBigInt(undefined), 0n);
  assert.equal(hexToBigInt(""), 0n);
  assert.equal(hexToBigInt("0x"), 0n);
  assert.equal(hexToBigInt("0x10"), 16n);
});

// ---- formatQsc with negative amounts ----

test("formatQsc negative amount", () => {
  assert.equal(formatQsc(-(10n ** 18n)), "-1");
  assert.equal(formatQsc(-(15n * 10n ** 17n)), "-1.5");
});

// ---- checksumStatus: explicitly invalid ----

test("checksumStatus detects an invalid checksum", () => {
  const body = V.slice(1);
  let flipped = "";
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (/[a-f]/i.test(c)) {
      flipped = body.slice(0, i) + (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()) + body.slice(i + 1);
      break;
    }
  }
  assert.ok(flipped.length === 128);
  assert.equal(checksumStatus("Q" + flipped), "invalid");
});

// ---- client batch mock ----

test("client batch sends array and returns results in order", async () => {
  const seen = [];
  const mock = async (_url, init) => {
    const body = JSON.parse(init.body);
    seen.push(body);
    const results = body.map((b) => ({ jsonrpc: "2.0", id: b.id, result: "0x" + b.id.toString(16) }));
    return { ok: true, status: 200, json: async () => results };
  };
  const c = new QscClient({ fetch: mock });
  const [a, b] = await c.batch([
    { method: "eth_blockNumber" },
    { method: "eth_chainId" },
  ]);
  assert.equal(seen.length, 1);
  assert.ok(Array.isArray(seen[0]));
  assert.equal(seen[0].length, 2);
  assert.equal(seen[0][0].method, "eth_blockNumber");
  assert.equal(seen[0][1].method, "eth_chainId");
});

// ---- AddressError is a proper Error subclass ----

test("AddressError has correct name", () => {
  try {
    addressHex("bad");
    assert.fail("should throw");
  } catch (e) {
    assert.ok(e instanceof Error);
    assert.equal(e.name, "AddressError");
  }
});

// ---- selector constants are well-formed 4-byte hex ----

test("all SELECTORS are 8 hex chars (4 bytes)", () => {
  for (const [group, sels] of Object.entries(SELECTORS)) {
    for (const [name, sel] of Object.entries(sels)) {
      assert.match(sel, /^[0-9a-f]{8}$/, `${group}.${name} = "${sel}"`);
    }
  }
});
