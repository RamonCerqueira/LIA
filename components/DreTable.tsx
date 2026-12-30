import type { LinhaDRE } from "@/lib/dre";

const num = (n: number) =>
  n === 0 ? "–" : n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

const th = "sticky top-0 z-[2] whitespace-nowrap border-b border-[#1f2c44] bg-[#0e1726] px-3 py-[9px] text-right text-[11px] font-semibold uppercase tracking-wide text-[#8fa2be]";

export function DreTable({ dre }: { dre: LinhaDRE[] }) {
  return (
    <div className="overflow-auto">
      <table className="w-full border-separate border-spacing-0 text-[12.5px] tabular-nums">
        <thead>
          <tr>
            <th className={`${th} sticky left-0 z-[3] min-w-[290px] text-left`}>Conta</th>
            {meses.map((m) => <th key={m} className={th}>{m}</th>)}
            <th className={th}>Total</th>
          </tr>
        </thead>
        <tbody>
          {dre.map((l) => {
            const group = /^\(/.test(l.DRE);
            const final = /^\(=\)/.test(l.DRE) && /L[ÍI]QUIDO/i.test(l.DRE);
            const bg = final
              ? "bg-[#132544] text-[#93c5fd] font-semibold"
              : group
                ? "bg-[#141f33] text-[#e5edf8] font-semibold"
                : "bg-[#111a2b] text-[#d5e1f2]";
            const td = `whitespace-nowrap border-b border-[#182338] px-3 py-2 text-right ${bg} group-hover:bg-[#192842]`;
            const cell = (v: number, k: number, extra = "") => (
              <td key={k} className={`${td} ${v === 0 ? "text-[#4c607e]" : v < 0 && !final ? "text-red-400" : ""} ${extra}`}>{num(v)}</td>
            );
            return (
              <tr key={l.CodDRE} className="group">
                <td className={`${td} sticky left-0 z-[1] min-w-[290px] text-left ${group ? "" : "pl-[30px] text-[#b9c7dc]"}`}>{l.DRE}</td>
                {l.meses.map((v, i) => cell(v, i))}
                {cell(l.total, 99, "border-l border-l-[#1f2c44] font-semibold")}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
