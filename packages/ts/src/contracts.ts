import { toChecksumAddress, sha256Hex, keccak256Hex } from "./address.js";
import { QscClient, formatQsc } from "./client.js";

/** Hyperion (QRVM) ABI uses 64-byte words, not the 32-byte words of the EVM. */
export const WORD_BYTES = 64;
export const WORD_HEX = WORD_BYTES * 2;

export interface ContractInfo {
  name: string;
  network: "QSC Mainnet" | "Base";
  chainId: number;
  address: string;
  runtimeBytes: number;
  /** SHA-256 of the deployed runtime bytecode. */
  runtimeSha256: string;
  runtimeKeccak256: string;
  sourceMatch: "exact_match" | "match_modulo_immutables";
  /** Byte ranges [start, end) that hold immutable values (only for match_modulo_immutables). */
  immutableRanges?: [number, number][];
}

export const CONTRACTS = {
  quantumVault: {
    name: "QuantumVault (vault factory)",
    network: "QSC Mainnet",
    chainId: 7217,
    address: "Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F075101Cd2263fBF36Eb",
    runtimeBytes: 4752,
    runtimeSha256: "3680ad7f3ac1cb280c53739cb687a22800a88a36270079befeba817253393113",
    runtimeKeccak256: "0x38119ec4dd29a8a9c9ed540c073bfcaa78bc914e19620b8d5c66df5de7c9ddeb",
    sourceMatch: "exact_match",
  },
  validatorDeposit: {
    name: "Validator Deposit Contract",
    network: "QSC Mainnet",
    chainId: 7217,
    address: "Q42424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242",
    runtimeBytes: 9146,
    runtimeSha256: "d6ff9d276fbf9b3fa084f8f88b3f1a6ba1b006bcad1ef2a08220e71f71681d2c",
    runtimeKeccak256: "0xffaa504d282705a0f05be9570e9c58d4d0146f78bb9a1db1e267178935366c1c",
    sourceMatch: "exact_match",
  },
  notePoolV1: {
    name: "QSCNotePool v1 (legacy note pool)",
    network: "QSC Mainnet",
    chainId: 7217,
    address: "Q9c4aB04A060A56c3CE874f79422c0305dDd139Bc674eeE6ba459E5b04D7C64D061193cb1374435bb61457987531dC801E87612b1D5f3564eefC3523519f0FbD4",
    runtimeBytes: 5625,
    runtimeSha256: "73b80ca3ed0c54ced6f1576eb0e049833484fa0e8085299706eb5c4d0c961e47",
    runtimeKeccak256: "0x5925662dfda396f3599b7fdf3c540b2ec72d768cbde144a9a2dfef5569a9cb83",
    sourceMatch: "exact_match",
  },
  notePoolV2: {
    name: "QSCNotePool v2 (FRI-STARK private pool)",
    network: "QSC Mainnet",
    chainId: 7217,
    address: "Q49bc362E00302D8834631B138cD9941Ac419e888D8388A62f5384F88B5C349B2862D428E2c9b584adA3d784bCd560f16905006421361d1724891Ac39DD47E7BC",
    runtimeBytes: 8238,
    runtimeSha256: "a92abfe332575fc717fbc60fd40117d446049ecf57c7b4b1df6ba8b987b97cde",
    runtimeKeccak256: "0x7365f3257b73b8b087fe0342e28ceabad73a0e7bf4d5d3eeb8a73a0abad60a62",
    sourceMatch: "match_modulo_immutables",
    immutableRanges: [[563, 626], [2360, 2423]],
  },
  starkVerifier: {
    name: "QSCStarkVerifier (FRI-STARK verifier)",
    network: "QSC Mainnet",
    chainId: 7217,
    address: "QDC5dE9A059dC41771ac4d16712De9c25C75121B3fdBE124045C0137248D356df2089CB0ba6E9c02928903D6E9da3461811DA38565022125De9B87d87D0c9dF51",
    runtimeBytes: 18887,
    runtimeSha256: "5cb6fa2df2a9172629f2811d92a444376b442dfd538e8c603ec2a34e024170b7",
    runtimeKeccak256: "0x3792e83af9fb8cefda237e399d3b8514a4b58f95a220bf8f5c01b141fe36354d",
    sourceMatch: "exact_match",
  },
  baseWQSC: {
    name: "WrappedQSC (wQSC, ERC-20 + ERC-2612 permit)",
    network: "Base",
    chainId: 8453,
    address: "0x887a50B44938365C64A03291736d0b128C3130ED",
    runtimeBytes: 4178,
    runtimeSha256: "789d4c3726a40645eda7ba1a62508654ff9b25606b53f1d94efa7d32549b5517",
    runtimeKeccak256: "0xcd1f36444c05fee39373274d1369f91ff8a59d8e3c31e79148120660a102afe8",
    sourceMatch: "exact_match",
  },
} as const satisfies Record<string, ContractInfo>;

/** The five QSC Mainnet contracts covered by the public /security verification hub. */
export const MAINNET_CONTRACTS: ContractInfo[] = [
  CONTRACTS.quantumVault,
  CONTRACTS.validatorDeposit,
  CONTRACTS.notePoolV1,
  CONTRACTS.notePoolV2,
  CONTRACTS.starkVerifier,
];

export const SELECTORS = {
  vault: {
    vaultCount: "a7c6a100",
    getVault: "f15003bd",
    timeUntilUnlock: "790f40c8",
    MAX_DELAY: "4125ff90",
    MIN_DELAY: "9f81aed7",
  },
  notePoolV2: {
    POOL_COUNT: "49abf236",
    poolBalance: "6a6d964e",
    denomination: "c34b3a41",
    nextIndex: "d094a9e3",
    deposits: "b02c43d0",
    withdrawals: "5cc07076",
    currentRoot: "49427343",
  },
} as const;

// ---- 64-byte ABI helpers ----

export function hexToBytes(hex: string): Uint8Array {
  const h = hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
  if (h.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(h)) throw new TypeError("invalid hex");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

const UINT512_MAX = (1n << 512n) - 1n;

/** Encode an unsigned integer as one 64-byte (uint512) ABI word. */
export function encodeUint(value: bigint | number): string {
  const v = BigInt(value);
  if (v < 0n || v > UINT512_MAX) throw new RangeError("value out of uint512 range");
  return v.toString(16).padStart(WORD_HEX, "0");
}

/** Encode a QSC address (64 bytes) as one ABI word. */
export function encodeAddress(address: string): string {
  return toChecksumAddress(address).slice(1).toLowerCase();
}

/** Build calldata: 4-byte selector + 64-byte argument words. */
export function encodeCall(selector: string, args: (bigint | number | string)[] = []): string {
  const sel = selector.replace(/^0x/, "").toLowerCase();
  if (!/^[0-9a-f]{8}$/.test(sel)) throw new TypeError("selector must be 4 bytes of hex");
  const words = args.map((a) => (typeof a === "string" ? encodeAddress(a) : encodeUint(a)));
  return "0x" + sel + words.join("");
}

/** Split return data into 64-byte words (hex, no 0x). */
export function decodeWords(data: string): string[] {
  const h = data.startsWith("0x") ? data.slice(2) : data;
  if (h.length % WORD_HEX !== 0) throw new Error(`return data length ${h.length / 2} is not a multiple of ${WORD_BYTES} bytes`);
  const out: string[] = [];
  for (let i = 0; i < h.length; i += WORD_HEX) out.push(h.slice(i, i + WORD_HEX).toLowerCase());
  return out;
}

export function wordToBigInt(word: string): bigint {
  return word === "" ? 0n : BigInt("0x" + word);
}

export function wordToBool(word: string): boolean {
  return wordToBigInt(word) !== 0n;
}

/** A QSC address word -> QIP-55 "Q..." address. */
export function wordToAddress(word: string): string {
  return toChecksumAddress("Q" + word.slice(-128).padStart(128, "0"));
}

// ---- Contract reads ----

async function readWords(client: QscClient, to: string, selector: string, args: (bigint | number | string)[] = []): Promise<string[]> {
  return decodeWords(await client.call({ to, data: encodeCall(selector, args) }));
}

export interface VaultInfo {
  vaultId: string;
  exists: boolean;
  owner: string;
  backupKey: string;
  safeAddress: string;
  delaySeconds: string;
  balance: string;
  balanceQsc: string;
  pendingActive: boolean;
  pendingTo: string;
  pendingAmount: string;
  pendingUnlockAt: string;
  timeUntilUnlock: string;
}

export async function getVault(client: QscClient, vaultId: bigint | number): Promise<VaultInfo> {
  const v = CONTRACTS.quantumVault.address;
  const w = await readWords(client, v, SELECTORS.vault.getVault, [vaultId]);
  if (w.length < 10) throw new Error(`getVault returned ${w.length} words, expected 10`);
  const t = await readWords(client, v, SELECTORS.vault.timeUntilUnlock, [vaultId]);
  const bal = wordToBigInt(w[5]);
  return {
    vaultId: BigInt(vaultId).toString(),
    exists: wordToBool(w[0]),
    owner: wordToAddress(w[1]),
    backupKey: wordToAddress(w[2]),
    safeAddress: wordToAddress(w[3]),
    delaySeconds: wordToBigInt(w[4]).toString(),
    balance: bal.toString(),
    balanceQsc: formatQsc(bal),
    pendingActive: wordToBool(w[6]),
    pendingTo: wordToAddress(w[7]),
    pendingAmount: wordToBigInt(w[8]).toString(),
    pendingUnlockAt: wordToBigInt(w[9]).toString(),
    timeUntilUnlock: wordToBigInt(t[0]).toString(),
  };
}

export interface VaultSummary {
  address: string;
  vaultCount: string;
  minDelaySeconds: string;
  maxDelaySeconds: string;
  vaults: VaultInfo[];
}

/** Read vaultCount, MIN/MAX_DELAY and (up to maxVaults) each vault's state. */
export async function getVaultSummary(client: QscClient, maxVaults = 20): Promise<VaultSummary> {
  const v = CONTRACTS.quantumVault.address;
  const [cnt, minD, maxD] = await client.batch([
    { method: "eth_call", params: [{ to: v, data: encodeCall(SELECTORS.vault.vaultCount) }, "latest"] },
    { method: "eth_call", params: [{ to: v, data: encodeCall(SELECTORS.vault.MIN_DELAY) }, "latest"] },
    { method: "eth_call", params: [{ to: v, data: encodeCall(SELECTORS.vault.MAX_DELAY) }, "latest"] },
  ]) as string[];
  const count = wordToBigInt(decodeWords(cnt)[0]);
  const vaults: VaultInfo[] = [];
  const n = count < BigInt(maxVaults) ? Number(count) : maxVaults;
  for (let i = 0; i < n; i++) vaults.push(await getVault(client, i));
  return {
    address: v,
    vaultCount: count.toString(),
    minDelaySeconds: wordToBigInt(decodeWords(minD)[0]).toString(),
    maxDelaySeconds: wordToBigInt(decodeWords(maxD)[0]).toString(),
    vaults,
  };
}

export interface NotePoolInfo {
  pool: number;
  denomination: string;
  denominationQsc: string;
  deposits: string;
  withdrawals: string;
  nextIndex: string;
  poolBalance: string;
  poolBalanceQsc: string;
  currentRoot: string;
}

export interface NotePoolV2Summary {
  address: string;
  poolCount: number;
  pools: NotePoolInfo[];
}

export async function getNotePoolV2Summary(client: QscClient): Promise<NotePoolV2Summary> {
  const p = CONTRACTS.notePoolV2.address;
  const poolCount = Number(wordToBigInt(decodeWords(await client.call({ to: p, data: encodeCall(SELECTORS.notePoolV2.POOL_COUNT) }))[0]));
  const pools: NotePoolInfo[] = [];
  for (let i = 0; i < poolCount; i++) {
    const s = SELECTORS.notePoolV2;
    const r = (await client.batch(
      [s.denomination, s.deposits, s.withdrawals, s.nextIndex, s.poolBalance, s.currentRoot].map((sel) => ({
        method: "eth_call",
        params: [{ to: p, data: encodeCall(sel, [i]) }, "latest"],
      })),
    )) as string[];
    const w = r.map((x) => decodeWords(x)[0]);
    const den = wordToBigInt(w[0]);
    const bal = wordToBigInt(w[4]);
    pools.push({
      pool: i,
      denomination: den.toString(),
      denominationQsc: formatQsc(den),
      deposits: wordToBigInt(w[1]).toString(),
      withdrawals: wordToBigInt(w[2]).toString(),
      nextIndex: wordToBigInt(w[3]).toString(),
      poolBalance: bal.toString(),
      poolBalanceQsc: formatQsc(bal),
      currentRoot: "0x" + w[5],
    });
  }
  return { address: p, poolCount, pools };
}

export interface CodeVerification {
  name: string;
  network: string;
  address: string;
  expectedBytes: number;
  actualBytes: number;
  expectedSha256: string;
  actualSha256: string;
  match: boolean;
}

/** Fetch runtime code via eth_getCode and compare its SHA-256 with the published hash. */
export async function verifyContractCode(client: QscClient, info: ContractInfo): Promise<CodeVerification> {
  const code = await client.getCode(info.address);
  const bytes = hexToBytes(code);
  const actual = sha256Hex(bytes);
  return {
    name: info.name,
    network: info.network,
    address: info.address,
    expectedBytes: info.runtimeBytes,
    actualBytes: bytes.length,
    expectedSha256: info.runtimeSha256,
    actualSha256: actual,
    match: actual === info.runtimeSha256 && bytes.length === info.runtimeBytes,
  };
}

/** Verify all five QSC Mainnet contracts. */
export async function verifyMainnetContracts(client: QscClient): Promise<CodeVerification[]> {
  const out: CodeVerification[] = [];
  for (const c of MAINNET_CONTRACTS) out.push(await verifyContractCode(client, c));
  return out;
}

export { keccak256Hex };
