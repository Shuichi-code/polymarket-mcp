import { describe, it, expect, vi, beforeEach } from 'vitest';
import { registerAnalysisTools } from '../../src/tools/analysis.js';
import type { PolymarketClient } from '../../src/client.js';

describe('Analysis Tools', () => {
  let client: PolymarketClient;
  let tools: ReturnType<typeof registerAnalysisTools>;

  const mockMarket = {
    condition_id: 'cond-1',
    question: 'Will it rain?',
    description: '',
    market_slug: 'rain',
    end_date_iso: '2026-04-01',
    tokens: [
      { token_id: 'yes-tok', outcome: 'Yes', price: 0.5, winner: false },
      { token_id: 'no-tok', outcome: 'No', price: 0.5, winner: false },
    ],
    active: true,
    closed: false,
    volume: '10000',
    liquidity: '5000',
    category: 'Weather',
  };

  beforeEach(() => {
    client = {
      getMarket: vi.fn(),
      getOrderBook: vi.fn(),
    } as unknown as PolymarketClient;
    tools = registerAnalysisTools(client);
  });

  it('detects edge at midpoint and suggests BUY YES', async () => {
    vi.mocked(client.getMarket).mockResolvedValueOnce(mockMarket);
    vi.mocked(client.getOrderBook).mockResolvedValueOnce({
      bids: [{ price: '0.45', size: '100' }],
      asks: [{ price: '0.55', size: '100' }],
      midpoint: 0.5,
      spread: 0.1,
    });
    const result = await tools.detect_edges({
      market_id: 'cond-1',
      estimated_probability: 0.65,
      threshold: 0.1,
      compare_against: 'midpoint',
    });
    expect(result).toContain('EDGE DETECTED');
    expect(result).toContain('15.0%');
    expect(result).toContain('BUY YES');
    expect(result).toContain('yes-tok');
  });

  it('reports no edge when below threshold', async () => {
    vi.mocked(client.getMarket).mockResolvedValueOnce(mockMarket);
    vi.mocked(client.getOrderBook).mockResolvedValueOnce({
      bids: [{ price: '0.45', size: '100' }],
      asks: [{ price: '0.55', size: '100' }],
      midpoint: 0.5,
      spread: 0.1,
    });
    const result = await tools.detect_edges({
      market_id: 'cond-1',
      estimated_probability: 0.54,
      threshold: 0.1,
      compare_against: 'midpoint',
    });
    expect(result).toContain('No significant edge');
    expect(result).not.toContain('EDGE DETECTED');
  });

  it('detects edge at bid price and suggests BUY NO', async () => {
    vi.mocked(client.getMarket).mockResolvedValueOnce(mockMarket);
    vi.mocked(client.getOrderBook).mockResolvedValueOnce({
      bids: [{ price: '0.60', size: '100' }],
      asks: [{ price: '0.65', size: '100' }],
      midpoint: 0.625,
      spread: 0.05,
    });
    const result = await tools.detect_edges({
      market_id: 'cond-1',
      estimated_probability: 0.40,
      threshold: 0.10,
      compare_against: 'bid',
    });
    expect(result).toContain('EDGE DETECTED');
    expect(result).toContain('BUY NO');
    expect(result).toContain('best bid');
  });
});
