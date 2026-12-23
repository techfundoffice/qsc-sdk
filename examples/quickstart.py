"""Quickstart: python3 examples/quickstart.py"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "packages", "py"))

from qsc_sdk import (QscClient, format_qsc, CONTRACTS, get_vault_summary, get_note_pool_v2_summary,
                     verify_mainnet_contracts, to_checksum_address)

client = QscClient()
print("chainId:", client.chain_id())
print("block:", client.block_number())

vault = CONTRACTS["quantumVault"]["address"]
print("vault (from 0x input):", to_checksum_address("0x" + vault[1:]))
print("vault balance:", format_qsc(client.get_balance("0x" + vault[1:])), "QSC")

vs = get_vault_summary(client)
print("vaultCount:", vs["vaultCount"], "minDelay:", vs["minDelaySeconds"], "maxDelay:", vs["maxDelaySeconds"])

for p in get_note_pool_v2_summary(client)["pools"]:
    print(f"pool {p['pool']}: {p['denominationQsc']} QSC, deposits={p['deposits']}, balance={p['poolBalanceQsc']} QSC")

checks = verify_mainnet_contracts(client)
print(f"bytecode SHA-256 matches: {sum(c['match'] for c in checks)}/{len(checks)}")
