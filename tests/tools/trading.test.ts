import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TradingManager } from '../../src/tools/trading.js';
import type { PolymarketClient } from '../../src/client.js';
import type { SafetyManager } from '../../src/safety.js';
import type { WalletSigner } from '../../src/signer.js';

describe('TradingManager', () => {
  let client: PolymarketClient;
  let safety: SafetyManager;
  let signer: WalletSigner;
  let trading: TradingManager;

  beforeEach(() => {
    client = {
      getMarket: vi.fn().mockResolvedValue({
        condition_id: 'cond-1',
        question: 'Will it rain?',
        tokens: [
          { token_id: 'tok-yes', outcome: 'Yes', price: 0.5, winner: false },
          { token_id: 'tok-no', outcome: 'No', price: 0.5, winner: false },
        ],
        active: true,
        closed: false,
        volume: '10000',
        liquidity: '5000',
        category: 'Weather',
        description: '',
        market_slug: 'rain',
        end_date_iso: '2026-04-01',
      }),
      postOrder: vi.fn().mockResolvedValue({ id: 'order-123', status: 'open' }),
      cancelOrder: vi.fn().mockResolvedValue(undefined),
    } as unknown as PolymarketClient;

    safety = {
      validateOrder: vi.fn().mockReturnValue({ valid: true }),
      recordSpend: vi.fn(),
      logTrade: vi.fn(),
    } as unknown as SafetyManager;

    signer = {
      signOrder: vi.fn().mockResolvedValue({ signed: true }),
    } as unknown as WalletSigner;

    trading = new TradingManager(client, safety, signer);
    trading.setCtfAllowance(true);
  });

  describe('placeOrder', () => {
    it('creates a pending order and returns confirmation message', async () => {
      const result = await trading.placeOrder({
        token_id: 'tok-yes',
        side: 'BUY',
        price: 0.50,
        size: 10,
      });
      expect(result).toContain('PENDING ORDER CREATED');
      expect(result).toContain('tok-yes');
      expect(result).toContain('BUY');
      expect(result).toContain('pending_order_id');
      expect(safety.validateOrder).toHaveBeenCalledWith(10, 0.50);
    });

    it('rejects order when safety validation fails', async () => {
      vi.mocked(safety.validateOrder).mockReturnValueOnce({
        valid: false,
        reason: 'Exceeds max bet size',
      });
      const result = await trading.placeOrder({
        token_id: 'tok-yes',
        side: 'BUY',
        price: 0.50,
        size: 10,
      });
      expect(result).toContain('REJECTED');
      expect(result).toContain('Exceeds max bet size');
    });

    it('rejects order when CTF allowance not approved', async () => {
      trading.setCtfAllowance(false);
      const result = await trading.placeOrder({
        token_id: 'tok-yes',
        side: 'BUY',
        price: 0.50,
        size: 10,
      });
      expect(result).toContain('CTF Exchange allowance');
    });
  });

  describe('confirmOrder', () => {
    it('signs and submits a pending order', async () => {
      const placeResult = await trading.placeOrder({
        token_id: 'tok-yes',
        side: 'BUY',
        price: 0.50,
        size: 10,
      });
      // Extract pending_order_id from result
      const match = placeResult.match(/pending_order_id: (\S+)/);
      expect(match).toBeTruthy();
      const pendingId = match![1];

      const result = await trading.confirmOrder({ pending_order_id: pendingId });
      expect(result).toContain('ORDER CONFIRMED');
      expect(result).toContain('order-123');
      expect(signer.signOrder).toHaveBeenCalled();
      expect(client.postOrder).toHaveBeenCalled();
      expect(safety.recordSpend).toHaveBeenCalled();
    });

    it('rejects confirmation for expired/non-existent order', async () => {
      const result = await trading.confirmOrder({ pending_order_id: 'fake-id' });
      expect(result).toContain('not found');
    });
  });

  describe('cancelOrder', () => {
    it('cancels a live order', async () => {
      const result = await trading.cancelOrder({ order_id: 'order-456' });
      expect(result).toContain('CANCELLED');
      expect(result).toContain('order-456');
      expect(client.cancelOrder).toHaveBeenCalledWith('order-456');
    });
  });
});
