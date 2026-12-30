import { readOnlyQuery, type DbTarget } from "./db";

export type PropostaResumo = {
  pedido: number;
  cod_emp: number;
  cod_cli: number;
  cliente: string;
  data: string;
  hora: string;
  tipo: string;
  status: string;
  total: number;
};

export type PropostaItem = {
  cod_pro: number;
  produto: string;
  qtd: number;
  preco: number;
  subtotal: number;
};

const fmtDate = (d: unknown) => {
  if (!d) return "–";
  const dt = d instanceof Date ? d : new Date(String(d));
  if (Number.isNaN(dt.getTime())) return "–";
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = dt.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export async function consultarPropostas(
  target: DbTarget,
  opts?: {
    somenteAbertas?: boolean;
    pedido?: number;
    limite?: number;
    codEmp?: number;
    dataInicio?: string; // YYYY-MM-DD
  }
): Promise<{ propostas: PropostaResumo[]; itens: PropostaItem[] }> {
  const where: string[] = [];
  const params: Record<string, unknown> = {};

  if (opts?.pedido !== undefined && Number.isFinite(opts.pedido)) {
    where.push("r.Pedido = @pedido");
    params.pedido = Math.floor(opts.pedido);
  } else {
    // Na tela "Proposta de Produtos" do ERP ficam registros tanto com Tipo='PROPOSTA' quanto 'PEDIDO'
    where.push("r.Tipo IN ('PROPOSTA', 'PEDIDO')");
    if (opts?.somenteAbertas) {
      // Aberta / não finalizada no ERP: sem DataFinalizacao, sem DataEstorno e sem NumVen vinculado
      where.push("r.DataFinalizacao IS NULL AND r.DataEstorno IS NULL AND (r.NumVen IS NULL OR r.NumVen = 0)");
    }
    if (opts?.dataInicio && /^\d{4}-\d{2}-\d{2}$/.test(opts.dataInicio)) {
      where.push("r.Data >= @dataInicio");
      params.dataInicio = opts.dataInicio;
    }
  }

  if (opts?.codEmp !== undefined && Number.isFinite(opts.codEmp)) {
    where.push("r.CodEmp = @codEmp");
    params.codEmp = Math.floor(opts.codEmp);
  }

  const limit = Math.min(Math.max(opts?.limite ?? 10, 1), 50);

  const rows = await readOnlyQuery<{
    Pedido: number;
    CodEmp: number;
    CodCli: number;
    Cliente: string | null;
    Data: Date | string | null;
    DataBaixa: Date | string | null;
    HoraProposta: string | null;
    Tipo: string | null;
    Status: string | null;
    Total: number | null;
  }>(
    target,
    `SELECT TOP (${limit})
       r.Pedido, r.CodEmp, r.CodCli, ISNULL(c.Cliente, '') AS Cliente,
       r.Data, r.DataBaixa, ISNULL(r.HoraProposta, '') AS HoraProposta,
       ISNULL(r.Tipo, '') AS Tipo, ISNULL(NULLIF(LTRIM(RTRIM(r.Status)), ''), '—') AS Status,
       ISNULL(r.Total, 0) AS Total
     FROM Requisi r
     LEFT JOIN CLIENTEs c ON c.CodCli = r.CodCli
     WHERE ${where.join(" AND ")}
     ORDER BY r.Data DESC, r.Pedido DESC`,
    params
  );

  const propostas: PropostaResumo[] = rows.map((r) => ({
    pedido: Number(r.Pedido),
    cod_emp: Number(r.CodEmp),
    cod_cli: Number(r.CodCli),
    cliente: String(r.Cliente || "").trim() || "Não informado",
    data: fmtDate(r.Data),
    hora: String(r.HoraProposta || "").trim() || "—",
    tipo: String(r.Tipo || "").trim(),
    status: String(r.Status || "—").trim(),
    total: Number(r.Total ?? 0),
  }));

  let itens: PropostaItem[] = [];
  if (opts?.pedido !== undefined && propostas.length > 0) {
    const rawItens = await readOnlyQuery<{
      CodPro: number;
      Produto: string | null;
      Qtd: number;
      Preco: number;
      Subtotal: number;
    }>(
      target,
      `SELECT TOP 50
         i.CodPro, ISNULL(p.Produto, '') AS Produto,
         ISNULL(i.Qtd, 0) AS Qtd, ISNULL(i.Preco, 0) AS Preco,
         ISNULL(NULLIF(i.Total, 0), ISNULL(i.Qtd, 0) * ISNULL(i.Preco, 0)) AS Subtotal
       FROM Requisi1 i
       LEFT JOIN Produto p ON p.CodPro = i.CodPro
       WHERE i.Pedido = @pedido`,
      { pedido: propostas[0].pedido }
    );
    itens = rawItens.map((i) => ({
      cod_pro: Number(i.CodPro),
      produto: String(i.Produto || "").replace(/\s+/g, " ").trim(),
      qtd: Number(i.Qtd),
      preco: Number(i.Preco),
      subtotal: Number(i.Subtotal),
    }));
  }

  return { propostas, itens };
}

export function formatPropostasMarkdown(
  propostas: PropostaResumo[],
  itens: PropostaItem[],
  titulo: string
): string {
  if (!propostas.length) return "Nenhuma proposta encontrada para esse filtro.";

  if (propostas.length === 1) {
    const p = propostas[0];
    const lines = [
      `### ${titulo}: **#${p.pedido}** (Empresa ${p.cod_emp})`,
      `**Cliente:** ${p.cliente} (\`#${p.cod_cli}\`) · **Data:** ${p.data} às ${p.hora}`,
      `**Tipo:** \`${p.tipo}\` · **Natureza:** \`${p.status}\` · **Total:** **${brl(p.total)}**`,
    ];
    if (itens.length) {
      lines.push(
        "",
        "| Código | Produto | Qtd | Preço | Subtotal |",
        "| ---: | --- | ---: | ---: | ---: |",
        ...itens.map(
          (i) =>
            `| ${i.cod_pro} | ${i.produto.replace(/\|/g, "/").slice(0, 75)} | ${i.qtd.toLocaleString("pt-BR")} | ${brl(i.preco)} | ${brl(i.subtotal)} |`
        )
      );
    }
    return lines.join("\n");
  }

  const lines = [
    `### ${titulo} (**${propostas.length}** registro(s))`,
    "",
    "| Pedido | Data | Hora | Cliente | Status | Total |",
    "| ---: | --- | --- | --- | --- | ---: |",
    ...propostas.map(
      (p) =>
        `| ${p.pedido} | ${p.data} | ${p.hora} | ${p.cliente.replace(/\|/g, "/").slice(0, 42)} | \`${p.status}\` | ${brl(p.total)} |`
    ),
  ];
  return lines.join("\n");
}
