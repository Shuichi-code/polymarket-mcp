import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';

interface ApiCreds {
  apiKey: string;
  secret: string;
  passphrase: string;
}

const POLYGON_CHAIN_ID = 137;

export class WalletSigner {
  private wallet: ethers.Wallet;
  private dataDir: string;
  private credsPath: string;

  constructor(privateKey: string, dataDir: string) {
    this.wallet = new ethers.Wallet(privateKey);
    this.dataDir = dataDir;
    this.credsPath = path.join(dataDir, '.credentials.json');
  }

  getAddress(): string {
    return this.wallet.address;
  }

  cacheCredentials(creds: ApiCreds): void {
    fs.writeFileSync(this.credsPath, JSON.stringify(creds, null, 2));
  }

  loadCachedCredentials(): ApiCreds | null {
    try {
      const data = fs.readFileSync(this.credsPath, 'utf8');
      return JSON.parse(data) as ApiCreds;
    } catch {
      return null;
    }
  }

  async deriveApiCredentials(): Promise<ApiCreds> {
    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = 0;
    const domain = { name: 'ClobAuthDomain', version: '1', chainId: POLYGON_CHAIN_ID };
    const types = {
      ClobAuth: [
        { name: 'address', type: 'address' },
        { name: 'timestamp', type: 'string' },
        { name: 'nonce', type: 'uint256' },
        { name: 'message', type: 'string' },
      ],
    };
    const value = {
      address: this.wallet.address,
      timestamp: String(timestamp),
      nonce,
      message: 'This message attests that I control the given wallet',
    };
    const signature = await this.wallet.signTypedData(domain, types, value);
    const res = await fetch('https://clob.polymarket.com/auth/derive-api-key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: this.wallet.address, signature, timestamp, nonce }),
    });
    if (!res.ok) throw new Error(`Failed to derive API key: ${res.status} ${res.statusText}`);
    const data = (await res.json()) as ApiCreds;
    this.cacheCredentials(data);
    return data;
  }

  async getOrDeriveCredentials(): Promise<ApiCreds> {
    const cached = this.loadCachedCredentials();
    if (cached) return cached;
    return this.deriveApiCredentials();
  }

  async signOrder(order: Record<string, unknown>): Promise<Record<string, unknown>> {
    const domain = { name: 'ClobExchange', version: '1', chainId: POLYGON_CHAIN_ID };
    const types = {
      Order: [
        { name: 'salt', type: 'uint256' },
        { name: 'maker', type: 'address' },
        { name: 'signer', type: 'address' },
        { name: 'taker', type: 'address' },
        { name: 'tokenId', type: 'uint256' },
        { name: 'makerAmount', type: 'uint256' },
        { name: 'takerAmount', type: 'uint256' },
        { name: 'expiration', type: 'uint256' },
        { name: 'nonce', type: 'uint256' },
        { name: 'feeRateBps', type: 'uint256' },
        { name: 'side', type: 'uint8' },
        { name: 'signatureType', type: 'uint8' },
      ],
    };
    const signature = await this.wallet.signTypedData(domain, types, order);
    return { ...order, signature };
  }
}
