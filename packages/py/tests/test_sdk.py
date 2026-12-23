import json
import os
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

from qsc_sdk import (  # noqa: E402
    to_checksum_address, address_hex, is_valid_address, checksum_status, to_hex_address, to_evm_checksum_address,
    QscClient, RpcError, format_qsc, encode_call, encode_uint, decode_words, word_to_int, WORD_BYTES,
    CONTRACTS, MAINNET_CONTRACTS, SELECTORS, get_vault_summary, get_note_pool_v2_summary, verify_mainnet_contracts,
)

VECTORS = [
    "Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F075101Cd2263fBF36Eb",
    "Q49bc362E00302D8834631B138cD9941Ac419e888D8388A62f5384F88B5C349B2862D428E2c9b584adA3d784bCd560f16905006421361d1724891Ac39DD47E7BC",
    "QDC5dE9A059dC41771ac4d16712De9c25C75121B3fdBE124045C0137248D356df2089CB0ba6E9c02928903D6E9da3461811DA38565022125De9B87d87D0c9dF51",
    "Q9c4aB04A060A56c3CE874f79422c0305dDd139Bc674eeE6ba459E5b04D7C64D061193cb1374435bb61457987531dC801E87612b1D5f3564eefC3523519f0FbD4",
]


def cli(*args):
    p = subprocess.run([sys.executable, "-m", "qsc_sdk", *args], cwd=ROOT, capture_output=True, text=True, timeout=120)
    return p.returncode, p.stdout, p.stderr


class UnitTests(unittest.TestCase):
    def test_qip55_vectors(self):
        for v in VECTORS:
            self.assertEqual(to_checksum_address(v), v)
            self.assertEqual(to_checksum_address("Q" + v[1:].lower()), v)
            self.assertEqual(to_checksum_address("0x" + v[1:].upper()), v)
            self.assertEqual(checksum_status(v), "valid")
            self.assertEqual(checksum_status("Q" + v[1:].lower()), "unchecksummed")

    def test_address_validation(self):
        v = VECTORS[0]
        self.assertEqual(address_hex("0x" + v[1:]), v[1:].lower())
        self.assertEqual(to_hex_address(v), "0x" + v[1:].lower())
        self.assertTrue(is_valid_address(v))
        self.assertFalse(is_valid_address("0x887a50B44938365C64A03291736d0b128C3130ED"))
        self.assertFalse(is_valid_address("Q1234"))
        self.assertFalse(is_valid_address(v[1:]))

    def test_eip55_base_wqsc(self):
        self.assertEqual(to_evm_checksum_address("0x887a50b44938365c64a03291736d0b128c3130ed"), CONTRACTS["baseWQSC"]["address"])

    def test_abi_64_byte_words(self):
        self.assertEqual(WORD_BYTES, 64)
        self.assertEqual(len(encode_uint(1)), 128)
        cd = encode_call(SELECTORS["vault"]["getVault"], [3])
        self.assertEqual(cd, "0xf15003bd" + "0" * 127 + "3")
        words = decode_words("0x" + encode_uint(5) + encode_uint(7))
        self.assertEqual(len(words), 2)
        self.assertEqual(word_to_int(words[1]), 7)
        with self.assertRaises(ValueError):
            decode_words("0x" + "00" * 32)

    def test_format_qsc(self):
        self.assertEqual(format_qsc(10 ** 18), "1")
        self.assertEqual(format_qsc(15 * 10 ** 17), "1.5")
        self.assertEqual(format_qsc(0), "0")

    def test_registry(self):
        self.assertEqual(len(MAINNET_CONTRACTS), 5)
        for c in MAINNET_CONTRACTS:
            self.assertEqual(to_checksum_address(c["address"]), c["address"])

    def test_mock_normalises_0x_to_q(self):
        seen = []

        def opener(url, body, headers):
            b = json.loads(body)
            seen.append(b)
            return json.dumps({"jsonrpc": "2.0", "id": b["id"], "result": "0x10"}).encode()

        c = QscClient(opener=opener)
        self.assertEqual(c.get_balance("0x" + VECTORS[0][1:].lower()), 16)
        self.assertEqual(seen[0]["params"][0], VECTORS[0])
        self.assertEqual(seen[0]["method"], "eth_getBalance")

    def test_mock_rpc_error(self):
        def opener(url, body, headers):
            return json.dumps({"jsonrpc": "2.0", "id": 1, "error": {"code": -32601, "message": "nope"}}).encode()

        with self.assertRaises(RpcError):
            QscClient(opener=opener).chain_id()

    def test_mock_send_raw_uses_qrl(self):
        seen = []

        def opener(url, body, headers):
            b = json.loads(body)
            seen.append(b["method"])
            return json.dumps({"jsonrpc": "2.0", "id": b["id"], "result": "0xabc"}).encode()

        QscClient(opener=opener).send_raw_transaction("0x01")
        self.assertEqual(seen, ["qrl_sendRawTransaction"])


class LiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = QscClient()

    def test_chain_id(self):
        self.assertEqual(self.c.chain_id(), 7217)

    def test_blocks(self):
        self.assertGreater(self.c.block_number(), 0)
        self.assertTrue(self.c.get_block_by_number("latest")["hash"])
        self.assertTrue(self.c.get_block_by_number(0)["hash"])

    def test_balance_nonce_code(self):
        a = CONTRACTS["quantumVault"]["address"]
        self.assertEqual(self.c.get_balance(a), self.c.get_balance("0x" + a[1:]))
        self.assertGreaterEqual(self.c.get_transaction_count(a), 0)
        self.assertGreater(len(self.c.get_code(a)), 2)

    def test_verify_contracts_5_of_5(self):
        res = verify_mainnet_contracts(self.c)
        self.assertEqual(len(res), 5)
        for r in res:
            self.assertTrue(r["match"], f"{r['name']}: {r['actualSha256']} ({r['actualBytes']} B)")

    def test_vault_summary(self):
        s = get_vault_summary(self.c)
        self.assertGreaterEqual(int(s["vaultCount"]), 0)
        self.assertEqual(s["minDelaySeconds"], "15")
        self.assertEqual(s["maxDelaySeconds"], "31536000")

    def test_note_pool_v2_summary(self):
        s = get_note_pool_v2_summary(self.c)
        self.assertEqual(s["poolCount"], 4)
        self.assertEqual([p["denominationQsc"] for p in s["pools"]], ["1", "10", "100", "1000"])
        for p in s["pools"]:
            self.assertEqual(int(p["poolBalance"]), (int(p["deposits"]) - int(p["withdrawals"])) * int(p["denomination"]))
            self.assertEqual(len(p["currentRoot"]), 130)

    def test_validators(self):
        v = self.c.get_validators_status()
        self.assertEqual(v["chainId"], 7217)
        self.assertGreater(v["totalValidators"], 0)

    def test_call(self):
        r = self.c.call(CONTRACTS["quantumVault"]["address"], encode_call(SELECTORS["vault"]["vaultCount"]))
        self.assertEqual(len(decode_words(r)), 1)


class CliTests(unittest.TestCase):
    def test_help(self):
        rc, out, _ = cli("help")
        self.assertEqual(rc, 0)
        self.assertIn("verify-contracts", out)

    def test_status(self):
        rc, out, err = cli("status")
        self.assertEqual(rc, 0, err)
        self.assertIn("7217 (0x1c31) ok", out)

    def test_balance(self):
        rc, out, err = cli("balance", "0x" + CONTRACTS["validatorDeposit"]["address"][1:], "--json")
        self.assertEqual(rc, 0, err)
        self.assertEqual(json.loads(out)["address"], CONTRACTS["validatorDeposit"]["address"])

    def test_block(self):
        for a in ("latest", "0"):
            rc, out, err = cli("block", a)
            self.assertEqual(rc, 0, err)
            self.assertIn("hash", out)

    def test_verify_contracts(self):
        rc, out, err = cli("verify-contracts")
        self.assertEqual(rc, 0, err + out)
        self.assertIn("5/5 SHA-256 match", out)

    def test_validators(self):
        rc, out, err = cli("validators")
        self.assertEqual(rc, 0, err)
        self.assertIn("chainId:     7217", out)

    def test_address(self):
        rc, out, err = cli("address", "0x" + VECTORS[1][1:].lower())
        self.assertEqual(rc, 0, err)
        self.assertIn(VECTORS[1], out)
        rc, _, _ = cli("address", "Q12")
        self.assertEqual(rc, 1)

    def test_vaults_pools(self):
        rc, _, err = cli("vaults")
        self.assertEqual(rc, 0, err)
        rc, out, err = cli("pools", "--json")
        self.assertEqual(rc, 0, err)
        self.assertEqual(json.loads(out)["poolCount"], 4)

    def test_unknown(self):
        rc, _, _ = cli("frobnicate")
        self.assertEqual(rc, 2)


if __name__ == "__main__":
    unittest.main()
