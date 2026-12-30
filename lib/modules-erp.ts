import { readOnlyQuery, type DbTarget } from "./db";

const fmtDate = (d: unknown) => {
  if (!d) return "–";
  const dt = d instanceof Date ? d : new Date(String(d));
  if (Number.isNaN(dt.getTime())) return "–";
  return `${String(dt.getUTCDate()).padStart(2, "0")}/${String(dt.getUTCMonth() + 1).padStart(2, "0")}/${dt.getUTCFullYear()}`;
};

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").trim();

// 1. Kardex real por produto (Compra1 entradas + Venda1 saídas)
export async function getKardexProduto(target: DbTarget, busca: string) {
  const raw = busca.trim();
  const numOnly = raw.match(/\b(\d{1,12})\b/)?.[1];
  const isCode = Boolean(numOnly) && /^(?:produto|cod(?:pro)?|c[óo]digo|n[º°o]?|#|\s)*\d+$/i.test(raw);
  const termo = isCode ? numOnly! : raw.replace(/^(?:o|a|do|da|de|produto|cod(?:pro)?|c[óo]digo)\s+/gi, "").trim();

  const prods = await readOnlyQuery<{
    CodPro: number;
    Produto: string;
    Estoque: number;
    Estoque1: number | null;
    EstMinimo: number | null;
    Reservado: number | null;
  }>(
    target,
    isCode
      ? `SELECT TOP 1 CodPro, Produto, ISNULL(Estoque, 0) AS Estoque, Estoque1, ISNULL(QTDMinimo, 0) AS EstMinimo, ISNULL(EstoqueReservado, 0) AS Reservado FROM Produto WHERE CodPro = @cod`
      : `SELECT TOP 1 CodPro, Produto, ISNULL(Estoque, 0) AS Estoque, Estoque1, ISNULL(QTDMinimo, 0) AS EstMinimo, ISNULL(EstoqueReservado, 0) AS Reservado FROM Produto WHERE Produto LIKE @b ORDER BY CodPro ASC`,
    isCode ? { cod: Number(termo) } : { b: `%${termo}%` }
  );
  if (!prods.length) return { produto: null, movimentos: [], totalEntradas: 0, totalSaidas: 0 };
  const p = prods[0];

  const [entradas, saidas] = await Promise.all([
    readOnlyQuery<{ Data: Date; Doc: string | number; Qtd: number; Valor: number }>(
      target,
      `SELECT TOP 30 c.Data AS Data, COALESCE(NULLIF(LTRIM(RTRIM(c.NF)), ''), CAST(c.Pedido AS varchar(20))) AS Doc,
              ISNULL(ci.Qtd, 0) AS Qtd, ISNULL(ci.Custo, 0) AS Valor
       FROM Compra1 ci
       JOIN Compra c ON c.Pedido = ci.Pedido
       WHERE ci.Codpro = @cod
       ORDER BY c.Data DESC, c.Pedido DESC`,
      { cod: p.CodPro }
    ).catch(() => []),
    readOnlyQuery<{ Data: Date; Doc: number; Qtd: number; Valor: number }>(
      target,
      `SELECT TOP 30 v.Data AS Data, v.Numero AS Doc, ISNULL(vi.Qtd, 0) AS Qtd, ISNULL(vi.Preco, 0) AS Valor
       FROM Venda1 vi
       JOIN Venda v ON v.Numero = vi.Numero
       WHERE vi.Codpro = @cod AND v.Status = 'VENDA'
       ORDER BY v.Data DESC, v.Numero DESC`,
      { cod: p.CodPro }
    ).catch(() => []),
  ]);

  const totalEntradas = entradas.reduce((s, e) => s + Number(e.Qtd), 0);
  const totalSaidas = saidas.reduce((s, sa) => s + Number(sa.Qtd), 0);

  const movimentos = [
    ...entradas.map((e) => ({
      dataRaw: new Date(e.Data).getTime(),
      data: fmtDate(e.Data),
      tipo: "ENTRADA (Compra)",
      doc: String(e.Doc),
      qtd: Number(e.Qtd),
      valor: Number(e.Valor),
    })),
    ...saidas.map((s) => ({
      dataRaw: new Date(s.Data).getTime(),
      data: fmtDate(s.Data),
      tipo: "SAÍDA (Venda)",
      doc: String(s.Doc),
      qtd: -Number(s.Qtd),
      valor: Number(s.Valor),
    })),
  ]
    .sort((a, b) => b.dataRaw - a.dataRaw)
    .slice(0, 50)
    .map(({ dataRaw: _, ...rest }) => rest);

  return {
    produto: {
      codpro: Number(p.CodPro),
      nome: clean(p.Produto),
      estoque: Number(p.Estoque),
      estoque_emp1: p.Estoque1 === null ? null : Number(p.Estoque1),
      reservado: Number(p.Reservado ?? 0),
      minimo: Number(p.EstMinimo ?? 0),
    },
    movimentos,
    totalEntradas,
    totalSaidas,
  };
}

export function formatKardexMarkdown(res: Awaited<ReturnType<typeof getKardexProduto>>): string {
  if (!res.produto) return "Produto não encontrado para gerar o Kardex.";
  const p = res.produto;
  const lines = [
    `### Kardex · **${p.nome}** (\`#${p.codpro}\`)`,
    `**Saldo atual (\`Produto.Estoque\`):** **${p.estoque.toLocaleString("pt-BR")}**${p.estoque_emp1 !== null ? ` · **Emp 1:** ${p.estoque_emp1.toLocaleString("pt-BR")}` : ""} · **Reservado:** ${p.reservado.toLocaleString("pt-BR")} · **Mínimo:** ${p.minimo.toLocaleString("pt-BR")}`,
    `**Resumo exibido:** +${res.totalEntradas.toLocaleString("pt-BR")} entradas (compras) · -${res.totalSaidas.toLocaleString("pt-BR")} saídas (vendas)`,
  ];
  if (!res.movimentos.length) {
    lines.push("", "_Nenhuma movimentação de compra/venda encontrada para esse produto._");
    return lines.join("\n");
  }
  lines.push(
    "",
    "| Data | Tipo | Doc/NF | Qtd | Valor Unit. |",
    "| --- | --- | --- | ---: | ---: |",
    ...res.movimentos.map((m) => `| ${m.data} | ${m.tipo} | ${m.doc} | ${m.qtd.toLocaleString("pt-BR")} | ${brl(m.valor)} |`)
  );
  return lines.join("\n");
}

// 2. Comissões (projeção executiva enxuta)
export async function getComissoesResumo(target: DbTarget, limite = 30) {
  const safeLimit = Math.min(limite, 100);
  const rows = await readOnlyQuery<{
    Lanc: number;
    Emissao: Date | null;
    Vencimento: Date | null;
    Indicador: string | null;
    Cliente: string | null;
    Referencia: string | null;
    Historico: string | null;
    Valor: number | null;
    Status: string | null;
  }>(
    target,
    `SELECT TOP (${safeLimit})
       cm.Lanc, cm.Emissao, cm.Vencimento,
       ISNULL(NULLIF(LTRIM(RTRIM(cm.Indicador)), ''), CASE WHEN ISNULL(cm.CodInd, 0) > 0 THEN CONCAT('Ind. #', cm.CodInd) ELSE '—' END) AS Indicador,
       ISNULL(NULLIF(LTRIM(RTRIM(c.Cliente)), ''), ISNULL(NULLIF(LTRIM(RTRIM(cm.Cliente)), ''), '—')) AS Cliente,
       ISNULL(NULLIF(LTRIM(RTRIM(cm.Referencia)), ''), '—') AS Referencia,
       ISNULL(NULLIF(LTRIM(RTRIM(cm.Historico)), ''), '—') AS Historico,
       ISNULL(cm.Valor, 0) AS Valor,
       ISNULL(NULLIF(LTRIM(RTRIM(CAST(cm.Status AS varchar(20)))), ''), '—') AS Status
     FROM Comissao cm
     LEFT JOIN CLIENTEs c ON c.CodCli = cm.CodCli
     ORDER BY cm.Lanc DESC`,
    {},
    safeLimit
  );
  return rows.map((r) => ({
    lanc: Number(r.Lanc),
    emissao: fmtDate(r.Emissao),
    vencimento: fmtDate(r.Vencimento),
    indicador: clean(r.Indicador),
    cliente: clean(r.Cliente).slice(0, 36),
    referencia: clean(r.Referencia),
    historico: clean(r.Historico).slice(0, 32),
    valor: Number(r.Valor ?? 0),
    status: clean(r.Status),
  }));
}

export function formatComissoesMarkdown(rows: Awaited<ReturnType<typeof getComissoesResumo>>): string {
  if (!rows.length) return "Nenhuma comissão encontrada.";
  const total = rows.reduce((s, r) => s + r.valor, 0);
  return [
    `### Comissões recentes (**${rows.length}** lançamento(s) · Total: **${brl(total)}**)`,
    "",
    "| Lanç | Emissão | Vencimento | Indicador | Cliente | Referência | Histórico | Valor | Status |",
    "| ---: | --- | --- | --- | --- | --- | --- | ---: | --- |",
    ...rows.map(
      (r) =>
        `| ${r.lanc} | ${r.emissao} | ${r.vencimento} | ${r.indicador} | ${r.cliente} | ${r.referencia} | ${r.historico} | ${brl(r.valor)} | ${r.status} |`
    ),
  ].join("\n");
}

// 3. Contratos (projeção executiva enxuta)
export async function getContratosResumo(target: DbTarget, limite = 30) {
  const safeLimit = Math.min(limite, 100);
  const rows = await readOnlyQuery<{
    Contrato: number;
    Data: Date | null;
    Hora: string | null;
    Cliente: string | null;
    TipoContrato: string | null;
    Mensal: string | null;
    Total: number | null;
    TotalLocado: number | null;
    CodEmp: number | null;
  }>(
    target,
    `SELECT TOP (${safeLimit})
       ct.Contrato, ct.Data, ISNULL(ct.Hora, '—') AS Hora,
       ISNULL(NULLIF(LTRIM(RTRIM(c.Cliente)), ''), 'Não informado') AS Cliente,
       ISNULL(NULLIF(LTRIM(RTRIM(ct.TipoContrato)), ''), 'CONTRATO') AS TipoContrato,
       ISNULL(NULLIF(LTRIM(RTRIM(ct.Mensal)), ''), '—') AS Mensal,
       ISNULL(ct.Total, 0) AS Total,
       ISNULL(ct.TotalLocado, 0) AS TotalLocado,
       ISNULL(ct.CodEmp, 1) AS CodEmp
     FROM Contrato ct
     LEFT JOIN CLIENTEs c ON c.CodCli = ct.CodCli
     ORDER BY ct.Contrato DESC`,
    {},
    safeLimit
  );
  return rows.map((r) => ({
    contrato: Number(r.Contrato),
    data: fmtDate(r.Data),
    hora: clean(r.Hora),
    cliente: clean(r.Cliente).slice(0, 40),
    tipo: clean(r.TipoContrato),
    mensal: clean(r.Mensal),
    total: Number(r.Total ?? 0),
    total_locado: Number(r.TotalLocado ?? 0),
    emp: Number(r.CodEmp ?? 1),
  }));
}

export function formatContratosMarkdown(rows: Awaited<ReturnType<typeof getContratosResumo>>): string {
  if (!rows.length) return "Nenhum contrato encontrado.";
  const total = rows.reduce((s, r) => s + r.total, 0);
  return [
    `### Contratos recentes (**${rows.length}** registro(s)${total > 0 ? ` · Total: **${brl(total)}**` : ""})`,
    "",
    "| Contrato | Data | Hora | Cliente | Tipo | Mensal | Total | Locado | Emp |",
    "| ---: | --- | --- | --- | --- | --- | ---: | ---: | ---: |",
    ...rows.map(
      (r) =>
        `| ${r.contrato} | ${r.data} | ${r.hora} | ${r.cliente} | ${r.tipo} | ${r.mensal} | ${brl(r.total)} | ${brl(r.total_locado)} | ${r.emp} |`
    ),
  ].join("\n");
}

// 4. Compras recentes (colunas reais: Compra.Pedido, NF, Codfor, Data, Status, Total)
export async function getComprasRecentes(target: DbTarget, limite = 30) {
  const safeLimit = Math.min(limite, 100);
  const rows = await readOnlyQuery<{
    Pedido: number;
    NF: string | null;
    Data: Date | null;
    Fornecedor: string | null;
    CFOP: string | null;
    Status: string | null;
    Total: number | null;
    Itens: number | null;
  }>(
    target,
    `SELECT TOP (${safeLimit})
       c.Pedido,
       ISNULL(NULLIF(LTRIM(RTRIM(c.NF)), ''), '—') AS NF,
       c.Data,
       ISNULL(NULLIF(LTRIM(RTRIM(f.Fornec)), ''), 'Não informado') AS Fornecedor,
       ISNULL(NULLIF(LTRIM(RTRIM(c.CFOP)), ''), '—') AS CFOP,
       ISNULL(NULLIF(LTRIM(RTRIM(c.Status)), ''), '—') AS Status,
       ISNULL(c.Total, 0) AS Total,
       (SELECT COUNT(*) FROM Compra1 ci WHERE ci.Pedido = c.Pedido) AS Itens
     FROM Compra c
     LEFT JOIN Fornec f ON f.CodFor = c.Codfor
     ORDER BY c.Data DESC, c.Pedido DESC`,
    {},
    safeLimit
  );
  return rows.map((r) => ({
    pedido: Number(r.Pedido),
    nf: clean(r.NF),
    data: fmtDate(r.Data),
    fornecedor: clean(r.Fornecedor).slice(0, 42),
    cfop: clean(r.CFOP),
    status: clean(r.Status),
    itens: Number(r.Itens ?? 0),
    total: Number(r.Total ?? 0),
  }));
}

export function formatComprasMarkdown(rows: Awaited<ReturnType<typeof getComprasRecentes>>): string {
  if (!rows.length) return "Nenhuma compra encontrada.";
  const total = rows.reduce((s, r) => s + r.total, 0);
  return [
    `### Compras recentes (**${rows.length}** nota(s)/pedido(s) · Total: **${brl(total)}**)`,
    "",
    "| Pedido | NF | Data | Fornecedor | CFOP | Status | Itens | Total |",
    "| ---: | --- | --- | --- | --- | --- | ---: | ---: |",
    ...rows.map(
      (r) =>
        `| ${r.pedido} | ${r.nf} | ${r.data} | ${r.fornecedor} | ${r.cfop} | \`${r.status}\` | ${r.itens} | ${brl(r.total)} |`
    ),
  ].join("\n");
}

// 5. Inadimplência por cliente (títulos vencidos em Receber)
export async function getInadimplenciaClientes(target: DbTarget, limite = 50) {
  const safeLimit = Math.min(limite, 200);
  const rows = await readOnlyQuery<{
    CodCli: number;
    Cliente: string | null;
    Titulos: number;
    TotalVencido: number;
    MaisAntigo: Date;
  }>(
    target,
    `SELECT TOP (${safeLimit})
       r.CodCli, ISNULL(c.Cliente, '') AS Cliente,
       COUNT(*) AS Titulos, ISNULL(SUM(r.Valor), 0) AS TotalVencido,
       MIN(r.Vencimento) AS MaisAntigo
     FROM Receber r
     LEFT JOIN CLIENTEs c ON c.CodCli = r.CodCli
     WHERE r.Vencimento < CAST(GETDATE() AS date)
     GROUP BY r.CodCli, c.Cliente
     ORDER BY TotalVencido DESC`,
    {},
    safeLimit
  );
  return rows.map((r) => ({
    codcli: Number(r.CodCli),
    cliente: clean(r.Cliente) || "Não informado",
    titulos: Number(r.Titulos),
    total_vencido: Number(r.TotalVencido),
    mais_antigo: fmtDate(r.MaisAntigo),
  }));
}

export function formatInadimplenciaMarkdown(rows: Awaited<ReturnType<typeof getInadimplenciaClientes>>): string {
  if (!rows.length) return "Nenhum título vencido encontrado em `Receber`.";
  const totTit = rows.reduce((s, r) => s + r.titulos, 0);
  const totVal = rows.reduce((s, r) => s + r.total_vencido, 0);
  return [
    `### Inadimplência por Cliente (**${rows.length}** cliente(s) · **${totTit.toLocaleString("pt-BR")}** título(s) vencido(s) · Total: **${brl(totVal)}**)`,
    "",
    "| CodCli | Cliente | Títulos | Total Vencido | Mais Antigo |",
    "| ---: | --- | ---: | ---: | --- |",
    ...rows.map(
      (r) => `| ${r.codcli} | ${r.cliente.slice(0, 48)} | ${r.titulos.toLocaleString("pt-BR")} | ${brl(r.total_vencido)} | ${r.mais_antigo} |`
    ),
  ].join("\n");
}

// 6. Curva ABC de produtos (faturamento no ano)
export async function getCurvaABCProdutos(target: DbTarget, ano: number) {
  const rows = await readOnlyQuery<{
    CodPro: number;
    Produto: string | null;
    Qtd: number;
    Total: number;
  }>(
    target,
    `SELECT TOP 100
       p.CodPro, p.Produto,
       ISNULL(SUM(i.Qtd), 0) AS Qtd,
       ISNULL(SUM(i.Qtd * i.Preco), 0) AS Total
     FROM Venda1 i
     JOIN Venda v ON v.Numero = i.Numero
     JOIN Produto p ON p.CodPro = i.Codpro
     WHERE v.Status = 'VENDA' AND YEAR(v.Data) = @ano
     GROUP BY p.CodPro, p.Produto
     HAVING SUM(i.Qtd * i.Preco) > 0
     ORDER BY Total DESC`,
    { ano },
    100
  );

  const grandTotal = rows.reduce((s, r) => s + Number(r.Total), 0) || 1;
  let acc = 0;
  return rows.map((r) => {
    const val = Number(r.Total);
    const pct = (val / grandTotal) * 100;
    acc += pct;
    const classe = acc <= 80 ? "A" : acc <= 95 ? "B" : "C";
    return {
      codpro: Number(r.CodPro),
      produto: clean(r.Produto).slice(0, 50),
      qtd: Number(r.Qtd),
      total: val,
      pct: `${pct.toFixed(1).replace(".", ",")}%`,
      acumulado: `${Math.min(100, acc).toFixed(1).replace(".", ",")}%`,
      classe,
    };
  });
}

export function formatCurvaABCMarkdown(ano: number, rows: Awaited<ReturnType<typeof getCurvaABCProdutos>>): string {
  if (!rows.length) return `Nenhum produto vendido em **${ano}** para gerar a Curva ABC.`;
  const total = rows.reduce((s, r) => s + r.total, 0);
  const cA = rows.filter((r) => r.classe === "A").length;
  const cB = rows.filter((r) => r.classe === "B").length;
  const cC = rows.filter((r) => r.classe === "C").length;
  return [
    `### Curva ABC de Produtos (**${ano}**)`,
    `**Total analisado:** **${brl(total)}** em **${rows.length}** itens · **Classe A:** ${cA} · **Classe B:** ${cB} · **Classe C:** ${cC}`,
    "",
    "| Código | Produto | Qtd | Total | % | Acumulado | Classe |",
    "| ---: | --- | ---: | ---: | ---: | ---: | :---: |",
    ...rows.map(
      (r) => `| ${r.codpro} | ${r.produto} | ${r.qtd.toLocaleString("pt-BR")} | ${brl(r.total)} | ${r.pct} | ${r.acumulado} | **${r.classe}** |`
    ),
  ].join("\n");
}
