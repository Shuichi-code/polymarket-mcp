import type { PolymarketClient } from '../client.js';
import type { DetectEdgesParams } from '../types.js';

export function registerAnalysisTools(client: PolymarketClient) {
  return {
    async detect_edges(params: DetectEdgesParams): Promise<string> {
      const market = await client.getMarket(params.market_id);
      const yesToken = market.tokens.find((t) => t.outcome === 'Yes');
      if (!yesToken) return 'Error: No Yes token found for this market.';
      const ob = await client.getOrderBook(yesToken.token_id);
      let marketPrice: number;
      let priceLabel: string;
      switch (params.compare_against) {
        case 'bid': marketPrice = ob.bids.length > 0 ? parseFloat(ob.bids[0].price) : 0; priceLabel = 'best bid'; break;
        case 'ask': marketPrice = ob.asks.length > 0 ? parseFloat(ob.asks[0].price) : 1; priceLabel = 'best ask'; break;
        default: marketPrice = ob.midpoint; priceLabel = 'midpoint';
      }
      const edge = params.estimated_probability - marketPrice;
      const absEdge = Math.abs(edge);
      const lines = [`**${market.question}**`, `Your estimate: ${(params.estimated_probability * 100).toFixed(1)}%`, `Market ${priceLabel}: ${(marketPrice * 100).toFixed(1)}%`, `Edge: ${edge > 0 ? '+' : ''}${(edge * 100).toFixed(1)}%`, `Spread: ${(ob.spread * 100).toFixed(1)}%`];
      if (absEdge >= params.threshold) {
        lines.unshift(`EDGE DETECTED (${(absEdge * 100).toFixed(1)}% vs ${(params.threshold * 100).toFixed(0)}% threshold)`);
        lines.push(`\nSuggested action: **${edge > 0 ? 'BUY YES' : 'BUY NO'}** at ${priceLabel}`);
        lines.push(`Yes token: ${yesToken.token_id}`);
      } else {
        lines.push(`\nNo significant edge detected (${(absEdge * 100).toFixed(1)}% < ${(params.threshold * 100).toFixed(0)}% threshold).`);
      }
      return lines.join('\n');
    },
  };
}
