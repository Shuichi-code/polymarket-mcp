import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PolymarketClient } from '../src/client.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

describe('PolymarketClient', () => {
  let client: PolymarketClient;

  beforeEach(() => {
    client = new PolymarketClient();
    mockFetch.mockReset();
    vi.useRealTimers();
  });

  describe('getMarkets', () => {
    it('fetches markets with query params', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => [{ condition_id: 'abc', question: 'Will X happen?' }],
      });
      const result = await client.getMarkets({ query: 'election', limit: 5 });
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/markets'),
        expect.objectContaining({}),
      );
      expect(result).toHaveLength(1);
      expect(result[0].condition_id).toBe('abc');
    });
  });

  describe('getMarket', () => {
    it('fetches a single market by ID', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ condition_id: 'abc', question: 'Test?' }),
      });
      const result = await client.getMarket('abc');
      expect(result.condition_id).toBe('abc');
    });
  });

  describe('getOrderBook', () => {
    it('fetches orderbook for a token', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          bids: [{ price: '0.55', size: '100' }],
          asks: [{ price: '0.57', size: '50' }],
        }),
      });
      const result = await client.getOrderBook('token123');
      expect(result.bids).toHaveLength(1);
      expect(result.asks).toHaveLength(1);
    });
  });

  describe('getMidpoint', () => {
    it('fetches midpoint price', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ mid: 0.56 }),
      });
      const result = await client.getMidpoint('token123');
      expect(result).toBe(0.56);
    });
  });

  describe('error handling', () => {
    it('throws on non-200 non-retryable response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false, status: 500, statusText: 'Internal Server Error',
      });
      await expect(client.getMarkets({})).rejects.toThrow('500');
    });

    it('retries on 429 for read-only requests', async () => {
      vi.useFakeTimers();
      mockFetch
        .mockResolvedValueOnce({ ok: false, status: 429, statusText: 'Too Many Requests' })
        .mockResolvedValueOnce({ ok: true, json: async () => [] });

      const promise = client.getMarkets({});
      await vi.advanceTimersByTimeAsync(1000);
      const result = await promise;

      expect(result).toEqual([]);
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('does NOT retry on 429 for POST (trade) requests', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false, status: 429, statusText: 'Too Many Requests',
      });
      await expect(client.postOrder({})).rejects.toThrow('429');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });
  });
});
