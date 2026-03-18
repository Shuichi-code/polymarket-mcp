import { z } from 'zod';

// --- Polymarket API types ---

export interface Market {
  condition_id: string;
  question: string;
  description: string;
  market_slug: string;
  end_date_iso: string;
  tokens: Token[];
  active: boolean;
  closed: boolean;
  volume: string;
  liquidity: string;
  category: string;
}

export interface Token {
  token_id: string;
  outcome: string;
  price: number;
  winner: boolean;
}

export interface OrderBookEntry {
  price: string;
  size: string;
}

export interface OrderBook {
  bids: OrderBookEntry[];
  asks: OrderBookEntry[];
  midpoint: number;
  spread: number;
}

export interface Order {
  id: string;
  status: string;
  market: string;
  token_id: string;
  side: string;
  price: string;
  size: string;
  created_at: string;
}

export interface Position {
  market: string;
  token_id: string;
  outcome: string;
  size: string;
  avg_price: string;
  cur_price: number;
  pnl: number;
}

export interface PendingOrder {
  pending_order_id: string;
  token_id: string;
  side: 'BUY' | 'SELL';
  price: number;
  size: number;
  market_question: string;
  outcome: string;
  cost_usdc: number;
  potential_payout: number;
  expires_at: number;
}

export interface TradeLogEntry {
  timestamp: string;
  action: 'created' | 'confirmed' | 'expired' | 'cancelled' | 'filled' | 'rejected';
  pending_order_id: string;
  market: string;
  side: string;
  size: number;
  price: number;
  status: string;
  reason?: string;
}

// --- Zod schemas for MCP tool inputs ---

export const ListMarketsInput = z.object({
  query: z.string().optional().describe('Search query for market titles'),
  category: z.string().optional().describe('Filter by category'),
  limit: z.number().min(1).max(100).default(20).describe('Max results to return'),
});

export const GetMarketInput = z.object({
  market_id: z.string().describe('Polymarket condition_id'),
});

export const GetOrderBookInput = z.object({
  token_id: z.string().describe('Token ID for the outcome'),
  side: z.enum(['BUY', 'SELL']).optional().describe('Filter by side'),
});

export const DetectEdgesInput = z.object({
  market_id: z.string().describe('Polymarket condition_id'),
  estimated_probability: z.number().min(0).max(1).describe('Your probability estimate (0-1)'),
  threshold: z.number().min(0).max(1).default(0.10).describe('Edge threshold (default 10%)'),
  compare_against: z.enum(['midpoint', 'bid', 'ask']).default('midpoint').describe('Which price to compare against'),
});

export const PlaceOrderInput = z.object({
  token_id: z.string().describe('Token ID for the outcome'),
  side: z.enum(['BUY', 'SELL']).describe('Buy or sell'),
  price: z.number().min(0.01).max(0.99).describe('Limit price (0.01-0.99)'),
  size: z.number().min(0.01).describe('Order size in shares'),
});

export const ConfirmOrderInput = z.object({
  pending_order_id: z.string().describe('ID from polymarket_place_order'),
});

export const CancelOrderInput = z.object({
  order_id: z.string().describe('Live order ID to cancel'),
});

export const GetOrdersInput = z.object({
  status: z.enum(['open', 'filled', 'all']).default('open').describe('Filter by order status'),
  limit: z.number().min(1).max(100).default(20).describe('Max results'),
});

export type ListMarketsParams = z.infer<typeof ListMarketsInput>;
export type GetMarketParams = z.infer<typeof GetMarketInput>;
export type GetOrderBookParams = z.infer<typeof GetOrderBookInput>;
export type DetectEdgesParams = z.infer<typeof DetectEdgesInput>;
export type PlaceOrderParams = z.infer<typeof PlaceOrderInput>;
export type ConfirmOrderParams = z.infer<typeof ConfirmOrderInput>;
export type CancelOrderParams = z.infer<typeof CancelOrderInput>;
export type GetOrdersParams = z.infer<typeof GetOrdersInput>;
