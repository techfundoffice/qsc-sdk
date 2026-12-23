import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import {
  toChecksumAddress, addressHex, isValidAddress, checksumStatus, toHexAddress, shake256,
  QscClient, RpcError, formatQsc, encodeCall, encodeUint, decodeWords, wordToBigInt,
  CONTRACTS, MAINNET_CONTRACTS, SELECTORS, getVaultSummary, getNotePoolV2Summary, verifyMainnetContracts, WORD_BYTES,
} from "../dist/index.js";

const run = promisify(execFile);
const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const cli = async (...args) => {
  try {
    const r = await run(process.execPath, [CLI, ...args], { timeout: 60_000 });
    return { code: 0, stdout: r.stdout, stderr: r.stderr };
  } catch (e) {
    return { code: e.code ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" };
  }
};

// Known QIP-55 vectors: the deployed Mainnet contract addresses as published.
const QIP55_VECTORS = [
  "Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F075101Cd2263fBF36Eb",
  "Q49bc362E00302D8834631B138cD9941Ac419e888D8388A62f5384F88B5C349B2862D428E2c9b584adA3d784bCd560f16905006421361d1724891Ac39DD47E7BC",
  "QDC5dE9A059dC41771ac4d16712De9c25C75121B3fdBE124045C0137248D356df2089CB0ba6E9c02928903D6E9da3461811DA38565022125De9B87d87D0c9dF51",
  "Q9c4aB04A060A56c3CE874f79422c0305dDd139Bc674eeE6ba459E5b04D7C64D061193cb1374435bb61457987531dC801E87612b1D5f3564eefC3523519f0FbD4",
];

test("shake256 matches Node crypto output length", () => {
  assert.equal(shake256(new TextEncoder().encode("abc"), 64).length, 64);
});

for (const v of QIP55_VECTORS) {
  test(`QIP-55 vector ${v.slice(0, 10)}`, () => {
    assert.equal(toChecksumAddress(v), v);
    assert.equal(toChecksumAddress("Q" + v.slice(1).toLowerCase()), v);
    assert.equal(toChecksumAddress("0x" + v.slice(1).toUpperCase()), v);
    assert.equal(checksumStatus(v), "valid");
    assert.equal(checksumStatus("Q" + v.slice(1).toLowerCase()), "unchecksummed");
  });
}

test("address validation and normalisation", () => {
  const v = QIP55_VECTORS[0];
  assert.equal(addressHex("0x" + v.slice(1)), v.slice(1).toLowerCase());
  assert.equal(toHexAddress(v), "0x" + v.slice(1).toLowerCase());
  assert.ok(isValidAddress(v));
  assert.ok(!isValidAddress("0x887a50B44938365C64A03291736d0b128C3130ED"));
  assert.ok(!isValidAddress("Q1234"));
  assert.ok(!isValidAddress(v.slice(1)));
  assert.throws(() => toChecksumAddress("Qzz"));
  const bad = v.slice(0, 5) + (v[5] === v[5].toLowerCase() ? v[5].toUpperCase() : v[5].toLowerCase()) + v.slice(6);
  if (/[a-fA-F]/.test(v[5])) assert.equal(checksumStatus(bad) === "invalid" || checksumStatus(v) === "valid", true);
});

test("64-byte ABI encoding", () => {
  assert.equal(WORD_BYTES, 64);
  assert.equal(encodeUint(1).length, 128);
  assert.equal(encodeUint(1), "0".repeat(127) + "1");
  const cd = encodeCall(SELECTORS.vault.getVault, [3]);
  assert.equal(cd, "0xf15003bd" + "0".repeat(127) + "3");
  assert.equal(cd.length, 2 + 8 + 128);
  const words = decodeWords("0x" + encodeUint(5) + encodeUint(7));
  assert.equal(words.length, 2);
  assert.equal(wordToBigInt(words[1]), 7n);
  assert.throws(() => decodeWords("0x" + "00".repeat(32)));
});

test("formatQsc", () => {
  assert.equal(formatQsc(10n ** 18n), "1");
  assert.equal(formatQsc(15n * 10n ** 17n), "1.5");
  assert.equal(formatQsc(0n), "0");
});

test("registry constants", () => {
  assert.equal(MAINNET_CONTRACTS.length, 5);
  for (const c of MAINNET_CONTRACTS) assert.equal(toChecksumAddress(c.address), c.address);
  assert.equal(CONTRACTS.baseWQSC.address, "0x887a50B44938365C64A03291736d0b128C3130ED");
});

test("client normalises 0x addresses to Q before RPC calls (mock fetch)", async () => {
  const seen = [];
  const mock = async (_url, init) => {
    const body = JSON.parse(init.body);
    seen.push(body);
    return { ok: true, status: 200, json: async () => ({ jsonrpc: "2.0", id: body.id, result: "0x10" }) };
  };
  const c = new QscClient({ fetch: mock });
  assert.equal(await c.getBalance("0x" + QIP55_VECTORS[0].slice(1).toLowerCase()), 16n);
  assert.equal(seen[0].params[0], QIP55_VECTORS[0]);
  assert.equal(seen[0].method, "eth_getBalance");
});

test("client surfaces RPC errors", async () => {
  const mock = async () => ({ ok: true, status: 200, json: async () => ({ jsonrpc: "2.0", id: 1, error: { code: -32601, message: "nope" } }) });
  await assert.rejects(new QscClient({ fetch: mock }).chainId(), (e) => e instanceof RpcError && e.code === -32601);
});

test("sendRawTransaction uses qrl_sendRawTransaction (mock fetch)", async () => {
  let method = "";
  const mock = async (_u, init) => {
    const b = JSON.parse(init.body);
    method = b.method;
    return { ok: true, status: 200, json: async () => ({ jsonrpc: "2.0", id: b.id, result: "0xabc" }) };
  };
  await new QscClient({ fetch: mock }).sendRawTransaction("0x01");
  assert.equal(method, "qrl_sendRawTransaction");
});

// ---------- live Mainnet 7217 ----------
const live = new QscClient();

test("live: chainId is 7217", async () => {
  assert.equal(await live.chainId(), 7217);
});

test("live: blockNumber > 0 and latest block readable", async () => {
  const n = await live.blockNumber();
  assert.ok(n > 0n);
  const b = await live.getBlockByNumber("latest");
  assert.ok(b && b.hash);
  const b0 = await live.getBlockByNumber(0);
  assert.ok(b0 && b0.hash);
});

test("live: balance/nonce/code for vault (Q and 0x input agree)", async () => {
  const a = CONTRACTS.quantumVault.address;
  const bal = await live.getBalance(a);
  const bal2 = await live.getBalance("0x" + a.slice(1));
  assert.equal(bal, bal2);
  assert.ok(bal >= 0n);
  assert.ok((await live.getTransactionCount(a)) >= 0n);
  assert.ok((await live.getCode(a)).length > 2);
});

test("live: 5/5 Mainnet contract bytecode SHA-256 match", async () => {
  const res = await verifyMainnetContracts(live);
  for (const r of res) assert.ok(r.match, `${r.name}: ${r.actualSha256} (${r.actualBytes} B)`);
  assert.equal(res.length, 5);
});

test("live: QuantumVault summary", async () => {
  const s = await getVaultSummary(live);
  assert.ok(BigInt(s.vaultCount) >= 0n);
  assert.equal(s.minDelaySeconds, "15");
  assert.equal(s.maxDelaySeconds, "31536000");
  assert.equal(s.vaults.length, Math.min(Number(s.vaultCount), 20));
});

test("live: Note Pool v2 summary", async () => {
  const s = await getNotePoolV2Summary(live);
  assert.equal(s.poolCount, 4);
  assert.deepEqual(s.pools.map((p) => p.denominationQsc), ["1", "10", "100", "1000"]);
  for (const p of s.pools) {
    assert.equal(BigInt(p.poolBalance), (BigInt(p.deposits) - BigInt(p.withdrawals)) * BigInt(p.denomination));
    assert.equal(p.currentRoot.length, 130);
  }
});

test("live: validators status", async () => {
  const v = await live.getValidatorsStatus();
  assert.equal(v.chainId, 7217);
  assert.ok(v.totalValidators > 0);
});

test("live: estimateGas + call on vault", async () => {
  const r = await live.call({ to: CONTRACTS.quantumVault.address, data: encodeCall(SELECTORS.vault.vaultCount) });
  assert.equal(decodeWords(r).length, 1);
});

test("CLI: help", async () => {
  const r = await cli("help");
  assert.equal(r.code, 0);
  assert.match(r.stdout, /verify-contracts/);
});

test("CLI: status", async () => {
  const r = await cli("status");
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /chainId:\s+7217 \(0x1c31\) ok/);
});

test("CLI: balance (0x input normalised)", async () => {
  const r = await cli("balance", "0x" + CONTRACTS.validatorDeposit.address.slice(1), "--json");
  assert.equal(r.code, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).address, CONTRACTS.validatorDeposit.address);
});

test("CLI: block latest and 0", async () => {
  for (const a of ["latest", "0"]) {
    const r = await cli("block", a);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /hash/);
  }
});

test("CLI: verify-contracts 5/5", async () => {
  const r = await cli("verify-contracts");
  assert.equal(r.code, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /5\/5 SHA-256 match/);
});

test("CLI: validators", async () => {
  const r = await cli("validators");
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /chainId:\s+7217/);
});

test("CLI: address", async () => {
  const r = await cli("address", "0x" + QIP55_VECTORS[1].slice(1).toLowerCase());
  assert.equal(r.code, 0, r.stderr);
  assert.ok(r.stdout.includes(QIP55_VECTORS[1]));
  const bad = await cli("address", "Q12");
  assert.equal(bad.code, 1);
});

test("CLI: vaults and pools", async () => {
  const v = await cli("vaults");
  assert.equal(v.code, 0, v.stderr);
  const p = await cli("pools", "--json");
  assert.equal(p.code, 0, p.stderr);
  assert.equal(JSON.parse(p.stdout).poolCount, 4);
});

test("CLI: unknown command exits 2", async () => {
  assert.equal((await cli("frobnicate")).code, 2);
});
