import type { TokenUsage } from "../shared/types.js";

/** Model pricing per million tokens (USD) */
const MODEL_PRICING: Record<
  string,
  { input: number; output: number; cacheRead: number; cacheWrite: number }
> = {
  "claude-opus-4-6": {
    input: 15,
    output: 75,
    cacheRead: 1.5,
    cacheWrite: 3.75,
  },
  "claude-sonnet-4-6": {
    input: 3,
    output: 15,
    cacheRead: 0.3,
    cacheWrite: 0.75,
  },
  "claude-haiku-4-5-20251001": {
    input: 0.8,
    output: 4,
    cacheRead: 0.08,
    cacheWrite: 0.2,
  },
};

/** Fallback pricing if model not recognized */
const DEFAULT_PRICING = MODEL_PRICING["claude-sonnet-4-6"];

export function getModelPricing(model?: string) {
  if (!model) return DEFAULT_PRICING;
  // Try exact match, then prefix match
  if (MODEL_PRICING[model]) return MODEL_PRICING[model];
  for (const [key, val] of Object.entries(MODEL_PRICING)) {
    if (model.startsWith(key.split("-").slice(0, -1).join("-"))) return val;
  }
  return DEFAULT_PRICING;
}

/** Calculate cost in USD from token usage and model */
export function calculateCost(
  usage: TokenUsage | undefined,
  model?: string
): number {
  if (!usage) return 0;
  const p = getModelPricing(model);
  return (
    (usage.inputTokens * p.input +
      usage.outputTokens * p.output +
      usage.cacheReadTokens * p.cacheRead +
      usage.cacheWriteTokens * p.cacheWrite) /
    1_000_000
  );
}

export function formatCost(usd: number): string {
  if (usd < 0.01) return "<$0.01";
  if (usd < 1) return `$${usd.toFixed(2)}`;
  return `$${usd.toFixed(2)}`;
}
