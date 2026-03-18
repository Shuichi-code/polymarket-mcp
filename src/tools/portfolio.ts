import { ethers } from 'ethers';
import type { PolymarketClient } from '../client.js';
import type { SafetyManager } from '../safety.js';
import type { WalletSigner } from '../signer.js';
import type { GetOrdersParams } from '../types.js';

const CTF_EXCHANGE_ADDRESS = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';
const USDC_ADDRESS = '0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174';
const ERC20_ABI = ['function allowance(address owner, address spender) view returns (uint256)'];

export function registerPortfolioTools(
  client: PolymarketClient,
  safety: SafetyManager,
  signer: WalletSigner,
  maxDailyExposure: number,
) {
  return {
    async positions(): Promise<string> {
      const positions = await client.getPositions();
      if (positions.length === 0) return 'No open positions.';
      return positions.map((p) =>
        [
          `**${p.outcome}** (${p.token_id})`,
          `  Market: ${p.market}`,
          `  Size: ${p.size} @ avg ${p.avg_price}`,
          `  Current: ${p.cur_price.toFixed(4)}`,
          `  PnL: ${p.pnl >= 0 ? '+' : ''}$${p.pnl.toFixed(2)}`,
        ].join('\n')
      ).join('\n\n');
    },

    async get_orders(params: GetOrdersParams): Promise<string> {
      const orders = await client.getOrders({ status: params.status, limit: params.limit });
      if (orders.length === 0) return 'No orders found.';
      return orders.map((o) =>
        [
          `Order ${o.id} [${o.status}]`,
          `  ${o.side} ${o.size} @ ${o.price}`,
          `  Token: ${o.token_id}`,
          `  Created: ${o.created_at}`,
        ].join('\n')
      ).join('\n\n');
    },

    async wallet_status(): Promise<string> {
      const address = signer.getAddress();
      const dailySpend = safety.getDailySpend();

      let allowanceInfo: string;
      try {
        const provider = new ethers.JsonRpcProvider('https://polygon-rpc.com');
        const usdc = new ethers.Contract(USDC_ADDRESS, ERC20_ABI, provider);
        const allowance = await usdc.allowance(address, CTF_EXCHANGE_ADDRESS);
        const formatted = ethers.formatUnits(allowance, 6);
        allowanceInfo = `CTF Exchange allowance: ${formatted} USDC`;
      } catch {
        allowanceInfo = 'CTF Exchange allowance: unable to check (RPC error)';
      }

      return [
        '**Wallet Status**',
        `Address: ${address}`,
        allowanceInfo,
        `Daily spend: $${dailySpend} / $${maxDailyExposure}`,
      ].join('\n');
    },
  };
}
