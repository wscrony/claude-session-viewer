export function BranchTag({ branch }: { branch?: string }) {
  if (!branch) return null;

  return (
    <span className="tag bg-accent-indigo-dim text-accent-indigo border border-accent-indigo/20">
      <svg
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        className="opacity-80"
      >
        <circle cx="5" cy="4" r="2" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="11" cy="12" r="2" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M5 6v2c0 2.2 1.8 4 4 4h2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      {branch}
    </span>
  );
}
