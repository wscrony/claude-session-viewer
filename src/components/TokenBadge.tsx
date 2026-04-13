import type { TokenUsage } from "@shared/types";

function formatTokens(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(n);
}

export function TokenBadge({ usage }: { usage?: TokenUsage }) {
  if (!usage) return null;

  const total = usage.inputTokens + usage.outputTokens;

  return (
    <span className="tag bg-surface-3 text-text-secondary">
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        className="opacity-60"
      >
        <path
          d="M2 4h12M2 8h8M2 12h10"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      {formatTokens(total)}
    </span>
  );
}
