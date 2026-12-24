# QuantumVault source

This directory publishes the Hyperion source for the QuantumVault factory on QSC Mainnet.

| Item | Value |
|---|---|
| Contract | QuantumVault (vault factory) |
| Network | QSC Mainnet, chain ID 7217 |
| Address | `Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F075101Cd2263fBF36Eb` |
| Source file | [`QuantumVault.hyp`](./QuantumVault.hyp) |
| Compiler | Hyperion `0.3.1+commit.f8af5b22`, optimizer enabled, 200 runs |
| Deployed runtime | 4752 bytes |
| Runtime SHA-256 | `3680ad7f3ac1cb280c53739cb687a22800a88a36270079befeba817253393113` |
| Runtime Keccak-256 | `0x38119ec4dd29a8a9c9ed540c073bfcaa78bc914e19620b8d5c66df5de7c9ddeb` |
| Source SHA-256 | `553b53a85b4b2c5251578c27b2711b34f79d6e6662dc584277f0cf65cd9e5695` |

## Where the source was found

The source was not in the four public QSC repositories. It was on the build box at `/workspace/quantum-coin/quantum-vault/contracts/QuantumVault.hyp`, next to `QuantumVault.build.json`, `ReentrancyAttacker.hyp`, and a local deployment record.

The deployment record names this address, deployment transaction `0xcce4fbdb3dc29b21354f51e5054821f278419b36bf11d5d4e9351fc7c65b794e`, and block 114338. That record is not copied here because it also contains test-key material.

## Verification

On 24 Dec 2026, `eth_getCode` against `https://rpc.quantumsolutioncoin.com` for the address above returned 4752 bytes whose SHA-256 is `3680ad7f3ac1cb280c53739cb687a22800a88a36270079befeba817253393113`.

That is the same length and SHA-256 as the deployed bytecode in [`QuantumVault.build.json`](./QuantumVault.build.json), and the same hash published by this SDK in `packages/ts/src/contracts.ts`.

The SDK previously described this match as `exact_match` without publishing the source. This directory is that source.

`ReentrancyAttacker.hyp` is the test attacker compiled alongside the vault. It is not the deployed factory.

License of the contract source: GPL-3.0, as marked in `QuantumVault.hyp`.
