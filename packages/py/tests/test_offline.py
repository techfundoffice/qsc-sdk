"""Offline unit tests for QSC SDK helpers that need no network access."""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, ROOT)

from qsc_sdk import (  # noqa: E402
    to_checksum_address, address_hex, is_valid_address, checksum_status, to_hex_address,
    shorten_address, is_evm_address, to_evm_checksum_address, AddressError,
    QscClient, RpcError, format_qsc, hex_to_int,
    encode_uint, encode_address, encode_call, decode_words, word_to_int, word_to_bool,
    word_to_address, hex_to_bytes, WORD_BYTES, CONTRACTS, SELECTORS,
)
from qsc_sdk.client import to_quantity, hex_to_int as _hex_to_int

V = ("Q196829ecF88453b4976861733f3E7a7C4F7181df8B33216a6223263Dc95d5C5d2Bb645273163eDd2e446417832ac55C28E9A78380447F07"
     "5101Cd2263fBF36Eb")


class EncodeAddressTests(unittest.TestCase):
    def test_produces_128_lowercase_hex(self):
        word = encode_address(V)
        self.assertEqual(len(word), 128)
        self.assertEqual(word, word.lower())
        self.assertEqual(word, V[1:].lower())

    def test_round_trip_with_word_to_address(self):
        word = encode_address(V)
        self.assertEqual(word_to_address(word), V)

    def test_word_to_address_pads_zeros(self):
        addr = word_to_address("0" * 128)
        self.assertTrue(addr.startswith("Q"))
        self.assertEqual(len(addr), 129)


class WordToBoolTests(unittest.TestCase):
    def test_zero_is_false(self):
        self.assertFalse(word_to_bool("0" * 128))

    def test_nonzero_is_true(self):
        self.assertTrue(word_to_bool("0" * 127 + "1"))

    def test_empty_is_false(self):
        self.assertFalse(word_to_bool(""))


class WordToIntTests(unittest.TestCase):
    def test_empty_returns_zero(self):
        self.assertEqual(word_to_int(""), 0)

    def test_parses_hex(self):
        self.assertEqual(word_to_int("0" * 127 + "a"), 10)
        self.assertEqual(word_to_int("0" * 124 + "ffff"), 65535)


class HexToBytesTests(unittest.TestCase):
    def test_parses_0x_prefix(self):
        self.assertEqual(hex_to_bytes("0xdeadbeef"), b"\xde\xad\xbe\xef")

    def test_parses_bare_hex(self):
        self.assertEqual(hex_to_bytes("deadbeef"), b"\xde\xad\xbe\xef")

    def test_round_trip(self):
        h = "0123456789abcdef"
        self.assertEqual(hex_to_bytes(h).hex(), h)


class EncodeUintRangeTests(unittest.TestCase):
    def test_rejects_negative(self):
        with self.assertRaises(ValueError):
            encode_uint(-1)

    def test_rejects_above_uint512(self):
        with self.assertRaises(ValueError):
            encode_uint(1 << 512)

    def test_accepts_uint512_max(self):
        word = encode_uint((1 << 512) - 1)
        self.assertEqual(len(word), 128)
        self.assertEqual(word, "f" * 128)


class EncodeCallTests(unittest.TestCase):
    def test_rejects_short_selector(self):
        with self.assertRaises(TypeError):
            encode_call("abcd")

    def test_rejects_long_selector(self):
        with self.assertRaises(TypeError):
            encode_call("abcdef0011")

    def test_accepts_0x_prefix(self):
        cd = encode_call("0x" + SELECTORS["vault"]["vaultCount"])
        self.assertEqual(cd, "0x" + SELECTORS["vault"]["vaultCount"])


class DecodeWordsEdgeCases(unittest.TestCase):
    def test_empty_0x_returns_empty(self):
        self.assertEqual(decode_words("0x"), [])

    def test_rejects_unaligned_data(self):
        with self.assertRaises(Exception):
            decode_words("0x" + "00" * 63)


class ShortenAddressTests(unittest.TestCase):
    def test_default(self):
        short = shorten_address(V)
        self.assertTrue(short.startswith("Q1968"))
        self.assertTrue(short.endswith("36Eb"))
        self.assertIn("\u2026", short)
        self.assertLess(len(short), len(V))

    def test_custom_head_tail(self):
        short = shorten_address(V, 2, 2)
        self.assertEqual(short, "Q19\u2026Eb")


class IsEvmAddressEdgeCases(unittest.TestCase):
    def test_valid_20_byte(self):
        self.assertTrue(is_evm_address("0x887a50B44938365c64A03291736d0b128C3130ED"))

    def test_qsc_address_is_not_evm(self):
        self.assertFalse(is_evm_address(V))

    def test_non_string(self):
        self.assertFalse(is_evm_address(123))
        self.assertFalse(is_evm_address(None))

    def test_0X_prefix(self):
        self.assertTrue(is_evm_address("0X887a50B44938365c64A03291736d0b128C3130ED"))


class ToQuantityTests(unittest.TestCase):
    def test_zero(self):
        self.assertEqual(to_quantity(0), "0x0")

    def test_positive(self):
        self.assertEqual(to_quantity(255), "0xff")

    def test_rejects_negative(self):
        with self.assertRaises(ValueError):
            to_quantity(-1)


class HexToIntTests(unittest.TestCase):
    def test_none(self):
        self.assertEqual(hex_to_int(None), 0)

    def test_empty(self):
        self.assertEqual(hex_to_int(""), 0)

    def test_bare_0x(self):
        self.assertEqual(hex_to_int("0x"), 0)

    def test_normal(self):
        self.assertEqual(hex_to_int("0x10"), 16)


class FormatQscNegativeTests(unittest.TestCase):
    def test_negative_one(self):
        self.assertEqual(format_qsc(-(10 ** 18)), "-1")

    def test_negative_fractional(self):
        self.assertEqual(format_qsc(-(15 * 10 ** 17)), "-1.5")


class ChecksumStatusInvalidTests(unittest.TestCase):
    def test_flipped_case_is_invalid(self):
        body = V[1:]
        flipped = None
        for i, c in enumerate(body):
            if c.isalpha():
                flipped = body[:i] + (c.upper() if c.islower() else c.lower()) + body[i + 1:]
                break
        self.assertIsNotNone(flipped)
        self.assertEqual(checksum_status("Q" + flipped), "invalid")


class BatchMockTests(unittest.TestCase):
    def test_batch_sends_array(self):
        seen = []

        def opener(url, body, headers):
            reqs = json.loads(body)
            seen.append(reqs)
            results = [{"jsonrpc": "2.0", "id": r["id"], "result": hex(r["id"])} for r in reqs]
            return json.dumps(results).encode()

        c = QscClient(opener=opener)
        a, b = c.batch([
            {"method": "eth_blockNumber"},
            {"method": "eth_chainId"},
        ])
        self.assertEqual(len(seen), 1)
        self.assertIsInstance(seen[0], list)
        self.assertEqual(len(seen[0]), 2)
        self.assertEqual(seen[0][0]["method"], "eth_blockNumber")
        self.assertEqual(seen[0][1]["method"], "eth_chainId")


class AddressErrorTests(unittest.TestCase):
    def test_is_value_error(self):
        with self.assertRaises(AddressError):
            address_hex("bad")

    def test_subclass_of_value_error(self):
        try:
            address_hex("bad")
        except AddressError as e:
            self.assertIsInstance(e, ValueError)


class SelectorConstantsTests(unittest.TestCase):
    def test_all_selectors_are_4_bytes(self):
        import re
        for group_name, sels in SELECTORS.items():
            for name, sel in sels.items():
                self.assertRegex(sel, r"^[0-9a-f]{8}$",
                                 f"{group_name}.{name} = {sel!r}")


if __name__ == "__main__":
    unittest.main()
