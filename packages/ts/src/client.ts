import { toChecksumAddress } from "./address.js";

/** Public QSC Mainnet (chain ID 7217) JSON-RPC gateway. */
export const MAINNET_RPC_URL = "https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/rpc/mainnet";
/** Public validator status snapshot (JSON). */
export const VALIDATORS_STATUS_URL = "https://quantum-solution-coin-explorer.webmaster-bc8.workers.dev/data/validators-status.json";
export const MAINNET_CHAIN_ID = 7217;
/** 1 QSC = 10^18 of the smallest unit. */
export const QSC_DECIMALS = 18;
export const PLANCK_PER_QSC = 10n ** 18n;

export class RpcError extends Error {
  code: number;
  data?: unknown;
  constructor(code: number, message: string, data?: unknown) {
    super(`RPC error ${code}: ${message}`);
    this.name = "RpcError";
    this.code = code;
    this.data = data;
  }
}

export type BlockTag = "latest" | "earliest" | "pending" | "safe" | "finalized" | string;

export interface CallRequest {
  to: string;
  data: string;
  from?: string;
  value?: bigint | string;
}

export interface QscClientOptions {
  rpcUrl?: string;
  validatorsUrl?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export function hexToBigInt(hex: string | null | undefined): bigint {
  if (hex == null || hex === "0x" || hex === "") return 0n;
  return BigInt(hex);
}

export function toQuantity(n: bigint | number): string {
  const b = typeof n === "bigint" ? n : BigInt(n);
  if (b < 0n) throw new RangeError("quantity must be non-negative");
  return "0x" + b.toString(16);
}

/** Format a smallest-unit amount as a decimal QSC string. */
export function formatQsc(amount: bigint, decimals = QSC_DECIMALS): string {
  const neg = amount < 0n;
  const v = neg ? -amount : amount;
  const base = 10n ** BigInt(decimals);
  const whole = v / base;
  const frac = (v % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return (neg ? "-" : "") + whole.toString() + (frac ? "." + frac : "");
}

function blockParam(block: BlockTag | number | bigint): string {
  if (typeof block === "number" || typeof block === "bigint") return toQuantity(block);
  return block;
}

/** Minimal JSON-RPC client for the QSC Mainnet public gateway. */
export class QscClient {
  readonly rpcUrl: string;
  readonly validatorsUrl: string;
  readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private id = 0;

  constructor(opts: QscClientOptions = {}) {
    this.rpcUrl = opts.rpcUrl ?? MAINNET_RPC_URL;
    this.validatorsUrl = opts.validatorsUrl ?? VALIDATORS_STATUS_URL;
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    this.fetchImpl = opts.fetch ?? globalThis.fetch;
  }

  private async post(body: unknown): Promise<any> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(this.rpcUrl, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${this.rpcUrl}`);
      return await res.json();
    } finally {
      clearTimeout(t);
    }
  }

  /** Send a raw JSON-RPC request and return `result`; throws RpcError on RPC errors. */
  async request<T = unknown>(method: string, params: unknown[] = []): Promise<T> {
    const msg = await this.post({ jsonrpc: "2.0", id: ++this.id, method, params });
    if (msg.error) throw new RpcError(msg.error.code ?? -1, msg.error.message ?? "unknown error", msg.error.data);
    return msg.result as T;
  }

  /** Send several JSON-RPC requests in one HTTP call (results returned in request order). */
  async batch(calls: { method: string; params?: unknown[] }[]): Promise<unknown[]> {
    const ids = calls.map(() => ++this.id);
    const msgs = await this.post(calls.map((c, i) => ({ jsonrpc: "2.0", id: ids[i], method: c.method, params: c.params ?? [] })));
    const arr: any[] = Array.isArray(msgs) ? msgs : [msgs];
    return ids.map((id) => {
      const m = arr.find((x) => x.id === id);
      if (!m) throw new Error(`missing batch response for id ${id}`);
      if (m.error) throw new RpcError(m.error.code ?? -1, m.error.message ?? "unknown error", m.error.data);
      return m.result;
    });
  }

  /** Normalise a QSC address to the "Q..." form required by the public RPC. */
  static normalizeAddress(address: string): string {
    return toChecksumAddress(address);
  }

  async chainId(): Promise<number> {
    return Number(hexToBigInt(await this.request<string>("eth_chainId")));
  }

  async blockNumber(): Promise<bigint> {
    return hexToBigInt(await this.request<string>("eth_blockNumber"));
  }

  async getBalance(address: string, block: BlockTag | number | bigint = "latest"): Promise<bigint> {
    return hexToBigInt(await this.request<string>("eth_getBalance", [toChecksumAddress(address), blockParam(block)]));
  }

  async getTransactionCount(address: string, block: BlockTag | number | bigint = "latest"): Promise<bigint> {
    return hexToBigInt(await this.request<string>("eth_getTransactionCount", [toChecksumAddress(address), blockParam(block)]));
  }

  async getCode(address: string, block: BlockTag | number | bigint = "latest"): Promise<string> {
    return await this.request<string>("eth_getCode", [toChecksumAddress(address), blockParam(block)]);
  }

  async getStorageAt(address: string, slot: string | bigint | number, block: BlockTag | number | bigint = "latest"): Promise<string> {
    const s = typeof slot === "string" ? slot : toQuantity(slot);
    return await this.request<string>("eth_getStorageAt", [toChecksumAddress(address), s, blockParam(block)]);
  }

  async getBlockByNumber(block: BlockTag | number | bigint = "latest", fullTransactions = false): Promise<any> {
    return await this.request("eth_getBlockByNumber", [blockParam(block), fullTransactions]);
  }

  async getBlockByHash(hash: string, fullTransactions = false): Promise<any> {
    return await this.request("eth_getBlockByHash", [hash, fullTransactions]);
  }

  async getTransactionByHash(hash: string): Promise<any> {
    return await this.request("eth_getTransactionByHash", [hash]);
  }

  async getTransactionReceipt(hash: string): Promise<any> {
    return await this.request("eth_getTransactionReceipt", [hash]);
  }

  async gasPrice(): Promise<bigint> {
    return hexToBigInt(await this.request<string>("eth_gasPrice"));
  }

  private callObject(call: CallRequest): Record<string, string> {
    const o: Record<string, string> = { to: toChecksumAddress(call.to), data: call.data };
    if (call.from) o.from = toChecksumAddress(call.from);
    if (call.value !== undefined) o.value = typeof call.value === "bigint" ? toQuantity(call.value) : call.value;
    return o;
  }

  async call(call: CallRequest, block: BlockTag | number | bigint = "latest"): Promise<string> {
    return await this.request<string>("eth_call", [this.callObject(call), blockParam(block)]);
  }

  async estimateGas(call: CallRequest, block: BlockTag | number | bigint = "latest"): Promise<bigint> {
    return hexToBigInt(await this.request<string>("eth_estimateGas", [this.callObject(call), blockParam(block)]));
  }

  /**
   * Broadcast an already-signed raw transaction (0x-prefixed RLP). The public
   * Mainnet gateway requires `qrl_sendRawTransaction` for this (not eth_sendRawTransaction).
   * The SDK never signs; sign offline with a QSC wallet.
   */
  async sendRawTransaction(signedTx: string): Promise<string> {
    if (!/^0x[0-9a-fA-F]+$/.test(signedTx)) throw new TypeError("signedTx must be 0x-prefixed hex");
    return await this.request<string>("qrl_sendRawTransaction", [signedTx]);
  }

  /** Fetch the public validator status snapshot. */
  async getValidatorsStatus(): Promise<any> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(this.validatorsUrl, { headers: { accept: "application/json" }, signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${this.validatorsUrl}`);
      return await res.json();
    } finally {
      clearTimeout(t);
    }
  }
}
