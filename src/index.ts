#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

import { PolymarketClient } from './client.js';
import { SafetyManager } from './safety.js';
import { WalletSigner } from './signer.js';
import { TradingManager } from './tools/trading.js';
import { registerMarketTools } from './tools/markets.js';
import { registerAnalysisTools } from './tools/analysis.js';
import { registerPortfolioTools } from './tools/portfolio.js';
import {
  ListMarketsInput,
  GetMarketInput,
  GetOrderBookInput,
  DetectEdgesInput,
  PlaceOrderInput,
  ConfirmOrderInput,
  CancelOrderInput,
  GetOrdersInput,
} from './types.js';

// --- Load config ---
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, '..', 'config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// --- Core instances ---
const client = new PolymarketClient();
const safety = new SafetyManager({
  maxBetSize: config.safety.max_bet_size,
  maxDailyExposure: config.safety.max_daily_exposure,
  dataDir,
});

// --- Optional wallet/trading ---
const privateKey = process.env.POLY_PRIVATE_KEY;
let signer: WalletSigner | null = null;
let trading: TradingManager | null = null;
let portfolioTools: ReturnType<typeof registerPortfolioTools> | null = null;

if (privateKey) {
  signer = new WalletSigner(privateKey, dataDir);
  trading = new TradingManager(client, safety, signer);

  // Derive API credentials and configure client
  signer.getOrDeriveCredentials().then((creds) => {
    client.setCredentials(creds);
  }).catch((err) => {
    console.error('Failed to derive API credentials:', err);
  });

  portfolioTools = registerPortfolioTools(client, safety, signer, config.safety.max_daily_exposure);
}

// --- Register read-only tools ---
const marketTools = registerMarketTools(client);
const analysisTools = registerAnalysisTools(client);

// --- MCP Server ---
const server = new Server(
  { name: 'polymarket', version: '0.1.0' },
  { capabilities: { tools: {} } },
);

const TOOL_UNAVAILABLE = 'Trading unavailable: POLY_PRIVATE_KEY not set.';

// --- Tool definitions ---
const toolDefs = [
  {
    name: 'polymarket_list_markets',
    description: 'Search and list prediction markets on Polymarket',
    inputSchema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Search query for market titles' },
        category: { type: 'string', description: 'Filter by category' },
        limit: { type: 'number', description: 'Max results to return (1-100, default 20)' },
      },
    },
  },
  {
    name: 'polymarket_get_market',
    description: 'Get detailed information about a specific Polymarket market',
    inputSchema: {
      type: 'object' as const,
      properties: {
        market_id: { type: 'string', description: 'Polymarket condition_id' },
      },
      required: ['market_id'],
    },
  },
  {
    name: 'polymarket_get_orderbook',
    description: 'Get the order book for a specific token outcome',
    inputSchema: {
      type: 'object' as const,
      properties: {
        token_id: { type: 'string', description: 'Token ID for the outcome' },
        side: { type: 'string', enum: ['BUY', 'SELL'], description: 'Filter by side' },
      },
      required: ['token_id'],
    },
  },
  {
    name: 'polymarket_detect_edges',
    description: 'Compare your probability estimate against market prices to find trading edges',
    inputSchema: {
      type: 'object' as const,
      properties: {
        market_id: { type: 'string', description: 'Polymarket condition_id' },
        estimated_probability: { type: 'number', description: 'Your probability estimate (0-1)' },
        threshold: { type: 'number', description: 'Edge threshold (default 10%)' },
        compare_against: { type: 'string', enum: ['midpoint', 'bid', 'ask'], description: 'Which price to compare against' },
      },
      required: ['market_id', 'estimated_probability'],
    },
  },
  {
    name: 'polymarket_place_order',
    description: 'Create a pending order (requires confirmation via confirm_order). Two-phase safety mechanism.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        token_id: { type: 'string', description: 'Token ID for the outcome' },
        side: { type: 'string', enum: ['BUY', 'SELL'], description: 'Buy or sell' },
        price: { type: 'number', description: 'Limit price (0.01-0.99)' },
        size: { type: 'number', description: 'Order size in shares' },
      },
      required: ['token_id', 'side', 'price', 'size'],
    },
  },
  {
    name: 'polymarket_confirm_order',
    description: 'Confirm and execute a pending order created by place_order',
    inputSchema: {
      type: 'object' as const,
      properties: {
        pending_order_id: { type: 'string', description: 'ID from polymarket_place_order' },
      },
      required: ['pending_order_id'],
    },
  },
  {
    name: 'polymarket_cancel_order',
    description: 'Cancel a live order on Polymarket',
    inputSchema: {
      type: 'object' as const,
      properties: {
        order_id: { type: 'string', description: 'Live order ID to cancel' },
      },
      required: ['order_id'],
    },
  },
  {
    name: 'polymarket_get_orders',
    description: 'List your orders on Polymarket',
    inputSchema: {
      type: 'object' as const,
      properties: {
        status: { type: 'string', enum: ['open', 'filled', 'all'], description: 'Filter by order status' },
        limit: { type: 'number', description: 'Max results (1-100, default 20)' },
      },
    },
  },
  {
    name: 'polymarket_positions',
    description: 'View your current positions on Polymarket',
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'polymarket_wallet_status',
    description: 'Check wallet address, CTF allowance, and daily spend status',
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: toolDefs,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: string;

    switch (name) {
      // --- Market tools (always available) ---
      case 'polymarket_list_markets': {
        const parsed = ListMarketsInput.parse(args);
        result = await marketTools.list_markets(parsed);
        break;
      }
      case 'polymarket_get_market': {
        const parsed = GetMarketInput.parse(args);
        result = await marketTools.get_market(parsed);
        break;
      }
      case 'polymarket_get_orderbook': {
        const parsed = GetOrderBookInput.parse(args);
        result = await marketTools.get_orderbook(parsed);
        break;
      }

      // --- Analysis tools (always available) ---
      case 'polymarket_detect_edges': {
        const parsed = DetectEdgesInput.parse(args);
        result = await analysisTools.detect_edges(parsed);
        break;
      }

      // --- Trading tools (require wallet) ---
      case 'polymarket_place_order': {
        if (!trading) { result = TOOL_UNAVAILABLE; break; }
        const parsed = PlaceOrderInput.parse(args);
        result = await trading.placeOrder(parsed);
        break;
      }
      case 'polymarket_confirm_order': {
        if (!trading) { result = TOOL_UNAVAILABLE; break; }
        const parsed = ConfirmOrderInput.parse(args);
        result = await trading.confirmOrder(parsed);
        break;
      }
      case 'polymarket_cancel_order': {
        if (!trading) { result = TOOL_UNAVAILABLE; break; }
        const parsed = CancelOrderInput.parse(args);
        result = await trading.cancelOrder(parsed);
        break;
      }

      // --- Portfolio tools (require wallet) ---
      case 'polymarket_get_orders': {
        if (!portfolioTools) { result = TOOL_UNAVAILABLE; break; }
        const parsed = GetOrdersInput.parse(args);
        result = await portfolioTools.get_orders(parsed);
        break;
      }
      case 'polymarket_positions': {
        if (!portfolioTools) { result = TOOL_UNAVAILABLE; break; }
        result = await portfolioTools.positions();
        break;
      }
      case 'polymarket_wallet_status': {
        if (!portfolioTools) { result = TOOL_UNAVAILABLE; break; }
        result = await portfolioTools.wallet_status();
        break;
      }

      default:
        return {
          content: [{ type: 'text', text: `Unknown tool: ${name}` }],
          isError: true,
        };
    }

    return { content: [{ type: 'text', text: result }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: 'text', text: `Error: ${message}` }],
      isError: true,
    };
  }
});

// --- Start ---
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Polymarket MCP server running on stdio');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
