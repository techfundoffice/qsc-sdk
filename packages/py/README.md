# qsc-sdk (Python)

Python SDK and CLI for QSC Mainnet (chain ID 7217). Standard library only (Python >= 3.9).

```bash
pip install .            # from packages/py
python -m qsc_sdk status
python -m qsc_sdk verify-contracts
```

```python
from qsc_sdk import QscClient, verify_mainnet_contracts, to_checksum_address

client = QscClient()
print(client.chain_id(), client.block_number())
print(to_checksum_address("0x" + "19" * 64))
for r in verify_mainnet_contracts(client):
    print(r["name"], r["match"])
```

See the repository README for endpoints, address rules and the security/audit status.
