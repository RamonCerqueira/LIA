"use client";

import type { RefObject } from "react";
import { FileSpreadsheet } from "lucide-react";
import * as XLSX from "xlsx";

interface ExportExcelButtonProps {
  containerRef: RefObject<HTMLDivElement | null>;
}

function parseTable(table: HTMLTableElement): string[][] {
  const rows: string[][] = [];
  table.querySelectorAll("tr").forEach((tr) => {
    const cells: string[] = [];
    tr.querySelectorAll("th, td").forEach((cell) => {
      cells.push((cell.textContent ?? "").replace(/\s+/g, " ").trim());
    });
    if (cells.length > 0) rows.push(cells);
  });
  return rows;
}

export function ExportExcelButton({ containerRef }: ExportExcelButtonProps) {
  const handleExport = () => {
    const el = containerRef.current;
    if (!el) return;

    const wb = XLSX.utils.book_new();
    const tables = el.querySelectorAll("table");

    if (tables.length > 0) {
      tables.forEach((tbl, idx) => {
        const aoa = parseTable(tbl);
        if (aoa.length === 0) return;
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        const colWidths = aoa[0].map((_, ci) => ({
          wch: Math.min(48, Math.max(10, ...aoa.slice(0, 60).map((r) => (r[ci] ?? "").length + 2))),
        }));
        ws["!cols"] = colWidths;
        XLSX.utils.book_append_sheet(wb, ws, tables.length === 1 ? "Relatorio" : `Tabela ${idx + 1}`);
      });
    } else {
      const text = (el.innerText ?? "").trim();
      const lines = text.split("\n").map((l) => [l]);
      const ws = XLSX.utils.aoa_to_sheet(lines.length ? lines : [["Sem dados"]]);
      ws["!cols"] = [{ wch: 90 }];
      XLSX.utils.book_append_sheet(wb, ws, "Resposta");
    }

    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    XLSX.writeFile(wb, `relatorio-lia-${stamp}.xlsx`);
  };

  return (
    <button
      type="button"
      onClick={handleExport}
      title="Exportar esta consulta em Excel (.xlsx)"
      className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-medium text-[#8fa2be] transition hover:bg-[#162238] hover:text-white"
    >
      <FileSpreadsheet size={12.5} /> Excel
    </button>
  );
}
