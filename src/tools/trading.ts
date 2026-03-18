import type { PolymarketClient } from '../client.js';
import type { SafetyManager } from '../safety.js';
import type { WalletSigner } from '../signer.js';
import type { PlaceOrderParams, ConfirmOrderParams, CancelOrderParams, PendingOrder } from '../types.js';

const PENDING_TTL_MS = 5 * 60 * 1000; // 5 minutes

export class TradingManager {
  private client: PolymarketClient;
  private safety: SafetyManager;
  private signer: WalletSigner;
  private pendingOrders = new Map<string, PendingOrder>();
  private ctfAllowanceApproved = false;

  constructor(client: PolymarketClient, safety: SafetyManager, signer: WalletSigner) {
    this.client = client;
    this.safety = safety;
    this.signer = signer;
  }

  setCtfAllowance(approved: boolean): void {
    this.ctfAllowanceApproved = approved;
  }

  async placeOrder(params: PlaceOrderParams): Promise<string> {
    // Check CTF allowance first
    if (!this.ctfAllowanceApproved) {
      return 'ORDER REJECTED: CTF Exchange allowance has not been approved. Please approve the CTF allowance before placing orders.';
    }

    // Validate via safety manager
    const validation = this.safety.validateOrder(params.size, params.price);
    if (!validation.valid) {
      return `ORDER REJECTED: ${validation.reason}`;
    }

    // Create pending order
    const pendingId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const cost = params.size * params.price;
    const payout = params.side === 'BUY' ? params.size : cost;

    const pending: PendingOrder = {
      pending_order_id: pendingId,
      token_id: params.token_id,
      side: params.side,
      price: params.price,
      size: params.size,
      market_question: '',
      outcome: '',
      cost_usdc: cost,
      potential_payout: payout,
      expires_at: Date.now() + PENDING_TTL_MS,
    };

    this.pendingOrders.set(pendingId, pending);

    this.safety.logTrade({
      timestamp: new Date().toISOString(),
      action: 'created',
      pending_order_id: pendingId,
      market: params.token_id,
      side: params.side,
      size: params.size,
      price: params.price,
      status: 'pending',
    });

    return [
      'PENDING ORDER CREATED',
      `pending_order_id: ${pendingId}`,
      `Token: ${params.token_id}`,
      `Side: ${params.side}`,
      `Price: ${params.price}`,
      `Size: ${params.size}`,
      `Cost: $${cost.toFixed(2)}`,
      `Expires: 5 minutes`,
      '',
      'Call confirmOrder with the pending_order_id to execute.',
    ].join('\n');
  }

  async confirmOrder(params: ConfirmOrderParams): Promise<string> {
    const pending = this.pendingOrders.get(params.pending_order_id);

    if (!pending) {
      return `ORDER ERROR: Pending order ${params.pending_order_id} not found or already processed.`;
    }

    // Check expiry
    if (Date.now() > pending.expires_at) {
      this.pendingOrders.delete(params.pending_order_id);
      this.safety.logTrade({
        timestamp: new Date().toISOString(),
        action: 'expired',
        pending_order_id: params.pending_order_id,
        market: pending.token_id,
        side: pending.side,
        size: pending.size,
        price: pending.price,
        status: 'expired',
      });
      return `ORDER EXPIRED: Pending order ${params.pending_order_id} has expired. Please create a new order.`;
    }

    // Sign and submit
    const orderPayload = {
      tokenId: pending.token_id,
      side: pending.side === 'BUY' ? 0 : 1,
      price: pending.price,
      size: pending.size,
      salt: Date.now(),
    };

    const signed = await this.signer.signOrder(orderPayload);
    const result = await this.client.postOrder(signed);

    this.pendingOrders.delete(params.pending_order_id);
    this.safety.recordSpend(pending.cost_usdc);
    this.safety.logTrade({
      timestamp: new Date().toISOString(),
      action: 'confirmed',
      pending_order_id: params.pending_order_id,
      market: pending.token_id,
      side: pending.side,
      size: pending.size,
      price: pending.price,
      status: result.status,
    });

    return [
      'ORDER CONFIRMED',
      `Order ID: ${result.id}`,
      `Status: ${result.status}`,
      `Token: ${pending.token_id}`,
      `Side: ${pending.side}`,
      `Price: ${pending.price}`,
      `Size: ${pending.size}`,
    ].join('\n');
  }

  async cancelOrder(params: CancelOrderParams): Promise<string> {
    await this.client.cancelOrder(params.order_id);
    return `ORDER CANCELLED: ${params.order_id}`;
  }
}
