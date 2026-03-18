import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerMarketTools } from '../../src/tools/markets.js';
import type { PolymarketClient } from '../../src/client.js';

describe('Market Tools', () => {
  let client: PolymarketClient;
  let tools: ReturnType<typeof registerMarketTools>;

  beforeEach(() => {
    client = {
      getMarkets: vi.fn(),
      getMarket: vi.fn(),
      getOrderBook: vi.fn(),
    } as unknown as PolymarketClient;
    tools = registerMarketTools(client);
  });

  describe('list_markets', () => {
    it('formats multiple markets with prices', async () => {
      vi.mocked(client.getMarkets).mockResolvedValueOnce([
        {
          condition_id: 'cond-1',
          question: 'Will it rain tomorrow?',
          description: '',
          market_slug: 'rain',
          end_date_iso: '2026-04-01',
          tokens: [
            { token_id: 't1', outcome: 'Yes', price: 0.65, winner: false },
            { token_id: 't2', outcome: 'No', price: 0.35, winner: false },
          ],
          active: true,
          closed: false,
          volume: '50000',
          liquidity: '10000',
          category: 'Weather',
        },
      ]);
      const result = await tools.list_markets({ limit: 20 });
      expect(result).toContain('Will it rain tomorrow?');
      expect(result).toContain('cond-1');
      expect(result).toContain('50000');
      expect(result).toContain('65.0%');
      expect(result).toContain('35.0%');
    });

    it('returns message when no markets found', async () => {
      vi.mocked(client.getMarkets).mockResolvedValueOnce([]);
      const result = await tools.list_markets({ limit: 20 });
      expect(result).toBe('No markets found matching your query.');
    });
  });

  describe('get_market', () => {
    it('formats detailed market info', async () => {
      vi.mocked(client.getMarket).mockResolvedValueOnce({
        condition_id: 'cond-2',
        question: 'Will BTC hit 100k?',
        description: 'Bitcoin price prediction',
        market_slug: 'btc-100k',
        end_date_iso: '2026-12-31',
        tokens: [
          { token_id: 'tok-yes', outcome: 'Yes', price: 0.42, winner: false },
          { token_id: 'tok-no', outcome: 'No', price: 0.58, winner: false },
        ],
        active: true,
        closed: false,
        volume: '1000000',
        liquidity: '250000',
        category: 'Crypto',
      });
      const result = await tools.get_market({ market_id: 'cond-2' });
      expect(result).toContain('Will BTC hit 100k?');
      expect(result).toContain('cond-2');
      expect(result).toContain('Crypto');
      expect(result).toContain('1000000');
      expect(result).toContain('250000');
      expect(result).toContain('42.0%');
      expect(result).toContain('tok-yes');
      expect(result).toContain('Active: true');
    });
  });

  describe('get_orderbook', () => {
    it('formats order book with bids and asks', async () => {
      vi.mocked(client.getOrderBook).mockResolvedValueOnce({
        bids: [
          { price: '0.45', size: '100' },
          { price: '0.44', size: '200' },
        ],
        asks: [
          { price: '0.47', size: '150' },
          { price: '0.48', size: '300' },
        ],
        midpoint: 0.46,
        spread: 0.02,
      });
      const result = await tools.get_orderbook({ token_id: 'tok-1' });
      expect(result).toContain('tok-1');
      expect(result).toContain('0.4600');
      expect(result).toContain('0.0200');
      expect(result).toContain('0.45');
      expect(result).toContain('0.47');
      expect(result).toContain('Bids');
      expect(result).toContain('Asks');
    });
  });
});
