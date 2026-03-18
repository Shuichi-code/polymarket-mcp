import fs from 'node:fs';
import path from 'node:path';
import type { TradeLogEntry } from './types.js';

interface SafetyConfig {
  maxBetSize: number;
  maxDailyExposure: number;
  dataDir: string;
}

interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export class SafetyManager {
  private config: SafetyConfig;
  private spendFilePath: string;
  private tradeLogPath: string;

  constructor(config: SafetyConfig) {
    this.config = config;
    this.spendFilePath = path.join(config.dataDir, '.daily-spend.json');
    this.tradeLogPath = path.join(config.dataDir, 'trades.jsonl');
  }

  validateOrder(size: number, _price: number): ValidationResult {
    if (size > this.config.maxBetSize) {
      return { valid: false, reason: `Order size ${size} exceeds max bet size of ${this.config.maxBetSize}` };
    }
    const dailySpend = this.getDailySpend();
    if (dailySpend + size > this.config.maxDailyExposure) {
      return { valid: false, reason: `Order size ${size} would push daily exposure to ${dailySpend + size}, exceeding limit of ${this.config.maxDailyExposure}` };
    }
    return { valid: true };
  }

  getDailySpend(): number {
    const today = new Date().toISOString().split('T')[0];
    try {
      const data = JSON.parse(fs.readFileSync(this.spendFilePath, 'utf8'));
      return data[today] || 0;
    } catch {
      return 0;
    }
  }

  recordSpend(amount: number): void {
    const today = new Date().toISOString().split('T')[0];
    let data: Record<string, number> = {};
    try {
      data = JSON.parse(fs.readFileSync(this.spendFilePath, 'utf8'));
    } catch { /* file doesn't exist */ }
    data = { [today]: (data[today] || 0) + amount };
    fs.writeFileSync(this.spendFilePath, JSON.stringify(data));
  }

  logTrade(entry: TradeLogEntry): void {
    const line = JSON.stringify(entry) + '\n';
    fs.appendFileSync(this.tradeLogPath, line);
  }
}
