import type { StrategySpec } from "@/lib/strategy";

export type Candle = { time: string; open: number; high: number; low: number; close: number; volume?: number };
export type BacktestResult = {
  metrics: { totalReturnPct: number; annualizedReturnPct: number; maxDrawdownPct: number; sharpe: number; trades: number; winRatePct: number };
  equity: { time: string; value: number }[];
  trades: { entryTime: string; exitTime: string; entry: number; exit: number; returnPct: number }[];
};

function sma(values: number[], end: number, period: number) {
  if (end + 1 < period) return null;
  const slice = values.slice(end - period + 1, end + 1);
  return slice.reduce((a, b) => a + b, 0) / period;
}
function rsi(values: number[], end: number, period: number) {
  if (end < period) return null;
  let gains = 0, losses = 0;
  for (let i = end - period + 1; i <= end; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gains += d; else losses -= d;
  }
  if (losses === 0) return 100;
  return 100 - 100 / (1 + gains / losses);
}

// Long-only educational simulator. Uses next bar open for fills to reduce look-ahead bias.
// No live orders, leverage, shorting, or broker connectivity.
export function runBacktest(candles: Candle[], spec: StrategySpec, opts?: { feeBps?: number; slippageBps?: number; initialCapital?: number }): BacktestResult {
  if (candles.length < 40) throw new Error("At least 40 candles are required.");
  for (const c of candles) {
    if (![c.open, c.high, c.low, c.close].every(Number.isFinite) || c.close <= 0) throw new Error("Invalid OHLC data.");
  }
  const fee = (opts?.feeBps ?? 5) / 10000;
  const slip = (opts?.slippageBps ?? 5) / 10000;
  let cash = opts?.initialCapital ?? 10000, qty = 0, entryPrice = 0, entryTime = "", entryValue = 0, barsHeld = 0;
  const closes = candles.map(c => c.close), equity: BacktestResult["equity"] = [], trades: BacktestResult["trades"] = [];
  const dailyReturns: number[] = [];
  let previousEquity = cash;
  for (let i = 0; i < candles.length - 1; i++) {
    const c = candles[i], next = candles[i + 1];
    const fastP = spec.entry.fastPeriod ?? 10, slowP = spec.entry.slowPeriod ?? 30;
    const fastNow = sma(closes, i, fastP), slowNow = sma(closes, i, slowP);
    const fastPrev = sma(closes, i - 1, fastP), slowPrev = sma(closes, i - 1, slowP);
    const rsiNow = rsi(closes, i, 14);
    let enter = false, exit = false;
    if (spec.entry.type === "sma_cross") enter = fastPrev !== null && slowPrev !== null && fastNow !== null && slowNow !== null && fastPrev <= slowPrev && fastNow > slowNow;
    if (spec.entry.type === "rsi_below") enter = rsiNow !== null && rsiNow < (spec.entry.threshold ?? 30);
    if (spec.entry.type === "momentum_positive") enter = i > 10 && closes[i] > closes[i - 10];
    if (spec.exit.type === "sma_cross_down") exit = fastNow !== null && slowNow !== null && fastNow < slowNow;
    if (spec.exit.type === "rsi_above") exit = rsiNow !== null && rsiNow > (spec.exit.threshold ?? 70);
    if (spec.exit.type === "fixed_holding_period") exit = barsHeld >= (spec.exit.holdingBars ?? 10);
    if (qty === 0 && enter) {
      const fill = next.open * (1 + slip);
      const budget = cash * Math.min(spec.risk.maxPositionPct, 1);
      qty = (budget * (1 - fee)) / fill; cash -= budget; entryPrice = fill; entryTime = next.time; entryValue = budget; barsHeld = 0;
    } else if (qty > 0) {
      barsHeld++;
      if (exit || i === candles.length - 2) {
        const fill = next.open * (1 - slip), proceeds = qty * fill * (1 - fee);
        cash += proceeds;
        trades.push({ entryTime, exitTime: next.time, entry: entryPrice, exit: fill, returnPct: (fill / entryPrice - 1) * 100 - fee * 200 - slip * 200 });
        qty = 0; entryValue = 0; barsHeld = 0;
      }
    }
    const mark = cash + qty * c.close;
    equity.push({ time: c.time, value: mark });
    dailyReturns.push(previousEquity ? mark / previousEquity - 1 : 0);
    previousEquity = mark;
  }
  const finalValue = cash + qty * candles[candles.length - 1].close;
  equity.push({ time: candles[candles.length - 1].time, value: finalValue });
  const peakSeries: number[] = []; let peak = 0, maxDd = 0;
  for (const p of equity) { peak = Math.max(peak, p.value); peakSeries.push(peak); maxDd = Math.max(maxDd, (peak - p.value) / peak); }
  const totalReturn = finalValue / (opts?.initialCapital ?? 10000) - 1;
  const mean = dailyReturns.reduce((a,b)=>a+b,0) / Math.max(dailyReturns.length,1);
  const variance = dailyReturns.reduce((a,b)=>a+(b-mean)**2,0) / Math.max(dailyReturns.length-1,1);
  const wins = trades.filter(t => t.returnPct > 0).length;
  const years = candles.length / 252;
  return {
    metrics: {
      totalReturnPct: totalReturn * 100,
      annualizedReturnPct: (Math.pow(Math.max(finalValue / (opts?.initialCapital ?? 10000), 0.000001), 1 / Math.max(years, 0.01)) - 1) * 100,
      maxDrawdownPct: maxDd * 100,
      sharpe: variance > 0 ? mean / Math.sqrt(variance) * Math.sqrt(252) : 0,
      trades: trades.length, winRatePct: trades.length ? wins / trades.length * 100 : 0
    }, equity, trades
  };
}
