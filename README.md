# qsc-sdk

Developer SDK and CLI for **QSC (Quantum Solution Coin) Mainnet**, chain ID **7217** (`0x1c31`).

Two packages with the same API and CLI:

| Package | Path | Runtime | Dependencies |
| --- | --- | --- | --- |
| TypeScript / JavaScript (ESM) | [`packages/ts`](packages/ts) | Node.js >= 18 | none (uses built-in `node:crypto`) |
| Python | [`packages/py`](packages/py) | Python >= 3.9 | none (standard library) |

## Live endpoints

- Mainnet JSON-RPC: `https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/rpc/mainnet`
- Validator status: `https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/data/validators-status.json`
- RPC reference: `https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/docs/rpc.html`
- Security & contract verification hub: `https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/security`

## Address rules

- QSC accounts are 64-byte addresses: `Q` + 128 hex characters, checksummed with **QIP-55** (SHAKE256 over the 128 lowercase hex characters; hex letter *i* is upper-cased when nibble *i* of the digest is >= 8).
- The SDK accepts `Q...` or `0x` + 128 hex as input and always normalises to the QIP-55 `Q...` form before calling the public RPC (which only accepts the `Q` prefix).
- 20-byte EVM addresses such as Base wQSC (`0x887a50B44938365C64A03291736d0b128C3130ED`) are handled separately with EIP-55.

## RPC notes

- `eth_*` read methods work on the public gateway: `eth_chainId`, `eth_blockNumber`, `eth_getBalance`, `eth_getTransactionCount`, `eth_getCode`, `eth_getBlockByNumber`, `eth_getTransactionReceipt`, `eth_call`, `eth_estimateGas`.
- Broadcasting an already-signed raw transaction **must** use `qrl_sendRawTransaction` (`client.sendRawTransaction` / `client.send_raw_transaction`). The SDK never holds keys or signs.
- Hyperion (QRVM) ABI encoding uses **64-byte words** (uint512), not the EVM's 32-byte words. The SDK's ABI helpers use 64-byte words.

## TypeScript quickstart

```bash
git clone https://github.com/techfundoffice/qsc-sdk.git
cd qsc-sdk/packages/ts
npm install
npm run build          # tsc -> dist/
npm test               # node --test (unit + live Mainnet 7217)
node dist/cli.js status
node dist/cli.js verify-contracts
node ../../examples/quickstart.mjs
```

```ts
import { QscClient, getNotePoolV2Summary, verifyMainnetContracts } from "./dist/index.js";

const client = new QscClient();
console.log(await client.chainId());            // 7217
console.log(await client.blockNumber());
console.log(await getNotePoolV2Summary(client));
console.log(await verifyMainnetContracts(client));
```

## Python quickstart

```bash
cd qsc-sdk/packages/py
pip install .
python3 -m unittest discover -s tests -v   # unit + live Mainnet 7217
python3 -m qsc_sdk status
python3 -m qsc_sdk verify-contracts
python3 ../../examples/quickstart.py
```

```python
from qsc_sdk import QscClient, get_vault_summary, verify_mainnet_contracts

client = QscClient()
print(client.chain_id())          # 7217
print(get_vault_summary(client))
for r in verify_mainnet_contracts(client):
    print(r["name"], r["match"])
```

## CLI

```
qsc status                 Chain ID, latest block and contract registry summary
qsc balance <address>      Balance of a QSC address (Q... or 0x + 128 hex)
qsc block [latest|number]  Block header
qsc verify-contracts       Live runtime bytecode SHA-256 check of the 5 Mainnet contracts
qsc validators             Public validator status snapshot
qsc address <address>      Validate / QIP-55-checksum an address
qsc vaults                 QuantumVault summary
qsc pools                  Note Pool v2 summary
```

Options: `--json` for JSON output, `--rpc <url>` (or `QSC_RPC_URL`) to use another gateway.

## Mainnet contracts

| Contract | Address | Runtime | SHA-256 |
| --- | --- | --- | --- |
| QuantumVault | `Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F075101Cd2263fBF36Eb` | 4752 B | `3680ad7f3ac1cb280c53739cb687a22800a88a36270079befeba817253393113` |
| Validator Deposit | `Q42424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242` | 9146 B | `d6ff9d276fbf9b3fa084f8f88b3f1a6ba1b006bcad1ef2a08220e71f71681d2c` |
| QSCNotePool v1 | `Q9c4aB04A060A56c3CE874f79422c0305dDd139Bc674eeE6ba459E5b04D7C64D061193cb1374435bb61457987531dC801E87612b1D5f3564eefC3523519f0FbD4` | 5625 B | `73b80ca3ed0c54ced6f1576eb0e049833484fa0e8085299706eb5c4d0c961e47` |
| QSCNotePool v2 | `Q49bc362E00302D8834631B138cD9941Ac419e888D8388A62f5384F88B5C349B2862D428E2c9b584adA3d784bCd560f16905006421361d1724891Ac39DD47E7BC` | 8238 B | `a92abfe332575fc717fbc60fd40117d446049ecf57c7b4b1df6ba8b987b97cde` |
| QSCStarkVerifier | `QDC5dE9A059dC41771ac4d16712De9c25C75121B3fdBE124045C0137248D356df2089CB0ba6E9c02928903D6E9da3461811DA38565022125De9B87d87D0c9dF51` | 18887 B | `5cb6fa2df2a9172629f2811d92a444376b442dfd538e8c603ec2a34e024170b7` |
| Base wQSC (Base, chain 8453) | `0x887a50B44938365C64A03291736d0b128C3130ED` | 4178 B | `789d4c3726a40645eda7ba1a62508654ff9b25606b53f1d94efa7d32549b5517` |

`verify-contracts` fetches each Mainnet contract's runtime code with `eth_getCode` and compares SHA-256 against the table above (the same hashes as the [/security](https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/security) hub).

Hyperion selectors used by the SDK:

- QuantumVault: `vaultCount()` `a7c6a100`, `getVault(uint512)` `f15003bd`, `timeUntilUnlock(uint512)` `790f40c8`, `MAX_DELAY()` `4125ff90`, `MIN_DELAY()` `9f81aed7`
- Note Pool v2: `POOL_COUNT()` `49abf236`, `poolBalance` `6a6d964e`, `denomination` `c34b3a41`, `nextIndex` `d094a9e3`, `deposits` `b02c43d0`, `withdrawals` `5cc07076`, `currentRoot` `49427343`

## Security and audit status

QSC has **no external third-party audit yet**. The contract hashes above come from internal automated verification (source-to-bytecode comparison and live RPC checks). Treat this SDK as pre-audit software. Report vulnerabilities privately to **cloudcomputerai.com@gmail.com** (see [SECURITY.md](SECURITY.md)).

## License

[MIT](LICENSE)
