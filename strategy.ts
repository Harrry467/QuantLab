import { z } from "zod";

export const StrategySchema = z.object({
  name: z.string().min(2).max(120),
  thesis: z.string().min(10).max(4000),
  instrument: z.string().max(40).default("GENERIC"),
  timeframe: z.enum(["1d", "4h", "1h"]).default("1d"),
  indicators: z.array(z.object({
    name: z.enum(["sma", "ema", "rsi", "momentum"]),
    period: z.number().int().min(2).max(300)
  })).max(12),
  entry: z.object({
    type: z.enum(["sma_cross", "rsi_below", "momentum_positive"]),
    fastPeriod: z.number().int().min(2).max(300).optional(),
    slowPeriod: z.number().int().min(3).max(500).optional(),
    threshold: z.number().min(0).max(100).optional()
  }),
  exit: z.object({
    type: z.enum(["sma_cross_down", "rsi_above", "fixed_holding_period"]),
    threshold: z.number().min(0).max(100).optional(),
    holdingBars: z.number().int().min(1).max(500).optional()
  }),
  risk: z.object({
    maxPositionPct: z.number().min(0.01).max(1),
    stopLossPct: z.number().min(0.001).max(0.5).optional()
  })
});

export type StrategySpec = z.infer<typeof StrategySchema>;
