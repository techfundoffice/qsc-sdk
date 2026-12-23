"""qsc CLI: python -m qsc_sdk <command>"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone

from .address import (address_hex, to_checksum_address, to_hex_address, checksum_status, is_valid_address,
                      is_evm_address, to_evm_checksum_address, AddressError)
from .client import QscClient, MAINNET_RPC_URL, format_qsc, hex_to_int
from .contracts import get_vault_summary, get_note_pool_v2_summary, verify_mainnet_contracts, MAINNET_CONTRACTS

CLI_VERSION = "0.1.0"

HELP = f"""qsc {CLI_VERSION} - QSC Mainnet (chain ID 7217) developer CLI

Usage: qsc <command> [args] [--rpc <url>] [--json]
   or: python -m qsc_sdk <command> [args]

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
"""


def _parse(argv):
    args, opts = [], {"rpc": None, "json": False}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--rpc":
            i += 1
            opts["rpc"] = argv[i]
        elif a.startswith("--rpc="):
            opts["rpc"] = a[6:]
        elif a == "--json":
            opts["json"] = True
        else:
            args.append(a)
        i += 1
    return args, opts


def _out(as_json, data, text):
    print(json.dumps(data, indent=2) if as_json else text())


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    args, opts = _parse(argv)
    cmd = args[0] if args else "help"
    client = QscClient(rpc_url=opts["rpc"] or os.environ.get("QSC_RPC_URL") or MAINNET_RPC_URL)
    try:
        if cmd in ("help", "--help", "-h"):
            print(HELP, end="")
            return 0
        if cmd in ("version", "--version"):
            print(CLI_VERSION)
            return 0
        if cmd == "status":
            chain_id, block = client.chain_id(), client.block_number()
            data = {"network": "QSC Mainnet", "rpc": client.rpc_url, "chainId": chain_id, "chainIdHex": hex(chain_id),
                    "blockNumber": str(block), "contracts": [{"name": c["name"], "address": c["address"]} for c in MAINNET_CONTRACTS]}
            _out(opts["json"], data, lambda: "\n".join([
                f"network:      {data['network']}", f"rpc:          {data['rpc']}",
                f"chainId:      {chain_id} ({hex(chain_id)}){' ok' if chain_id == 7217 else ' UNEXPECTED'}",
                f"blockNumber:  {block}", f"contracts:    {len(MAINNET_CONTRACTS)} Mainnet contracts registered"]))
            return 0 if chain_id == 7217 else 1
        if cmd == "balance":
            if len(args) < 2:
                raise ValueError("usage: qsc balance <address>")
            addr = to_checksum_address(args[1])
            bal, nonce = client.get_balance(addr), client.get_transaction_count(addr)
            data = {"address": addr, "balance": str(bal), "balanceQsc": format_qsc(bal), "nonce": str(nonce)}
            _out(opts["json"], data, lambda: f"{addr}\nbalance: {data['balanceQsc']} QSC ({bal} smallest units)\nnonce:   {nonce}")
            return 0
        if cmd == "block":
            arg = args[1] if len(args) > 1 else "latest"
            b = client.get_block_by_number(int(arg) if arg.isdigit() else arg, False)
            if not b:
                raise ValueError(f"block {arg} not found")
            ts = hex_to_int(b["timestamp"])
            data = {"number": str(hex_to_int(b["number"])), "hash": b["hash"], "timestamp": ts,
                    "time": datetime.fromtimestamp(ts, timezone.utc).isoformat().replace("+00:00", "Z"),
                    "transactions": len(b.get("transactions") or []), "gasUsed": str(hex_to_int(b.get("gasUsed"))),
                    "gasLimit": str(hex_to_int(b.get("gasLimit"))), "parentHash": b.get("parentHash")}
            _out(opts["json"], data, lambda: "\n".join(f"{k:<13} {v}" for k, v in data.items()))
            return 0
        if cmd == "verify-contracts":
            res = verify_mainnet_contracts(client)
            ok = sum(1 for r in res if r["match"])
            _out(opts["json"], {"matched": ok, "total": len(res), "results": res}, lambda: "\n".join(
                f"{'MATCH   ' if r['match'] else 'MISMATCH'} {r['name']:<40} {r['actualBytes']} B  sha256 {r['actualSha256']}" for r in res)
                + f"\nLive Mainnet RPC: {ok}/{len(res)} SHA-256 match")
            return 0 if ok == len(res) else 1
        if cmd == "validators":
            v = client.get_validators_status()
            _out(opts["json"], v, lambda: "\n".join([
                f"updated:     {v.get('updatedIso')}", f"chainId:     {v.get('chainId')}", f"headBlock:   {v.get('headBlock')}",
                f"validators:  {v.get('totalValidators')} (active {(v.get('counts') or {}).get('active')})",
                f"totalStake:  {v.get('totalEffectiveStakeQSC')} QSC"]))
            return 0
        if cmd == "address":
            if len(args) < 2:
                raise ValueError("usage: qsc address <address>")
            a = args[1]
            if is_evm_address(a):
                data = {"input": a, "type": "evm-20-byte", "checksum": to_evm_checksum_address(a)}
                _out(opts["json"], data, lambda: f"type:     EVM 20-byte\nchecksum: {data['checksum']}")
                return 0
            if not is_valid_address(a):
                raise ValueError("invalid QSC address: expected Q or 0x followed by 128 hex characters")
            data = {"input": a, "type": "qsc-64-byte", "valid": True, "checksum": to_checksum_address(a),
                    "checksumStatus": checksum_status(a), "hex": to_hex_address(a), "lowercaseHex": address_hex(a)}
            _out(opts["json"], data, lambda: f"type:     QSC 64-byte\nchecksum: {data['checksum']} (QIP-55)\nstatus:   {data['checksumStatus']}\nhex:      {data['hex']}")
            return 0
        if cmd == "vaults":
            s = get_vault_summary(client)
            _out(opts["json"], s, lambda: f"QuantumVault {s['address']}\nvaultCount: {s['vaultCount']}  minDelay: {s['minDelaySeconds']}s  maxDelay: {s['maxDelaySeconds']}s\n"
                 + "\n".join(f"  #{v['vaultId']} exists={str(v['exists']).lower()} balance={v['balanceQsc']} QSC delay={v['delaySeconds']}s" for v in s["vaults"]))
            return 0
        if cmd == "pools":
            s = get_note_pool_v2_summary(client)
            _out(opts["json"], s, lambda: f"Note Pool v2 {s['address']}\npoolCount: {s['poolCount']}\n"
                 + "\n".join(f"  pool {p['pool']}: {p['denominationQsc']} QSC  deposits={p['deposits']} withdrawals={p['withdrawals']} balance={p['poolBalanceQsc']} QSC" for p in s["pools"]))
            return 0
        sys.stderr.write(f"unknown command: {cmd}\n\n" + HELP)
        return 2
    except (AddressError, ValueError, RuntimeError, OSError) as e:
        sys.stderr.write(f"error: {e}\n")
        return 1


if __name__ == "__main__":
    sys.exit(main())
