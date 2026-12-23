#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { QscClient, MAINNET_RPC_URL, formatQsc } from "./client.js";
import {
  addressHex,
  toChecksumAddress,
  toHexAddress,
  checksumStatus,
  isValidAddress,
  isEvmAddress,
  toEvmChecksumAddress,
} from "./address.js";
import { getVaultSummary, getNotePoolV2Summary, verifyMainnetContracts, MAINNET_CONTRACTS } from "./contracts.js";

export const CLI_VERSION = "0.1.0";

const HELP = `qsc ${CLI_VERSION} - QSC Mainnet (chain ID 7217) developer CLI

Usage: qsc <command> [args] [--rpc <url>] [--json]

Commands:
  status                 Chain ID, latest block and contract registry summary
  balance <address>      Balance of a QSC address (Q... or 0x + 128 hex)
  block [latest|number]  Block header (default: latest)
  verify-contracts       Compare live runtime bytecode SHA-256 of the 5 Mainnet contracts
  validators             Public validator status snapshot
  address <address>      Validate / QIP-55-checksum an address
  vaults                 QuantumVault summary (vault count, delays, vaults)
  pools                  Note Pool v2 summary (denominations, deposits, balances)
  help                   Show this help
`;

function parseArgs(argv: string[]) {
  const args: string[] = [];
  const opts: { rpc?: string; json: boolean } = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--rpc") opts.rpc = argv[++i];
    else if (a.startsWith("--rpc=")) opts.rpc = a.slice(6);
    else if (a === "--json") opts.json = true;
    else args.push(a);
  }
  return { args, opts };
}

function out(json: boolean, data: unknown, text: () => string) {
  process.stdout.write(json ? JSON.stringify(data, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n" : text() + "\n");
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  const { args, opts } = parseArgs(argv);
  const cmd = args[0] ?? "help";
  const client = new QscClient({ rpcUrl: opts.rpc ?? process.env.QSC_RPC_URL ?? MAINNET_RPC_URL });
  try {
    switch (cmd) {
      case "help":
      case "--help":
      case "-h":
        process.stdout.write(HELP);
        return 0;
      case "--version":
      case "version":
        process.stdout.write(CLI_VERSION + "\n");
        return 0;
      case "status": {
        const [chainId, block] = await Promise.all([client.chainId(), client.blockNumber()]);
        const data = { network: "QSC Mainnet", rpc: client.rpcUrl, chainId, chainIdHex: "0x" + chainId.toString(16), blockNumber: block.toString(), contracts: MAINNET_CONTRACTS.map((c) => ({ name: c.name, address: c.address })) };
        out(opts.json, data, () => [`network:      ${data.network}`, `rpc:          ${data.rpc}`, `chainId:      ${chainId} (${data.chainIdHex})${chainId === 7217 ? " ok" : " UNEXPECTED"}`, `blockNumber:  ${block}`, `contracts:    ${MAINNET_CONTRACTS.length} Mainnet contracts registered`].join("\n"));
        return chainId === 7217 ? 0 : 1;
      }
      case "balance": {
        if (!args[1]) throw new Error("usage: qsc balance <address>");
        const addr = toChecksumAddress(args[1]);
        const bal = await client.getBalance(addr);
        const nonce = await client.getTransactionCount(addr);
        const data = { address: addr, balance: bal.toString(), balanceQsc: formatQsc(bal), nonce: nonce.toString() };
        out(opts.json, data, () => `${addr}\nbalance: ${data.balanceQsc} QSC (${bal} smallest units)\nnonce:   ${nonce}`);
        return 0;
      }
      case "block": {
        const arg = args[1] ?? "latest";
        const tag: string | bigint = /^\d+$/.test(arg) ? BigInt(arg) : arg;
        const b = await client.getBlockByNumber(tag, false);
        if (!b) throw new Error(`block ${arg} not found`);
        const ts = Number(BigInt(b.timestamp));
        const data = { number: BigInt(b.number).toString(), hash: b.hash, timestamp: ts, time: new Date(ts * 1000).toISOString(), transactions: (b.transactions ?? []).length, gasUsed: BigInt(b.gasUsed ?? "0x0").toString(), gasLimit: BigInt(b.gasLimit ?? "0x0").toString(), parentHash: b.parentHash };
        out(opts.json, data, () => Object.entries(data).map(([k, v]) => `${k.padEnd(13)} ${v}`).join("\n"));
        return 0;
      }
      case "verify-contracts": {
        const res = await verifyMainnetContracts(client);
        const ok = res.filter((r) => r.match).length;
        out(opts.json, { matched: ok, total: res.length, results: res }, () =>
          res.map((r) => `${r.match ? "MATCH   " : "MISMATCH"} ${r.name.padEnd(40)} ${r.actualBytes} B  sha256 ${r.actualSha256}`).join("\n") + `\nLive Mainnet RPC: ${ok}/${res.length} SHA-256 match`,
        );
        return ok === res.length ? 0 : 1;
      }
      case "validators": {
        const v = await client.getValidatorsStatus();
        out(opts.json, v, () => [`updated:     ${v.updatedIso}`, `chainId:     ${v.chainId}`, `headBlock:   ${v.headBlock}`, `validators:  ${v.totalValidators} (active ${v.counts?.active})`, `totalStake:  ${v.totalEffectiveStakeQSC} QSC`].join("\n"));
        return 0;
      }
      case "address": {
        const a = args[1];
        if (!a) throw new Error("usage: qsc address <address>");
        if (isEvmAddress(a)) {
          const data = { input: a, type: "evm-20-byte", checksum: toEvmChecksumAddress(a) };
          out(opts.json, data, () => `type:     EVM 20-byte\nchecksum: ${data.checksum}`);
          return 0;
        }
        if (!isValidAddress(a)) throw new Error("invalid QSC address: expected Q or 0x followed by 128 hex characters");
        const data = { input: a, type: "qsc-64-byte", valid: true, checksum: toChecksumAddress(a), checksumStatus: checksumStatus(a), hex: toHexAddress(a), lowercaseHex: addressHex(a) };
        out(opts.json, data, () => `type:     QSC 64-byte\nchecksum: ${data.checksum} (QIP-55)\nstatus:   ${data.checksumStatus}\nhex:      ${data.hex}`);
        return 0;
      }
      case "vaults": {
        const s = await getVaultSummary(client);
        out(opts.json, s, () => `QuantumVault ${s.address}\nvaultCount: ${s.vaultCount}  minDelay: ${s.minDelaySeconds}s  maxDelay: ${s.maxDelaySeconds}s\n` + s.vaults.map((v) => `  #${v.vaultId} exists=${v.exists} balance=${v.balanceQsc} QSC delay=${v.delaySeconds}s`).join("\n"));
        return 0;
      }
      case "pools": {
        const s = await getNotePoolV2Summary(client);
        out(opts.json, s, () => `Note Pool v2 ${s.address}\npoolCount: ${s.poolCount}\n` + s.pools.map((p) => `  pool ${p.pool}: ${p.denominationQsc} QSC  deposits=${p.deposits} withdrawals=${p.withdrawals} balance=${p.poolBalanceQsc} QSC`).join("\n"));
        return 0;
      }
      default:
        process.stderr.write(`unknown command: ${cmd}\n\n` + HELP);
        return 2;
    }
  } catch (e: any) {
    process.stderr.write(`error: ${e?.message ?? e}\n`);
    return 1;
  }
}

function isMain(): boolean {
  try {
    if (!process.argv[1]) return false;
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  main().then((code) => {
    process.exitCode = code;
  });
}
