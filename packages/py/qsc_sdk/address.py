"""QSC (QRVM) address utilities.

QSC Mainnet accounts are 64-byte addresses written as "Q" + 128 hex characters,
checksummed with QIP-55: SHAKE256 over the 128 lowercase ASCII hex characters;
hex letter i is upper-cased when nibble i of the digest is >= 8
(same rule as go-qrl common/types.go qip55AddressHex).

The live public RPC only accepts the "Q" prefix, so the SDK accepts "0x" + 128 hex
locally and normalises it to "Q...". 20-byte EVM addresses (e.g. Base wQSC) use EIP-55.
"""
from __future__ import annotations

import hashlib
import re

QSC_ADDRESS_BYTES = 64
_HEX128 = re.compile(r"^[0-9a-fA-F]{128}$")
_HEX40 = re.compile(r"^[0-9a-fA-F]{40}$")


class AddressError(ValueError):
    pass


def address_hex(value: str) -> str:
    """Return the 128 lowercase hex chars of a QSC address (Q/q or 0x prefix accepted)."""
    if not isinstance(value, str):
        raise AddressError("address must be a string")
    s = value.strip()
    if s[:1] in ("Q", "q"):
        body = s[1:]
    elif s[:2].lower() == "0x":
        body = s[2:]
    else:
        raise AddressError(f'address must start with "Q" or "0x": {s}')
    if not _HEX128.match(body):
        raise AddressError(f"QSC address must be 128 hex characters (64 bytes), got {len(body)}")
    return body.lower()


def is_valid_address(value) -> bool:
    try:
        address_hex(value)
        return True
    except AddressError:
        return False


def is_evm_address(value) -> bool:
    return isinstance(value, str) and value.strip()[:2].lower() == "0x" and bool(_HEX40.match(value.strip()[2:]))


def to_checksum_address(value: str) -> str:
    """QIP-55 checksummed 'Q' + 128 mixed-case hex."""
    lower = address_hex(value)
    digest = hashlib.shake_256(lower.encode("ascii")).digest(64)
    out = ["Q"]
    for i, c in enumerate(lower):
        byte = digest[i >> 1]
        nibble = byte >> 4 if i % 2 == 0 else byte & 0x0F
        out.append(c.upper() if nibble >= 8 else c)
    return "".join(out)


to_q_address = to_checksum_address


def to_hex_address(value: str) -> str:
    return "0x" + address_hex(value)


def checksum_status(value: str) -> str:
    """'unchecksummed' (all lower/upper), 'valid' or 'invalid'."""
    s = value.strip()
    body = re.sub(r"^(Q|q|0x|0X)", "", s)
    address_hex(s)
    if body == body.lower() or body == body.upper():
        return "unchecksummed"
    return "valid" if body == to_checksum_address(s)[1:] else "invalid"


def shorten_address(value: str, head: int = 4, tail: int = 4) -> str:
    q = to_checksum_address(value)
    return f"{q[:1 + head]}\u2026{q[len(q) - tail:]}"


# ---- Keccak-256 (original Keccak padding) for EIP-55 ----
_RC = [0x0000000000000001, 0x0000000000008082, 0x800000000000808A, 0x8000000080008000,
       0x000000000000808B, 0x0000000080000001, 0x8000000080008081, 0x8000000000008009,
       0x000000000000008A, 0x0000000000000088, 0x0000000080008009, 0x000000008000000A,
       0x000000008000808B, 0x800000000000008B, 0x8000000000008089, 0x8000000000008003,
       0x8000000000008002, 0x8000000000000080, 0x000000000000800A, 0x800000008000000A,
       0x8000000080008081, 0x8000000000008080, 0x0000000080000001, 0x8000000080008008]
_R = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]]
_M = (1 << 64) - 1


def _rol(x, n):
    return ((x << n) | (x >> (64 - n))) & _M if n else x


def keccak256(data: bytes) -> bytes:
    rate = 136
    a = [[0] * 5 for _ in range(5)]
    p = bytearray(data)
    p.append(0x01)
    while len(p) % rate:
        p.append(0x00)
    p[-1] |= 0x80
    for off in range(0, len(p), rate):
        blk = p[off:off + rate]
        for i in range(rate // 8):
            a[i % 5][i // 5] ^= int.from_bytes(blk[i * 8:i * 8 + 8], "little")
        for rc in _RC:
            c = [a[x][0] ^ a[x][1] ^ a[x][2] ^ a[x][3] ^ a[x][4] for x in range(5)]
            d = [c[(x - 1) % 5] ^ _rol(c[(x + 1) % 5], 1) for x in range(5)]
            for x in range(5):
                for y in range(5):
                    a[x][y] ^= d[x]
            b = [[0] * 5 for _ in range(5)]
            for x in range(5):
                for y in range(5):
                    b[y][(2 * x + 3 * y) % 5] = _rol(a[x][y], _R[x][y])
            for x in range(5):
                for y in range(5):
                    a[x][y] = b[x][y] ^ ((~b[(x + 1) % 5][y]) & b[(x + 2) % 5][y])
            a[0][0] ^= rc
    return b"".join(a[i % 5][i // 5].to_bytes(8, "little") for i in range(4))


def to_evm_checksum_address(value: str) -> str:
    if not is_evm_address(value):
        raise AddressError("not a 20-byte EVM address")
    lower = value.strip()[2:].lower()
    h = keccak256(lower.encode("ascii")).hex()
    return "0x" + "".join(c.upper() if int(h[i], 16) >= 8 else c for i, c in enumerate(lower))


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()
