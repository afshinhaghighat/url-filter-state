import type { Category } from './data';

const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function CategoryIcon({ category, size = 40 }: { category: Category; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" {...common}>
      {category === 'desk' && (
        <>
          <path d="M6 18h36" />
          <path d="M10 18v20M38 18v20" />
          <rect x="26" y="22" width="10" height="8" rx="1.5" />
          <path d="M16 12h10l-2 6h-6z" />
        </>
      )}
      {category === 'lamp' && (
        <>
          <path d="M17 8h14l5 13H12z" />
          <path d="M24 21v15" />
          <path d="M16 40h16" />
          <path d="M20 26c2 1.5 6 1.5 8 0" opacity=".5" />
        </>
      )}
      {category === 'chair' && (
        <>
          <path d="M15 8h18v16H15z" />
          <path d="M12 24h24v5H12z" />
          <path d="M14 29l-2 11M34 29l2 11M20 29v6M28 29v6" />
        </>
      )}
      {category === 'shelf' && (
        <>
          <rect x="9" y="6" width="30" height="36" rx="2" />
          <path d="M9 18h30M9 30h30" />
          <path d="M14 10v8M18 11v7M30 22v8M34 25l-3 5M14 34h6v4h-6z" />
        </>
      )}
    </svg>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--accent)" />
      <path d="M8 10h16M11 16h10M14 22h4" stroke="var(--on-accent)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function CopyIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" {...common} strokeWidth={2}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}
