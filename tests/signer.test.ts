import { describe, it, expect, beforeEach } from 'vitest';
import { WalletSigner } from '../src/signer.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

describe('WalletSigner', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poly-signer-'));
  });

  describe('initialization', () => {
    it('creates wallet from private key', () => {
      const testKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const signer = new WalletSigner(testKey, tmpDir);
      expect(signer.getAddress()).toBeTruthy();
      expect(signer.getAddress()).toMatch(/^0x[0-9a-fA-F]{40}$/);
    });
  });

  describe('credential caching', () => {
    it('saves credentials to .credentials.json', () => {
      const testKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const signer = new WalletSigner(testKey, tmpDir);
      signer.cacheCredentials({ apiKey: 'test-key', secret: 'test-secret', passphrase: 'test-pass' });
      const credsFile = path.join(tmpDir, '.credentials.json');
      expect(fs.existsSync(credsFile)).toBe(true);
      const saved = JSON.parse(fs.readFileSync(credsFile, 'utf8'));
      expect(saved.apiKey).toBe('test-key');
    });

    it('loads cached credentials', () => {
      const testKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const signer = new WalletSigner(testKey, tmpDir);
      signer.cacheCredentials({ apiKey: 'test-key', secret: 'test-secret', passphrase: 'test-pass' });
      const signer2 = new WalletSigner(testKey, tmpDir);
      const creds = signer2.loadCachedCredentials();
      expect(creds).not.toBeNull();
      expect(creds!.apiKey).toBe('test-key');
    });

    it('returns null when no cached credentials', () => {
      const testKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const signer = new WalletSigner(testKey, tmpDir);
      expect(signer.loadCachedCredentials()).toBeNull();
    });
  });

  describe('order signing', () => {
    it('signs an order and returns it with signature', async () => {
      const testKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
      const signer = new WalletSigner(testKey, tmpDir);
      const order = {
        salt: '12345',
        maker: signer.getAddress(),
        signer: signer.getAddress(),
        taker: '0x0000000000000000000000000000000000000000',
        tokenId: '100',
        makerAmount: '1000000',
        takerAmount: '500000',
        expiration: '0',
        nonce: '0',
        feeRateBps: '0',
        side: 0,
        signatureType: 0,
      };
      const signed = await signer.signOrder(order);
      expect(signed).toHaveProperty('signature');
      expect(typeof signed.signature).toBe('string');
      expect((signed.signature as string).startsWith('0x')).toBe(true);
    });
  });
});
