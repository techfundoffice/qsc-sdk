# Security Policy

## Reporting a vulnerability

Please report security issues privately by email to **cloudcomputerai.com@gmail.com**. Do not open public GitHub issues for suspected vulnerabilities. Include steps to reproduce and the affected package/version where possible.

- Public security & contract-verification hub: https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/security
- security.txt: https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/.well-known/security.txt

## Scope and notes

- `qsc-sdk` is a read-only client and CLI. It never stores, derives or transmits private keys and does not sign transactions; `sendRawTransaction` only relays transactions that you signed elsewhere.
- QSC Mainnet contracts have **no external third-party audit yet**; published bytecode hashes come from internal automated verification.
