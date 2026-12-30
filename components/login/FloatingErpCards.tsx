"use client";

import { motion } from "framer-motion";

interface FloatingErpCardsProps {
  offsetX: number;
  offsetY: number;
  reducedMotion?: boolean;
}

const cardBase =
  "pointer-events-none absolute rounded-2xl border border-[#5AA0FF]/35 bg-[#091532]/65 p-3 shadow-[0_0_28px_-8px_rgba(0,180,255,0.5)] backdrop-blur-md";

export function FloatingErpCards({ offsetX, offsetY, reducedMotion = false }: FloatingErpCardsProps) {
  const float = (yAmp: number, duration: number, delay = 0) =>
    reducedMotion
      ? {}
      : {
          animate: { y: [0, yAmp, 0] },
          transition: { duration, repeat: Infinity, ease: "easeInOut" as const, delay },
        };

  return (
    <>
      {/* Upper-left: Desempenho (bar-chart) */}
      <motion.div
        {...float(-10, 5.4, 0)}
        style={{
          transform: reducedMotion ? undefined : `translate3d(${offsetX * -14}px, ${offsetY * -10}px, 0)`,
        }}
        className={`${cardBase} left-[1%] top-[6%] w-[142px] xl:left-[3%] xl:w-[156px]`}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] font-semibold tracking-wide text-[#00C8FF]">Desempenho</span>
          <span className="size-1.5 rounded-full bg-[#00E5A0]" />
        </div>
        <div className="flex h-[52px] items-end gap-1.5">
          {[34, 54, 42, 72, 60, 94].map((h, i) => (
            <div
              key={i}
              className="flex-1 rounded-t-sm bg-gradient-to-t from-[#087BFF]/85 to-[#00C8FF]"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </motion.div>

      {/* Upper-right: Consultas inteligentes (chat) */}
      <motion.div
        {...float(9, 6.1, 0.4)}
        style={{
          transform: reducedMotion ? undefined : `translate3d(${offsetX * 16}px, ${offsetY * -12}px, 0)`,
        }}
        className={`${cardBase} right-[0%] top-[4%] w-[156px] border-[#963BFF]/35 shadow-[0_0_28px_-8px_rgba(150,59,255,0.5)] xl:right-[2%] xl:w-[170px]`}
      >
        <div className="mb-2 flex items-center gap-1.5">
          <span className="grid size-4 place-items-center rounded bg-[#963BFF]/40 text-[8px] font-bold text-white">
            IA
          </span>
          <span className="truncate text-[10px] font-semibold text-[#B8C8E5]">Consultas inteligentes</span>
        </div>
        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-[#00C8FF]/70 to-[#963BFF]/50" />
          <div className="h-1.5 w-4/5 rounded-full bg-white/25" />
          <div className="h-1.5 w-3/5 rounded-full bg-[#087BFF]/50" />
        </div>
      </motion.div>

      {/* Lower-left: Indicadores (dashboard grid) */}
      <motion.div
        {...float(8, 5.9, 0.8)}
        style={{
          transform: reducedMotion ? undefined : `translate3d(${offsetX * -12}px, ${offsetY * 12}px, 0)`,
        }}
        className={`${cardBase} bottom-[19%] left-[0%] w-[144px] xl:left-[2%] xl:w-[154px]`}
      >
        <div className="mb-2 text-[10px] font-semibold text-[#B8C8E5]">Indicadores</div>
        <div className="grid grid-cols-3 gap-1">
          {Array.from({ length: 9 }).map((_, i) => (
            <div
              key={i}
              className={`h-3 rounded-[3px] ${
                i < 3 ? "bg-[#00C8FF]/55" : i === 4 || i === 8 ? "bg-[#963BFF]/45" : "bg-white/15"
              }`}
            />
          ))}
        </div>
      </motion.div>

      {/* Lower-right: Resultados (analytics donut) */}
      <motion.div
        {...float(-9, 6.5, 1.1)}
        style={{
          transform: reducedMotion ? undefined : `translate3d(${offsetX * 14}px, ${offsetY * 10}px, 0)`,
        }}
        className={`${cardBase} bottom-[17%] right-[1%] flex w-[158px] items-center gap-2.5 xl:right-[3%] xl:w-[172px]`}
      >
        <div className="grid size-11 shrink-0 place-items-center rounded-full border-[4px] border-[#00C8FF] border-r-[#963BFF] border-t-[#087BFF]">
          <span className="text-[9px] font-bold text-white">DRE</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="truncate text-[10px] font-semibold text-[#B8C8E5]">Resultados</div>
          <div className="h-1.5 w-full rounded-full bg-[#00C8FF]/65" />
          <div className="h-1.5 w-3/4 rounded-full bg-[#963BFF]/65" />
          <div className="h-1.5 w-1/2 rounded-full bg-white/25" />
        </div>
      </motion.div>
    </>
  );
}
