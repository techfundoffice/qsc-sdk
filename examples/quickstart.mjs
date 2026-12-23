// Quickstart: node examples/quickstart.mjs   (after: cd packages/ts && npm install && npm run build)
import { QscClient, formatQsc, CONTRACTS, getVaultSummary, getNotePoolV2Summary, verifyMainnetContracts, toChecksumAddress } from "../packages/ts/dist/index.js";

const client = new QscClient();
console.log("chainId:", await client.chainId());
console.log("block:", (await client.blockNumber()).toString());

const vault = CONTRACTS.quantumVault.address;
console.log("vault (from 0x input):", toChecksumAddress("0x" + vault.slice(1)));
console.log("vault balance:", formatQsc(await client.getBalance("0x" + vault.slice(1))), "QSC");

const vs = await getVaultSummary(client);
console.log("vaultCount:", vs.vaultCount, "minDelay:", vs.minDelaySeconds, "maxDelay:", vs.maxDelaySeconds);

const ps = await getNotePoolV2Summary(client);
for (const p of ps.pools) console.log(`pool ${p.pool}: ${p.denominationQsc} QSC, deposits=${p.deposits}, balance=${p.poolBalanceQsc} QSC`);

const checks = await verifyMainnetContracts(client);
console.log(`bytecode SHA-256 matches: ${checks.filter((c) => c.match).length}/${checks.length}`);
