interface MieJumLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function MieJumLogo({ size = 'md', className = '' }: MieJumLogoProps) {
  const iconBox =
    size === 'lg'
      ? 'h-14 w-14 rounded-2xl'
      : size === 'sm'
      ? 'h-9 w-9 rounded-xl'
      : 'h-11 w-11 rounded-2xl';

  const innerRadius =
    size === 'lg'
      ? 'rounded-[15px]'
      : size === 'sm'
      ? 'rounded-[11px]'
      : 'rounded-[15px]';

  const svgSize =
    size === 'lg' ? 'h-8 w-8' : size === 'sm' ? 'h-5 w-5' : 'h-6 w-6';

  const textSize =
    size === 'lg'
      ? 'text-4xl sm:text-5xl'
      : size === 'sm'
      ? 'text-2xl'
      : 'text-3xl md:text-4xl';

  return (
    <div className={`inline-flex items-center gap-3.5 select-none ${className}`}>
      <div
        className={`${iconBox} bg-gradient-to-br from-amber-400 via-orange-500 to-red-600 p-[1.5px] shadow-lg shadow-amber-500/25 shrink-0`}
      >
        <div
          className={`h-full w-full ${innerRadius} bg-stone-950 flex items-center justify-center`}
        >
          <svg
            viewBox="0 0 32 32"
            className={`${svgSize} text-amber-400`}
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5 15h22c0 6.2-4.9 11-11 11S5 21.2 5 15Z"
              fill="currentColor"
              fillOpacity="0.22"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M11 26h10M10 11c0-2 2-2.5 2-4.5M16 11c0-2 2-2.5 2-4.5M22 11c0-2 2-2.5 2-4.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
      <span
        className={`${textSize} font-black tracking-tight text-white leading-none`}
      >
        MIE{' '}
        <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 bg-clip-text text-transparent">
          JUM
        </span>
      </span>
    </div>
  );
}
