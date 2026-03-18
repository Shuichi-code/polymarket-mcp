import type { PolymarketClient } from '../client.js';
import type { ListMarketsParams, GetMarketParams, GetOrderBookParams } from '../types.js';

export function registerMarketTools(client: PolymarketClient) {
  return {
    async list_markets(params: ListMarketsParams): Promise<string> {
      const markets = await client.getMarkets({ query: params.query, limit: params.limit, category: params.category });
      if (markets.length === 0) return 'No markets found matching your query.';
      return markets.map((m) =>
        `**${m.question}**\n  ID: ${m.condition_id}\n  Volume: $${m.volume}\n  Prices: ${m.tokens.map((t) => `${t.outcome}: ${(t.price * 100).toFixed(1)}%`).join(', ')}`
      ).join('\n\n');
    },
    async get_market(params: GetMarketParams): Promise<string> {
      const m = await client.getMarket(params.market_id);
      const tokenLines = m.tokens.map((t) => `  ${t.outcome}: ${(t.price * 100).toFixed(1)}% (token: ${t.token_id})`).join('\n');
      return [`**${m.question}**`, `ID: ${m.condition_id}`, `Category: ${m.category || 'N/A'}`, `Volume: $${m.volume}`, `Liquidity: $${m.liquidity}`, `Ends: ${m.end_date_iso}`, `Active: ${m.active}, Closed: ${m.closed}`, `\nOutcomes:`, tokenLines].join('\n');
    },
    async get_orderbook(params: GetOrderBookParams): Promise<string> {
      const ob = await client.getOrderBook(params.token_id);
      const bids = ob.bids.slice(0, 5).map((b) => `  ${b.price} × ${b.size}`).join('\n');
      const asks = ob.asks.slice(0, 5).map((a) => `  ${a.price} × ${a.size}`).join('\n');
      return [`**Order Book** (token: ${params.token_id})`, `Midpoint: ${ob.midpoint.toFixed(4)}`, `Spread: ${ob.spread.toFixed(4)}`, `\nBids (top 5):`, bids || '  (none)', `\nAsks (top 5):`, asks || '  (none)'].join('\n');
    },
  };
}
