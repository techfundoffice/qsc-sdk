"""QSC Mainnet contract registry, 64-byte Hyperion ABI helpers and read helpers."""
from __future__ import annotations

from typing import Iterable, Optional, Union

from .address import to_checksum_address, sha256_hex
from .client import QscClient, format_qsc

# Hyperion (QRVM) ABI uses 64-byte words, not the 32-byte words of the EVM.
WORD_BYTES = 64
WORD_HEX = WORD_BYTES * 2

CONTRACTS = {
    "quantumVault": {
        "name": "QuantumVault (vault factory)", "network": "QSC Mainnet", "chainId": 7217,
        "address": "Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F075101Cd2263fBF36Eb",
        "runtimeBytes": 4752,
        "runtimeSha256": "3680ad7f3ac1cb280c53739cb687a22800a88a36270079befeba817253393113",
        "runtimeKeccak256": "0x38119ec4dd29a8a9c9ed540c073bfcaa78bc914e19620b8d5c66df5de7c9ddeb",
        "sourceMatch": "exact_match",
    },
    "validatorDeposit": {
        "name": "Validator Deposit Contract", "network": "QSC Mainnet", "chainId": 7217,
        "address": "Q42424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242424242",
        "runtimeBytes": 9146,
        "runtimeSha256": "d6ff9d276fbf9b3fa084f8f88b3f1a6ba1b006bcad1ef2a08220e71f71681d2c",
        "runtimeKeccak256": "0xffaa504d282705a0f05be9570e9c58d4d0146f78bb9a1db1e267178935366c1c",
        "sourceMatch": "exact_match",
    },
    "notePoolV1": {
        "name": "QSCNotePool v1 (legacy note pool)", "network": "QSC Mainnet", "chainId": 7217,
        "address": "Q9c4aB04A060A56c3CE874f79422c0305dDd139Bc674eeE6ba459E5b04D7C64D061193cb1374435bb61457987531dC801E87612b1D5f3564eefC3523519f0FbD4",
        "runtimeBytes": 5625,
        "runtimeSha256": "73b80ca3ed0c54ced6f1576eb0e049833484fa0e8085299706eb5c4d0c961e47",
        "runtimeKeccak256": "0x5925662dfda396f3599b7fdf3c540b2ec72d768cbde144a9a2dfef5569a9cb83",
        "sourceMatch": "exact_match",
    },
    "notePoolV2": {
        "name": "QSCNotePool v2 (FRI-STARK private pool)", "network": "QSC Mainnet", "chainId": 7217,
        "address": "Q49bc362E00302D8834631B138cD9941Ac419e888D8388A62f5384F88B5C349B2862D428E2c9b584adA3d784bCd560f16905006421361d1724891Ac39DD47E7BC",
        "runtimeBytes": 8238,
        "runtimeSha256": "a92abfe332575fc717fbc60fd40117d446049ecf57c7b4b1df6ba8b987b97cde",
        "runtimeKeccak256": "0x7365f3257b73b8b087fe0342e28ceabad73a0e7bf4d5d3eeb8a73a0abad60a62",
        "sourceMatch": "match_modulo_immutables",
        "immutableRanges": [[563, 626], [2360, 2423]],
    },
    "starkVerifier": {
        "name": "QSCStarkVerifier (FRI-STARK verifier)", "network": "QSC Mainnet", "chainId": 7217,
        "address": "QDC5dE9A059dC41771ac4d16712De9c25C75121B3fdBE124045C0137248D356df2089CB0ba6E9c02928903D6E9da3461811DA38565022125De9B87d87D0c9dF51",
        "runtimeBytes": 18887,
        "runtimeSha256": "5cb6fa2df2a9172629f2811d92a444376b442dfd538e8c603ec2a34e024170b7",
        "runtimeKeccak256": "0x3792e83af9fb8cefda237e399d3b8514a4b58f95a220bf8f5c01b141fe36354d",
        "sourceMatch": "exact_match",
    },
    "baseWQSC": {
        "name": "WrappedQSC (wQSC, ERC-20 + ERC-2612 permit)", "network": "Base", "chainId": 8453,
        "address": "0x887a50B44938365C64A03291736d0b128C3130ED",
        "runtimeBytes": 4178,
        "runtimeSha256": "789d4c3726a40645eda7ba1a62508654ff9b25606b53f1d94efa7d32549b5517",
        "runtimeKeccak256": "0xcd1f36444c05fee39373274d1369f91ff8a59d8e3c31e79148120660a102afe8",
        "sourceMatch": "exact_match",
    },
}

MAINNET_CONTRACTS = [CONTRACTS[k] for k in ("quantumVault", "validatorDeposit", "notePoolV1", "notePoolV2", "starkVerifier")]

SELECTORS = {
    "vault": {
        "vaultCount": "a7c6a100",
        "getVault": "f15003bd",
        "timeUntilUnlock": "790f40c8",
        "MAX_DELAY": "4125ff90",
        "MIN_DELAY": "9f81aed7",
    },
    "notePoolV2": {
        "POOL_COUNT": "49abf236",
        "poolBalance": "6a6d964e",
        "denomination": "c34b3a41",
        "nextIndex": "d094a9e3",
        "deposits": "b02c43d0",
        "withdrawals": "5cc07076",
        "currentRoot": "49427343",
    },
}

Arg = Union[int, str]


def hex_to_bytes(h: str) -> bytes:
    h = h[2:] if h[:2].lower() == "0x" else h
    return bytes.fromhex(h)


def encode_uint(value: int) -> str:
    if value < 0 or value >= (1 << 512):
        raise ValueError("value out of uint512 range")
    return format(value, "x").zfill(WORD_HEX)


def encode_address(address: str) -> str:
    return to_checksum_address(address)[1:].lower()


def encode_call(selector: str, args: Optional[Iterable[Arg]] = None) -> str:
    sel = selector[2:] if selector.lower().startswith("0x") else selector
    sel = sel.lower()
    if len(sel) != 8 or any(c not in "0123456789abcdef" for c in sel):
        raise ValueError("selector must be 4 bytes of hex")
    words = [encode_address(a) if isinstance(a, str) else encode_uint(a) for a in (args or [])]
    return "0x" + sel + "".join(words)


def decode_words(data: str) -> list:
    h = data[2:] if data[:2].lower() == "0x" else data
    if len(h) % WORD_HEX:
        raise ValueError(f"return data length {len(h) // 2} is not a multiple of {WORD_BYTES} bytes")
    return [h[i:i + WORD_HEX].lower() for i in range(0, len(h), WORD_HEX)]


def word_to_int(word: str) -> int:
    return int(word, 16) if word else 0


def word_to_bool(word: str) -> bool:
    return word_to_int(word) != 0


def word_to_address(word: str) -> str:
    return to_checksum_address("Q" + word[-128:].zfill(128))


def _read_words(client: QscClient, to: str, selector: str, args=None) -> list:
    return decode_words(client.call(to, encode_call(selector, args)))


def get_vault(client: QscClient, vault_id: int) -> dict:
    v = CONTRACTS["quantumVault"]["address"]
    s = SELECTORS["vault"]
    w = _read_words(client, v, s["getVault"], [vault_id])
    if len(w) < 10:
        raise ValueError(f"getVault returned {len(w)} words, expected 10")
    t = _read_words(client, v, s["timeUntilUnlock"], [vault_id])
    bal = word_to_int(w[5])
    return {
        "vaultId": str(vault_id),
        "exists": word_to_bool(w[0]),
        "owner": word_to_address(w[1]),
        "backupKey": word_to_address(w[2]),
        "safeAddress": word_to_address(w[3]),
        "delaySeconds": str(word_to_int(w[4])),
        "balance": str(bal),
        "balanceQsc": format_qsc(bal),
        "pendingActive": word_to_bool(w[6]),
        "pendingTo": word_to_address(w[7]),
        "pendingAmount": str(word_to_int(w[8])),
        "pendingUnlockAt": str(word_to_int(w[9])),
        "timeUntilUnlock": str(word_to_int(t[0])),
    }


def get_vault_summary(client: QscClient, max_vaults: int = 20) -> dict:
    v = CONTRACTS["quantumVault"]["address"]
    s = SELECTORS["vault"]
    cnt, min_d, max_d = client.batch([
        {"method": "eth_call", "params": [{"to": v, "data": encode_call(s[k])}, "latest"]}
        for k in ("vaultCount", "MIN_DELAY", "MAX_DELAY")
    ])
    count = word_to_int(decode_words(cnt)[0])
    vaults = [get_vault(client, i) for i in range(min(count, max_vaults))]
    return {
        "address": v,
        "vaultCount": str(count),
        "minDelaySeconds": str(word_to_int(decode_words(min_d)[0])),
        "maxDelaySeconds": str(word_to_int(decode_words(max_d)[0])),
        "vaults": vaults,
    }


def get_note_pool_v2_summary(client: QscClient) -> dict:
    p = CONTRACTS["notePoolV2"]["address"]
    s = SELECTORS["notePoolV2"]
    pool_count = word_to_int(decode_words(client.call(p, encode_call(s["POOL_COUNT"])))[0])
    pools = []
    for i in range(pool_count):
        r = client.batch([
            {"method": "eth_call", "params": [{"to": p, "data": encode_call(s[k], [i])}, "latest"]}
            for k in ("denomination", "deposits", "withdrawals", "nextIndex", "poolBalance", "currentRoot")
        ])
        w = [decode_words(x)[0] for x in r]
        den, bal = word_to_int(w[0]), word_to_int(w[4])
        pools.append({
            "pool": i,
            "denomination": str(den),
            "denominationQsc": format_qsc(den),
            "deposits": str(word_to_int(w[1])),
            "withdrawals": str(word_to_int(w[2])),
            "nextIndex": str(word_to_int(w[3])),
            "poolBalance": str(bal),
            "poolBalanceQsc": format_qsc(bal),
            "currentRoot": "0x" + w[5],
        })
    return {"address": p, "poolCount": pool_count, "pools": pools}


def verify_contract_code(client: QscClient, info: dict) -> dict:
    code = hex_to_bytes(client.get_code(info["address"]))
    actual = sha256_hex(code)
    return {
        "name": info["name"],
        "network": info["network"],
        "address": info["address"],
        "expectedBytes": info["runtimeBytes"],
        "actualBytes": len(code),
        "expectedSha256": info["runtimeSha256"],
        "actualSha256": actual,
        "match": actual == info["runtimeSha256"] and len(code) == info["runtimeBytes"],
    }


def verify_mainnet_contracts(client: QscClient) -> list:
    return [verify_contract_code(client, c) for c in MAINNET_CONTRACTS]
