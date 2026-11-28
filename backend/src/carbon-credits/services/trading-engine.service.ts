import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { CarbonCreditEntity, CreditStatus } from '../entities/carbon-credit.entity';
import { CarbonTransactionEntity, TransactionType, TransactionStatus, SettlementType } from '../entities/carbon-transaction.entity';
import { CarbonProjectEntity } from '../entities/carbon-project.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface Order {
  id: string;
  organizationId: string;
  type: 'bid' | 'ask';
  projectId?: string;
  vintage?: number;
  quantityTco2e: number;
  pricePerTonneUsd: number;
  status: 'open' | 'partial' | 'filled' | 'cancelled' | 'expired';
  filledQuantity: number;
  createdAt: Date;
  expiresAt?: Date;
  metadata?: Record<string, any>;
}

export interface Trade {
  id: string;
  bidOrderId: string;
  askOrderId: string;
  quantityTco2e: number;
  pricePerTonneUsd: number;
  timestamp: Date;
  buyerId: string;
  sellerId: string;
}

export interface MarketData {
  projectId?: string;
  vintage?: number;
  bids: Array<{ price: number; quantity: number; orders: number }>;
  asks: Array<{ price: number; quantity: number; orders: number }>;
  lastTradePrice?: number;
  lastTradeTime?: Date;
  volume24h: number;
  vwap24h: number;
  change24h: number;
  changePercent24h: number;
}

@Injectable()
export class TradingEngineService {
  private readonly logger = new Logger(TradingEngineService.name);
  private orderBook = new Map<string, { bids: Order[]; asks: Order[] }>(); // Key: "projectId:vintage" or "all"
  private trades: Trade[] = [];
  private orderCounter = 0;

  constructor(
    @InjectRepository(CarbonCreditEntity)
    private readonly creditRepo: Repository<CarbonCreditEntity>,
    @InjectRepository(CarbonTransactionEntity)
    private readonly transactionRepo: Repository<CarbonTransactionEntity>,
    @InjectRepository(CarbonProjectEntity)
    private readonly projectRepo: Repository<CarbonProjectEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async placeOrder(data: {
    organizationId: string;
    type: 'bid' | 'ask';
    projectId?: string;
    vintage?: number;
    quantityTco2e: number;
    pricePerTonneUsd: number;
    expiresAt?: Date;
    metadata?: Record<string, any>;
  }): Promise<Order> {
    const key = this.getOrderBookKey(data.projectId, data.vintage);

    if (!this.orderBook.has(key)) {
      this.orderBook.set(key, { bids: [], asks: [] });
    }

    const book = this.orderBook.get(key)!;

    const order: Order = {
      id: `ord_${Date.now()}_${++this.orderCounter}`,
      organizationId: data.organizationId,
      type: data.type,
      projectId: data.projectId,
      vintage: data.vintage,
      quantityTco2e: data.quantityTco2e,
      pricePerTonneUsd: data.pricePerTonneUsd,
      status: 'open',
      filledQuantity: 0,
      createdAt: new Date(),
      expiresAt: data.expiresAt,
      metadata: data.metadata,
    };

    if (data.type === 'bid') {
      // Insert bid in descending price order (highest first)
      const insertIndex = book.bids.findIndex(b => b.pricePerTonneUsd < order.pricePerTonneUsd);
      if (insertIndex === -1) {
        book.bids.push(order);
      } else {
        book.bids.splice(insertIndex, 0, order);
      }
    } else {
      // Insert ask in ascending price order (lowest first)
      const insertIndex = book.asks.findIndex(a => a.pricePerTonneUsd > order.pricePerTonneUsd);
      if (insertIndex === -1) {
        book.asks.push(order);
      } else {
        book.asks.splice(insertIndex, 0, order);
      }
    }

    // Try to match
    await this.matchOrders(key);

    this.eventEmitter.emit('carbon.trading.order_placed', {
      orderId: order.id,
      type: order.type,
      quantity: order.quantityTco2e,
      price: order.pricePerTonneUsd,
    });

    return order;
  }

  async cancelOrder(orderId: string): Promise<boolean> {
    for (const [key, book] of this.orderBook.entries()) {
      const bidIndex = book.bids.findIndex(o => o.id === orderId);
      if (bidIndex !== -1) {
        book.bids.splice(bidIndex, 1);
        this.eventEmitter.emit('carbon.trading.order_cancelled', { orderId });
        return true;
      }

      const askIndex = book.asks.findIndex(o => o.id === orderId);
      if (askIndex !== -1) {
        book.asks.splice(askIndex, 1);
        this.eventEmitter.emit('carbon.trading.order_cancelled', { orderId });
        return true;
      }
    }
    return false;
  }

  async getOrderBook(projectId?: string, vintage?: number): Promise<{
    bids: Array<{ price: number; quantity: number; orders: number }>;
    asks: Array<{ price: number; quantity: number; orders: number }>;
    spread: number;
    midPrice: number;
  }> {
    const key = this.getOrderBookKey(projectId, vintage);
    const book = this.orderBook.get(key) || { bids: [], asks: [] };

    // Aggregate by price level
    const aggregateOrders = (orders: Order[]) => {
      const levels = new Map<number, { quantity: number; count: number }>();
      for (const order of orders) {
        if (order.status !== 'open' && order.status !== 'partial') continue;
        const available = order.quantityTco2e - order.filledQuantity;
        const existing = levels.get(order.pricePerTonneUsd) || { quantity: 0, count: 0 };
        existing.quantity += available;
        existing.count += 1;
        levels.set(order.pricePerTonneUsd, existing);
      }
      return Array.from(levels.entries())
        .map(([price, data]) => ({ price, quantity: data.quantity, orders: data.count }))
        .sort((a, b) => b.price - a.price); // Bids descending
    };

    const bids = aggregateOrders(book.bids);
    const asks = aggregateOrders(book.asks).sort((a, b) => a.price - b.price); // Asks ascending

    const bestBid = bids[0]?.price || 0;
    const bestAsk = asks[0]?.price || 0;
    const spread = bestAsk - bestBid;
    const midPrice = bestBid && bestAsk ? (bestBid + bestAsk) / 2 : 0;

    return { bids, asks, spread, midPrice };
  }

  async getMarketData(projectId?: string, vintage?: number): Promise<MarketData> {
    const book = await this.getOrderBook(projectId, vintage);

    // Get recent trades
    const key = this.getOrderBookKey(projectId, vintage);
    const relevantTrades = this.trades.filter(t => {
      // In real implementation, filter by project/vintage
      return true;
    }).slice(-100);

    const lastTrade = relevantTrades[relevantTrades.length - 1];
    const trades24h = relevantTrades.filter(t => t.timestamp > new Date(Date.now() - 24 * 60 * 60 * 1000));

    const volume24h = trades24h.reduce((sum, t) => sum + t.quantityTco2e, 0);
    const vwap24h = trades24h.length > 0
      ? trades24h.reduce((sum, t) => sum + t.pricePerTonneUsd * t.quantityTco2e, 0) / volume24h
      : 0;

    const firstTrade24h = trades24h[0];
    const change24h = firstTrade24h && lastTrade
      ? lastTrade.pricePerTonneUsd - firstTrade24h.pricePerTonneUsd
      : 0;
    const changePercent24h = firstTrade24h && firstTrade24h.pricePerTonneUsd > 0
      ? (change24h / firstTrade24h.pricePerTonneUsd) * 100
      : 0;

    return {
      projectId,
      vintage,
      bids: book.bids,
      asks: book.asks,
      lastTradePrice: lastTrade?.pricePerTonneUsd,
      lastTradeTime: lastTrade?.timestamp,
      volume24h,
      vwap24h,
      change24h,
      changePercent24h,
    };
  }

  async getUserOrders(organizationId: string): Promise<Order[]> {
    const orders: Order[] = [];
    for (const book of this.orderBook.values()) {
      orders.push(
        ...book.bids.filter(o => o.organizationId === organizationId),
        ...book.asks.filter(o => o.organizationId === organizationId),
      );
    }
    return orders.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getRecentTrades(limit = 50): Promise<Trade[]> {
    return this.trades.slice(-limit).reverse();
  }

  private async matchOrders(key: string): Promise<void> {
    const book = this.orderBook.get(key);
    if (!book) return;

    let bidIndex = 0;
    let askIndex = 0;

    while (bidIndex < book.bids.length && askIndex < book.asks.length) {
      const bid = book.bids[bidIndex];
      const ask = book.asks[askIndex];

      // Skip non-active orders
      if (bid.status !== 'open' && bid.status !== 'partial') {
        bidIndex++;
        continue;
      }
      if (ask.status !== 'open' && ask.status !== 'partial') {
        askIndex++;
        continue;
      }

      // Check if expired
      if (bid.expiresAt && bid.expiresAt < new Date()) {
        bid.status = 'expired';
        bidIndex++;
        continue;
      }
      if (ask.expiresAt && ask.expiresAt < new Date()) {
        ask.status = 'expired';
        askIndex++;
        continue;
      }

      // Check price match
      if (bid.pricePerTonneUsd < ask.pricePerTonneUsd) {
        break; // No more matches possible
      }

      // Check if same organization (prevent self-trade)
      if (bid.organizationId === ask.organizationId) {
        askIndex++;
        continue;
      }

      // Execute trade
      const tradeQuantity = Math.min(
        bid.quantityTco2e - bid.filledQuantity,
        ask.quantityTco2e - ask.filledQuantity
      );

      const tradePrice = ask.pricePerTonneUsd; // Price at ask (market convention)

      const trade: Trade = {
        id: `trd_${Date.now()}_${this.trades.length}`,
        bidOrderId: bid.id,
        askOrderId: ask.id,
        quantityTco2e: tradeQuantity,
        pricePerTonneUsd: tradePrice,
        timestamp: new Date(),
        buyerId: bid.organizationId,
        sellerId: ask.organizationId,
      };

      this.trades.push(trade);

      // Update order fills
      bid.filledQuantity += tradeQuantity;
      ask.filledQuantity += tradeQuantity;

      if (bid.filledQuantity >= bid.quantityTco2e) {
        bid.status = 'filled';
        bidIndex++;
      } else {
        bid.status = 'partial';
      }

      if (ask.filledQuantity >= ask.quantityTco2e) {
        ask.status = 'filled';
        askIndex++;
      } else {
        ask.status = 'partial';
      }

      // Create transaction record
      await this.createTransactionRecord(trade, bid, ask);

      this.eventEmitter.emit('carbon.trading.trade_executed', {
        tradeId: trade.id,
        buyerId: trade.buyerId,
        sellerId: trade.sellerId,
        quantity: trade.quantityTco2e,
        price: trade.pricePerTonneUsd,
      });
    }

    // Clean up filled/expired orders
    book.bids = book.bids.filter(o => o.status === 'open' || o.status === 'partial');
    book.asks = book.asks.filter(o => o.status === 'open' || o.status === 'partial');
  }

  private async createTransactionRecord(trade: Trade, bid: Order, ask: Order): Promise<void> {
    const transaction = this.transactionRepo.create({
      organization_id: trade.buyerId,
      counterparty_id: trade.sellerId,
      type: TransactionType.TRADE,
      status: TransactionStatus.SETTLED,
      quantity_tco2e: trade.quantityTco2e,
      price_per_tonne_usd: trade.pricePerTonneUsd,
      total_value_usd: trade.quantityTco2e * trade.pricePerTonneUsd,
      settlement_type: SettlementType.IMMEDIATE,
      settled_at: trade.timestamp,
      payment_details: {
        method: 'platform_balance',
        reference: `trade_${trade.id}`,
        status: 'completed',
        fees_usd: 0,
      },
      fees: {
        platform_fee_usd: trade.quantityTco2e * trade.pricePerTonneUsd * 0.01, // 1% platform fee
        registry_fee_usd: 0,
        broker_fee_usd: 0,
        total_fees_usd: trade.quantityTco2e * trade.pricePerTonneUsd * 0.01,
      },
      metadata: {
        bidOrderId: trade.bidOrderId,
        askOrderId: trade.askOrderId,
        tradeId: trade.id,
      },
    });

    await this.transactionRepo.save(transaction);

    // Update credit ownership (simplified)
    // In reality, would match specific credits
  }

  private getOrderBookKey(projectId?: string, vintage?: number): string {
    if (projectId && vintage) return `${projectId}:${vintage}`;
    if (projectId) return `${projectId}:all`;
    return 'global';
  }

  async getTradingStats(organizationId: string): Promise<{
    totalTrades: number;
    totalVolumeTco2e: number;
    totalValueUsd: number;
    avgPricePerTonne: number;
    buyVolume: number;
    sellVolume: number;
    openOrders: number;
  }> {
    const trades = this.trades.filter(t => t.buyerId === organizationId || t.sellerId === organizationId);
    const orders = await this.getUserOrders(organizationId);

    const buyTrades = trades.filter(t => t.buyerId === organizationId);
    const sellTrades = trades.filter(t => t.sellerId === organizationId);

    const totalValue = trades.reduce((sum, t) => sum + t.quantityTco2e * t.pricePerTonneUsd, 0);
    const totalVolume = trades.reduce((sum, t) => sum + t.quantityTco2e, 0);

    return {
      totalTrades: trades.length,
      totalVolumeTco2e: totalVolume,
      totalValueUsd: totalValue,
      avgPricePerTonne: totalVolume > 0 ? totalValue / totalVolume : 0,
      buyVolume: buyTrades.reduce((sum, t) => sum + t.quantityTco2e, 0),
      sellVolume: sellTrades.reduce((sum, t) => sum + t.quantityTco2e, 0),
      openOrders: orders.filter(o => o.status === 'open' || o.status === 'partial').length,
    };
  }
}
