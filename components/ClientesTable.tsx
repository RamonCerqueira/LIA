"use client";

import { useMemo, useState } from "react";
import { Download, Search, ChevronLeft, ChevronRight, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import type { ClienteRelatorio } from "@/lib/clientes";

type Filtro = "todos" | "com" | "sem";
type SortKey = "codcli" | "cliente" | "endereco_entrega" | "ultima_compra" | "telefone";
type SortDir = "asc" | "desc";

function dateToNum(ddmmyyyy: string): number {
  const [dd, mm, yyyy] = ddmmyyyy.split("/");
  if (!yyyy || !mm || !dd) return 0;
  return Number(`${yyyy}${mm}${dd}`);
}

export function ClientesTable({
  rows,
  compact = false,
}: {
  rows: ClienteRelatorio[];
  compact?: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [sortKey, setSortKey] = useState<SortKey>("codcli");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [page, setPage] = useState(1);
  const pageSize = compact ? 15 : 50;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "ultima_compra" ? "desc" : "asc");
    }
    setPage(1);
  };

  const sorted = useMemo(() => {
    const q = busca.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (filtro === "com" && r.sem_compra) return false;
      if (filtro === "sem" && !r.sem_compra) return false;
      if (!q) return true;
      return (
        String(r.codcli).includes(q) ||
        r.cliente.toLowerCase().includes(q) ||
        r.endereco_entrega.toLowerCase().includes(q) ||
        r.telefone.toLowerCase().includes(q)
      );
    });

    const mult = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === "codcli") return (a.codcli - b.codcli) * mult;
      if (sortKey === "ultima_compra") return (dateToNum(a.ultima_compra) - dateToNum(b.ultima_compra)) * mult;
      return a[sortKey].localeCompare(b[sortKey], "pt-BR", { sensitivity: "base" }) * mult;
    });
  }, [rows, busca, filtro, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const slice = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const header = ["codcli", "cliente", "endereco_entrega", "ultima_compra", "telefone"].join(";");
    const lines = sorted.map((r) =>
      [r.codcli, r.cliente, r.endereco_entrega, r.ultima_compra, r.telefone].map(esc).join(";")
    );
    const blob = new Blob(["\uFEFF" + [header, ...lines].join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-clientes-${sorted.length}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabCls = (f: Filtro) =>
    `rounded-lg px-2.5 py-1 text-xs font-medium transition ${
      filtro === f
        ? "bg-[#2151a1] text-white"
        : "text-[#8fa2be] hover:bg-[#1a2944] hover:text-white"
    }`;

  const renderTh = (key: SortKey, label: string) => {
    const active = sortKey === key;
    const Icon = !active ? ArrowUpDown : sortDir === "asc" ? ArrowUp : ArrowDown;
    return (
      <th className="sticky top-0 bg-[#0e1726] px-4 py-2.5 text-left">
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={`inline-flex items-center gap-1.5 uppercase tracking-wider transition ${
            active ? "text-white" : "text-[#8fa2be] hover:text-white"
          }`}
        >
          <span>{label}</span>
          <Icon size={12} className={active ? "text-[#60a5fa]" : "text-[#556987]"} />
        </button>
      </th>
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-[#1f2c44] bg-[#111a2b]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1f2c44] bg-[#0e1726] px-4 py-3">
        <div className="relative min-w-[210px] flex-1 max-w-sm">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#647896]" />
          <input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar código, cliente, endereço ou telefone…"
            className="w-full rounded-xl border border-[#24344f] bg-[#111a2b] py-1.5 pl-8 pr-3 text-[12.5px] text-[#e5edf8] outline-none transition placeholder:text-[#647896] focus:border-[#3080ff]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#24344f] bg-[#111a2b] p-0.5">
            <button
              type="button"
              onClick={() => {
                setFiltro("todos");
                setPage(1);
              }}
              className={tabCls("todos")}
            >
              Todos ({rows.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setFiltro("com");
                setPage(1);
              }}
              className={tabCls("com")}
            >
              Com compra
            </button>
            <button
              type="button"
              onClick={() => {
                setFiltro("sem");
                setPage(1);
              }}
              className={tabCls("sem")}
            >
              Sem compra
            </button>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2151a1] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#3080ff] active:scale-[0.99]"
          >
            <Download size={13} /> Exportar CSV
          </button>
        </div>
      </div>

      {/* Tabela */}
      <div className={`no-scrollbar overflow-x-auto ${compact ? "max-h-[380px] overflow-y-auto" : ""}`}>
        <table className="w-full border-collapse text-[12.5px] tabular-nums">
          <thead>
            <tr className="border-b border-[#1f2c44] bg-[#0e1726] text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">
              {renderTh("codcli", "CodCli")}
              {renderTh("cliente", "Cliente")}
              {renderTh("endereco_entrega", "Endereço de Entrega")}
              {renderTh("ultima_compra", "Última Compra")}
              {renderTh("telefone", "Telefone")}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#182338]">
            {slice.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[#647896]">
                  Nenhum cliente encontrado com esse filtro.
                </td>
              </tr>
            ) : (
              slice.map((r) => (
                <tr key={r.codcli} className="transition-colors hover:bg-[#162238]">
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs font-medium text-[#8fa2be]">
                    #{r.codcli}
                  </td>
                  <td className="max-w-[240px] truncate px-4 py-2.5 font-medium text-[#e5edf8]" title={r.cliente}>
                    {r.cliente}
                  </td>
                  <td
                    className="max-w-[320px] truncate px-4 py-2.5 text-[#b9c7dc]"
                    title={r.endereco_entrega}
                  >
                    {r.endereco_entrega}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {r.sem_compra ? (
                      <span className="inline-flex items-center rounded-md border border-amber-500/30 bg-[#2e2410] px-2 py-0.5 text-[11.5px] font-medium text-amber-300">
                        {r.ultima_compra}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-[#0c2a24] px-2 py-0.5 text-[11.5px] font-medium text-emerald-300">
                        {r.ultima_compra}
                      </span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-[#b9c7dc]">{r.telefone}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Paginação */}
      <div className="flex items-center justify-between border-t border-[#1f2c44] bg-[#0e1726] px-4 py-2.5 text-xs text-[#8fa2be]">
        <span>
          Exibindo <b className="font-semibold text-[#e5edf8]">{slice.length}</b> de{" "}
          <b className="font-semibold text-[#e5edf8]">{sorted.length.toLocaleString("pt-BR")}</b> clientes
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="grid size-7 place-items-center rounded-lg border border-[#24344f] bg-[#111a2b] text-[#b9c7dc] transition hover:bg-[#1a2944] disabled:opacity-40"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-2 font-medium text-[#e5edf8]">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="grid size-7 place-items-center rounded-lg border border-[#24344f] bg-[#111a2b] text-[#b9c7dc] transition hover:bg-[#1a2944] disabled:opacity-40"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
