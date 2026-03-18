import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SafetyManager } from '../src/safety.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

describe('SafetyManager', () => {
  let tmpDir: string;
  let safety: SafetyManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poly-test-'));
    safety = new SafetyManager({ maxBetSize: 10, maxDailyExposure: 50, dataDir: tmpDir });
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('validateOrder', () => {
    it('accepts order within limits', () => {
      const result = safety.validateOrder(5, 0.5);
      expect(result.valid).toBe(true);
    });

    it('rejects order exceeding max bet size', () => {
      const result = safety.validateOrder(15, 0.5);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('max bet size');
    });

    it('rejects order exceeding daily exposure', () => {
      safety.recordSpend(45);
      const result = safety.validateOrder(10, 0.5);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('daily exposure');
    });
  });

  describe('daily spend tracking', () => {
    it('persists spend across instances', () => {
      safety.recordSpend(20);
      const safety2 = new SafetyManager({ maxBetSize: 10, maxDailyExposure: 50, dataDir: tmpDir });
      expect(safety2.getDailySpend()).toBe(20);
    });

    it('resets on new UTC day', () => {
      safety.recordSpend(30);
      const spendFile = path.join(tmpDir, '.daily-spend.json');
      const data = JSON.parse(fs.readFileSync(spendFile, 'utf8'));
      const newData = { '2020-01-01': data[Object.keys(data)[0]] };
      fs.writeFileSync(spendFile, JSON.stringify(newData));
      const safety2 = new SafetyManager({ maxBetSize: 10, maxDailyExposure: 50, dataDir: tmpDir });
      expect(safety2.getDailySpend()).toBe(0);
    });
  });

  describe('audit log', () => {
    it('appends trade entries to trades.jsonl', () => {
      safety.logTrade({
        timestamp: new Date().toISOString(),
        action: 'created',
        pending_order_id: 'test-123',
        market: 'Test Market',
        side: 'BUY',
        size: 5,
        price: 0.5,
        status: 'pending',
      });
      const logFile = path.join(tmpDir, 'trades.jsonl');
      const lines = fs.readFileSync(logFile, 'utf8').trim().split('\n');
      expect(lines).toHaveLength(1);
      const entry = JSON.parse(lines[0]);
      expect(entry.action).toBe('created');
      expect(entry.pending_order_id).toBe('test-123');
    });
  });
});
