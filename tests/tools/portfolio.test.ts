import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerPortfolioTools } from '../../src/tools/portfolio.js';
import type { PolymarketClient } from '../../src/client.js';
import type { SafetyManager } from '../../src/safety.js';
import type { WalletSigner } from '../../src/signer.js';

describe('Portfolio Tools', () => {
  let client: PolymarketClient;
  let safety: SafetyManager;
  let signer: WalletSigner;
  let tools: ReturnType<typeof registerPortfolioTools>;

  beforeEach(() => {
    client = {
      getPositions: vi.fn().mockResolvedValue([
        {
          market: 'cond-1',
          token_id: 'tok-yes',
          outcome: 'Yes',
          size: '100',
          avg_price: '0.45',
          cur_price: 0.55,
          pnl: 10,
        },
      ]),
      getOrders: vi.fn().mockResolvedValue([
        {
          id: 'order-1',
          status: 'open',
          market: 'cond-1',
          token_id: 'tok-yes',
          side: 'BUY',
          price: '0.50',
          size: '50',
          created_at: '2026-03-18T12:00:00Z',
        },
      ]),
    } as unknown as PolymarketClient;

    safety = {
      getDailySpend: vi.fn().mockReturnValue(25),
    } as unknown as SafetyManager;

    signer = {
      getAddress: vi.fn().mockReturnValue('0xABCDEF1234567890'),
    } as unknown as WalletSigner;

    tools = registerPortfolioTools(client, safety, signer, 500);
  });

  describe('positions', () => {
    it('formats position data', async () => {
      const result = await tools.positions();
      expect(result).toContain('Yes');
      expect(result).toContain('tok-yes');
      expect(result).toContain('100');
      expect(result).toContain('0.45');
      expect(result).toContain('PnL');
    });
  });

  describe('get_orders', () => {
    it('formats open orders', async () => {
      const result = await tools.get_orders({ status: 'open', limit: 20 });
      expect(result).toContain('order-1');
      expect(result).toContain('BUY');
      expect(result).toContain('0.50');
      expect(client.getOrders).toHaveBeenCalledWith({ status: 'open', limit: 20 });
    });
  });

  describe('wallet_status', () => {
    it('shows address, allowance info, and daily spend', async () => {
      const result = await tools.wallet_status();
      expect(result).toContain('0xABCDEF1234567890');
      expect(result).toContain('CTF Exchange allowance');
      expect(result).toContain('25');
      expect(result).toContain('500');
    });
  });
});
