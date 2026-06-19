export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#E10600" />
          <stop offset="100%" stopColor="#8B0000" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="10" fill="url(#lg)" />
      <path d="M14 32 L18 16 L36 16 L34 20 L21 20 L20 24 L31 24 L30 28 L19 28 L18 32 Z" fill="#fff" />
    </svg>
  );
}
