"use client";

import { FileDown } from "lucide-react";

interface ExportPdfButtonProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  title?: string;
}

export function ExportPdfButton({ containerRef, title = "Relatório Lia · Enterprise ERP" }: ExportPdfButtonProps) {
  const handleExport = () => {
    const el = containerRef.current;
    if (!el) return;

    const popup = window.open("", "_blank", "width=1024,height=768");
    if (!popup) {
      window.alert("Permita pop-ups no navegador para exportar o PDF.");
      return;
    }

    const now = new Date().toLocaleString("pt-BR");
    const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page { size: landscape; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: Inter, "Segoe UI", system-ui, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      font-size: 12px;
      line-height: 1.5;
    }
    .hdr {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #2151a1;
      padding-bottom: 10px;
      margin-bottom: 16px;
    }
    .hdr h1 { margin: 0; font-size: 18px; color: #002171; }
    .hdr .meta { font-size: 11px; color: #475569; text-align: right; }
    h3 { font-size: 14px; color: #002171; margin: 12px 0 6px; }
    p { margin: 0 0 8px; }
    code { background: #f1f5f9; padding: 1px 4px; border-radius: 3px; font-size: 11px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 14px;
      font-size: 10.5px;
      font-variant-numeric: tabular-nums;
    }
    th {
      background: #f1f5f9;
      color: #1e293b;
      font-weight: 600;
      text-align: left;
      padding: 6px 8px;
      border: 1px solid #cbd5e1;
      text-transform: uppercase;
      font-size: 9.5px;
    }
    td {
      padding: 5px 8px;
      border: 1px solid #e2e8f0;
      color: #0f172a;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    th[align="right"], td[align="right"] { text-align: right; }
    button, input, select { display: none !important; }
    .foot {
      margin-top: 18px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      font-size: 10px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>Soft Line Sistemas · Lia IA</h1>
      <div style="font-size:11px;color:#475569;">Enterprise ERP — Consulta somente leitura</div>
    </div>
    <div class="meta">Gerado em ${now}</div>
  </div>
  <div>${el.innerHTML}</div>
  <div class="foot">
    <span>Soft Line Sistemas • Inovação em cada detalhe</span>
    <span>Relatório gerado pela Lia</span>
  </div>
  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

    popup.document.open();
    popup.document.write(html);
    popup.document.close();
  };

  return (
    <button
      type="button"
      onClick={handleExport}
      title="Exportar consulta em PDF"
      className="mt-2 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-[#8fa2be] transition hover:bg-[#162238] hover:text-white"
    >
      <FileDown size={12} />
      Exportar PDF
    </button>
  );
}
