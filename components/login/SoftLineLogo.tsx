interface SoftLineLogoProps {
  size?: number;
}

export function SoftLineLogo({ size = 40 }: SoftLineLogoProps) {
  return (
    <div className="flex items-center gap-3">
      <svg
        width={size}
        height={size}
        viewBox="0 0 44 44"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_0_14px_rgba(0,200,255,0.55)]"
      >
        <defs>
          <linearGradient id="slRibbonTop" x1="6" y1="6" x2="36" y2="24" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00C8FF" />
            <stop offset="100%" stopColor="#087BFF" />
          </linearGradient>
          <linearGradient id="slRibbonBot" x1="10" y1="20" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#087BFF" />
            <stop offset="100%" stopColor="#963BFF" />
          </linearGradient>
        </defs>
        <path
          d="M12 10.5C12 7.46 14.46 5 17.5 5H33L28 12H18C16.62 12 15.5 13.12 15.5 14.5C15.5 15.88 16.62 17 18 17H24.5C28.64 17 32 20.36 32 24.5H24.5C24.5 23.12 23.38 22 22 22H18C13.86 22 10.5 18.64 10.5 14.5V10.5H12Z"
          fill="url(#slRibbonTop)"
        />
        <path
          d="M32 33.5C32 36.54 29.54 39 26.5 39H11L16 32H26C27.38 32 28.5 30.88 28.5 29.5C28.5 28.12 27.38 27 26 27H19.5C15.36 27 12 23.64 12 19.5H19.5C19.5 20.88 20.62 22 22 22H26C30.14 22 33.5 25.36 33.5 29.5V33.5H32Z"
          fill="url(#slRibbonBot)"
        />
      </svg>
      <div className="leading-tight">
        <div className="text-[18px] font-bold tracking-[-0.02em] text-white">
          Soft Line Sistemas
        </div>
        <div className="text-[12px] font-medium tracking-[0.02em] text-[#B8C8E5]/85">
          Enterprise ERP
        </div>
      </div>
    </div>
  );
}
