import type { ReactNode } from "react";

export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`card-elevated ${className}`}>{children}</div>
);

export const CardHead = ({ title, hint, right }: { title: string; hint?: string; right?: ReactNode }) => (
  <div className="flex items-center justify-between border-b border-[#1f2c44] px-5 py-4">
    <div>
      <h3 className="m-0 text-[14px] font-semibold tracking-tight text-[#e5edf8]">{title}</h3>
      {hint && <p className="m-0 mt-0.5 text-xs text-[#647896]">{hint}</p>}
    </div>
    {right}
  </div>
);

export const PageHead = ({ title, sub, right }: { title: string; sub: string; right?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="m-0 text-[22px] font-semibold tracking-tight text-[#e5edf8]">{title}</h1>
      <p className="mt-1 text-[13.5px] text-[#8fa2be]">{sub}</p>
    </div>
    {right}
  </div>
);

export const Kpi = ({
  label,
  value,
  hint,
  tone,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "pos" | "neg";
  icon?: ReactNode;
}) => (
  <Card className="px-5 py-4 transition hover:border-[#2d4063]">
    <div className="flex items-center justify-between text-[12px] font-medium text-[#8fa2be]">
      <span>{label}</span>
      {icon && (
        <span className="grid size-8 place-items-center rounded-xl border border-[#24344f] bg-[#162238] text-[#93c5fd]">
          {icon}
        </span>
      )}
    </div>
    <div
      className={`mt-2.5 text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums ${
        tone === "pos" ? "text-emerald-400" : tone === "neg" ? "text-red-400" : "text-[#e5edf8]"
      }`}
    >
      {value}
    </div>
    <div className="mt-2 text-xs text-[#647896]">{hint}</div>
  </Card>
);
