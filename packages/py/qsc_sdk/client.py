"""Minimal JSON-RPC client for the QSC Mainnet (chain ID 7217) public gateway."""
from __future__ import annotations

import json
import urllib.request
from typing import Any, Iterable, Optional, Union

from .address import to_checksum_address

MAINNET_RPC_URL = "https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/rpc/mainnet"
VALIDATORS_STATUS_URL = "https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/data/validators-status.json"
MAINNET_CHAIN_ID = 7217
QSC_DECIMALS = 18
PLANCK_PER_QSC = 10 ** 18

BlockTag = Union[str, int]


class RpcError(RuntimeError):
    def __init__(self, code: int, message: str, data: Any = None):
        super().__init__(f"RPC error {code}: {message}")
        self.code = code
        self.data = data


def hex_to_int(h: Optional[str]) -> int:
    if h in (None, "", "0x"):
        return 0
    return int(h, 16)


def to_quantity(n: int) -> str:
    if n < 0:
        raise ValueError("quantity must be non-negative")
    return hex(n)


def format_qsc(amount: int, decimals: int = QSC_DECIMALS) -> str:
    neg = amount < 0
    v = -amount if neg else amount
    base = 10 ** decimals
    whole, frac = divmod(v, base)
    fs = str(frac).zfill(decimals).rstrip("0")
    return ("-" if neg else "") + str(whole) + ("." + fs if fs else "")


def _block_param(block: BlockTag) -> str:
    return to_quantity(block) if isinstance(block, int) else block


class QscClient:
    def __init__(self, rpc_url: str = MAINNET_RPC_URL, validators_url: str = VALIDATORS_STATUS_URL,
                 timeout: float = 30.0, opener=None):
        self.rpc_url = rpc_url
        self.validators_url = validators_url
        self.timeout = timeout
        self._opener = opener  # optional callable(url, body_bytes|None, headers) -> bytes (for tests)
        self._id = 0

    def _http(self, url: str, body: Optional[bytes], headers: dict) -> bytes:
        if self._opener is not None:
            return self._opener(url, body, headers)
        req = urllib.request.Request(url, data=body, headers={**headers, "user-agent": "qsc-sdk-python/0.1.0"},
                                     method="POST" if body is not None else "GET")
        with urllib.request.urlopen(req, timeout=self.timeout) as r:
            return r.read()

    def request(self, method: str, params: Optional[list] = None) -> Any:
        self._id += 1
        body = json.dumps({"jsonrpc": "2.0", "id": self._id, "method": method, "params": params or []}).encode()
        msg = json.loads(self._http(self.rpc_url, body, {"content-type": "application/json", "accept": "application/json"}))
        if msg.get("error"):
            e = msg["error"]
            raise RpcError(e.get("code", -1), e.get("message", "unknown error"), e.get("data"))
        return msg.get("result")

    def batch(self, calls: Iterable[dict]) -> list:
        calls = list(calls)
        ids = []
        payload = []
        for c in calls:
            self._id += 1
            ids.append(self._id)
            payload.append({"jsonrpc": "2.0", "id": self._id, "method": c["method"], "params": c.get("params", [])})
        msgs = json.loads(self._http(self.rpc_url, json.dumps(payload).encode(), {"content-type": "application/json", "accept": "application/json"}))
        if not isinstance(msgs, list):
            msgs = [msgs]
        by_id = {m.get("id"): m for m in msgs}
        out = []
        for i in ids:
            m = by_id.get(i)
            if m is None:
                raise RuntimeError(f"missing batch response for id {i}")
            if m.get("error"):
                e = m["error"]
                raise RpcError(e.get("code", -1), e.get("message", "unknown error"), e.get("data"))
            out.append(m.get("result"))
        return out

    @staticmethod
    def normalize_address(address: str) -> str:
        return to_checksum_address(address)

    def chain_id(self) -> int:
        return hex_to_int(self.request("eth_chainId"))

    def block_number(self) -> int:
        return hex_to_int(self.request("eth_blockNumber"))

    def get_balance(self, address: str, block: BlockTag = "latest") -> int:
        return hex_to_int(self.request("eth_getBalance", [to_checksum_address(address), _block_param(block)]))

    def get_transaction_count(self, address: str, block: BlockTag = "latest") -> int:
        return hex_to_int(self.request("eth_getTransactionCount", [to_checksum_address(address), _block_param(block)]))

    def get_code(self, address: str, block: BlockTag = "latest") -> str:
        return self.request("eth_getCode", [to_checksum_address(address), _block_param(block)])

    def get_storage_at(self, address: str, slot: Union[str, int], block: BlockTag = "latest") -> str:
        s = to_quantity(slot) if isinstance(slot, int) else slot
        return self.request("eth_getStorageAt", [to_checksum_address(address), s, _block_param(block)])

    def get_block_by_number(self, block: BlockTag = "latest", full_transactions: bool = False) -> Any:
        return self.request("eth_getBlockByNumber", [_block_param(block), full_transactions])

    def get_block_by_hash(self, h: str, full_transactions: bool = False) -> Any:
        return self.request("eth_getBlockByHash", [h, full_transactions])

    def get_transaction_by_hash(self, h: str) -> Any:
        return self.request("eth_getTransactionByHash", [h])

    def get_transaction_receipt(self, h: str) -> Any:
        return self.request("eth_getTransactionReceipt", [h])

    def gas_price(self) -> int:
        return hex_to_int(self.request("eth_gasPrice"))

    def _call_object(self, to: str, data: str, sender: Optional[str] = None, value: Optional[int] = None) -> dict:
        o = {"to": to_checksum_address(to), "data": data}
        if sender:
            o["from"] = to_checksum_address(sender)
        if value is not None:
            o["value"] = to_quantity(value)
        return o

    def call(self, to: str, data: str, block: BlockTag = "latest", sender: Optional[str] = None) -> str:
        return self.request("eth_call", [self._call_object(to, data, sender), _block_param(block)])

    def estimate_gas(self, to: str, data: str = "0x", block: BlockTag = "latest", sender: Optional[str] = None,
                     value: Optional[int] = None) -> int:
        return hex_to_int(self.request("eth_estimateGas", [self._call_object(to, data, sender, value), _block_param(block)]))

    def send_raw_transaction(self, signed_tx: str) -> str:
        """Broadcast an already-signed raw tx. The public gateway requires qrl_sendRawTransaction."""
        if not re_hex(signed_tx):
            raise ValueError("signed_tx must be 0x-prefixed hex")
        return self.request("qrl_sendRawTransaction", [signed_tx])

    def get_validators_status(self) -> Any:
        return json.loads(self._http(self.validators_url, None, {"accept": "application/json"}))


def re_hex(s: str) -> bool:
    import re
    return isinstance(s, str) and bool(re.match(r"^0x[0-9a-fA-F]+$", s))
