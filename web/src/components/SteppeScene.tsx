const FLOCK = [
  // x, y, scale, facing (1 = right, -1 = left), dark wool
  [250, 742, 0.5, 1, false],
  [330, 756, 0.52, -1, false],
  [560, 738, 0.48, -1, true],
  [640, 760, 0.54, 1, false],
  [160, 822, 0.86, 1, false],
  [430, 812, 0.8, 1, false],
  [650, 846, 0.92, -1, false],
  [330, 918, 1.2, -1, true],
  [545, 938, 1.3, 1, false],
] as const

/** Steppe, yurt and flock. Decorative, so hidden from screen readers. */
export function SteppeScene({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 800 1000"
      preserveAspectRatio="xMidYMax slice"
      className={className}
    >
      <rect width="800" height="1000" fill="#cde3ea" />
      <circle cx="610" cy="560" r="46" fill="#fdf3d0" />
      <path d="M0 640Q120 560 250 616T520 588T800 624V1000H0z" fill="#a9c3b4" />
      <path d="M0 690Q180 632 380 676T800 652V1000H0z" fill="#93b07c" />
      <g transform="translate(96 622)">
        <path d="M0 34Q8 6 48 0Q88 6 96 34z" fill="#faf7ee" />
        <path d="M48 0Q88 6 96 34H58Q60 12 48 0z" fill="#ddd6c4" />
        <path d="M4 34H92V68H4z" fill="#f1ecdf" />
        <path d="M60 34H92V68H60z" fill="#d5cdb9" />
        <path d="M4 34H92V40H4z" fill="#a8432f" />
        <path d="M38 44H56V68H38z" fill="#8a3526" />
      </g>
      <path d="M0 734Q220 676 460 716T800 706V1000H0z" fill="#75984f" />
      <path d="M0 850Q260 790 520 842T800 836V1000H0z" fill="#648745" />
      {FLOCK.map(([x, y, scale, facing, dark]) => (
        <Sheep key={`${x}-${y}`} x={x} y={y} scale={scale} facing={facing} dark={dark} />
      ))}
    </svg>
  )
}

type SheepProps = { x: number; y: number; scale: number; facing: number; dark: boolean }

function Sheep({ x, y, scale, facing, dark }: SheepProps) {
  const [wool, shade, skin] = dark
    ? ['#7a5a44', '#5d4333', '#2b211b']
    : ['#f6f1e4', '#d9d0bb', '#3a322b']
  return (
    <g transform={`translate(${x} ${y}) scale(${scale * facing} ${scale})`}>
      <ellipse cx="4" cy="44" rx="58" ry="7" fill="#3f5c2b" opacity=".45" />
      <path
        d="M-28 18V43M-14 20V44M16 20V44M29 18V43"
        stroke={skin}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M-44 6C-54-6-44-22-32-20C-28-34-10-36-2-28C8-38 26-34 30-22C44-22 48-6 40 2C44 16 30 26 18 22C8 30-8 30-16 23C-30 28-44 20-44 6z"
        fill={wool}
      />
      <path
        d="M-44 6C-30 14 24 14 40 2C44 16 30 26 18 22C8 30-8 30-16 23C-30 28-44 20-44 6z"
        fill={shade}
      />
      <path d="M36-24C46-32 60-24 66-10C68-2 60 2 54-1C44-2 34-10 36-24z" fill={skin} />
      <path d="M38-20C32-22 28-16 29-11C35-11 40-14 38-20z" fill={skin} />
      <path d="M30-24C32-36 46-36 47-26C42-20 34-18 30-24z" fill={wool} />
    </g>
  )
}
