import type { Market, OrderBook, Order, Position } from './types.js';

const BASE_URL = 'https://clob.polymarket.com';

interface ApiCreds {
  apiKey: string;
  secret: string;
  passphrase: string;
}

export class PolymarketClient {
  private creds: ApiCreds | null = null;

  setCredentials(creds: ApiCreds): void {
    this.creds = creds;
  }

  private async request<T>(path: string, options: RequestInit = {}, retries = 3): Promise<T> {
    const url = `${BASE_URL}${path}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...this.authHeaders(),
        ...(options.headers as Record<string, string> || {}),
      },
    });

    // Retry on rate limit (429) with exponential backoff — read-only requests only
    if (res.status === 429 && retries > 0 && options.method !== 'POST' && options.method !== 'DELETE') {
      const delay = (4 - retries) * 1000;
      await new Promise((r) => setTimeout(r, delay));
      return this.request<T>(path, options, retries - 1);
    }

    if (!res.ok) {
      throw new Error(`Polymarket API error: ${res.status} ${res.statusText}`);
    }

    return res.json() as Promise<T>;
  }

  private authHeaders(): Record<string, string> {
    if (!this.creds) return {};
    return {
      'POLY-API-KEY': this.creds.apiKey,
      'POLY-SECRET': this.creds.secret,
      'POLY-PASSPHRASE': this.creds.passphrase,
    };
  }

  async getMarkets(params: { query?: string; limit?: number; category?: string }): Promise<Market[]> {
    const searchParams = new URLSearchParams();
    if (params.query) searchParams.set('tag', params.query);
    if (params.limit) searchParams.set('limit', String(params.limit));
    if (params.category) searchParams.set('category', params.category);
    const qs = searchParams.toString();
    return this.request<Market[]>(`/markets${qs ? `?${qs}` : ''}`);
  }

  async getMarket(conditionId: string): Promise<Market> {
    return this.request<Market>(`/markets/${conditionId}`);
  }

  async getOrderBook(tokenId: string): Promise<OrderBook> {
    const raw = await this.request<{ bids: Array<{ price: string; size: string }>; asks: Array<{ price: string; size: string }> }>(
      `/order-books/${tokenId}`,
    );
    const bestBid = raw.bids.length > 0 ? parseFloat(raw.bids[0].price) : 0;
    const bestAsk = raw.asks.length > 0 ? parseFloat(raw.asks[0].price) : 1;
    return { bids: raw.bids, asks: raw.asks, midpoint: (bestBid + bestAsk) / 2, spread: bestAsk - bestBid };
  }

  async getMidpoint(tokenId: string): Promise<number> {
    const data = await this.request<{ mid: number }>(`/midpoint/${tokenId}`);
    return data.mid;
  }

  async getPrice(tokenId: string, side: 'BUY' | 'SELL'): Promise<number> {
    const data = await this.request<{ price: number }>(`/price/${tokenId}?side=${side}`);
    return data.price;
  }

  async postOrder(signedOrder: unknown): Promise<Order> {
    return this.request<Order>('/orders', { method: 'POST', body: JSON.stringify(signedOrder) });
  }

  async cancelOrder(orderId: string): Promise<void> {
    await this.request<void>(`/orders/${orderId}`, { method: 'DELETE' });
  }

  async getOrders(params: { status?: string; limit?: number }): Promise<Order[]> {
    const searchParams = new URLSearchParams();
    if (params.status && params.status !== 'all') searchParams.set('status', params.status);
    if (params.limit) searchParams.set('limit', String(params.limit));
    const qs = searchParams.toString();
    return this.request<Order[]>(`/orders${qs ? `?${qs}` : ''}`);
  }

  async getPositions(): Promise<Position[]> {
    return this.request<Position[]>('/positions');
  }
}
