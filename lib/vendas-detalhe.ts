import { readOnlyQuery, type DbTarget } from "./db";

export type VendaDetalheItem = {
  item: number;
  codpro: number;
  produto: string;
  qtd: number;
  preco: number;
  subtotal: number;
};

export type VendaDetalhe = {
  numero: number;
  num_ped: number | null;
  cod_emp: number;
  empresa: string;
  data: string;
  nf: string;
  cfop: string;
  status: string;
  cod_cli: number;
  cliente: string;
  razao: string;
  desconto: number;
  total: number;
  itens: VendaDetalheItem[];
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

export async function getVendaPorPedidoOuNumero(
  target: DbTarget,
  opts: { numPed?: number; numero?: number; codEmp?: number }
): Promise<VendaDetalhe[]> {
  const where: string[] = [];
  const params: Record<string, unknown> = {};

  if (opts.numPed !== undefined && Number.isFinite(opts.numPed)) {
    where.push("v.NumPed = @numPed");
    params.numPed = Math.floor(opts.numPed);
  } else if (opts.numero !== undefined && Number.isFinite(opts.numero)) {
    where.push("v.Numero = @numero");
    params.numero = Math.floor(opts.numero);
  } else {
    return [];
  }

  if (opts.codEmp !== undefined && Number.isFinite(opts.codEmp)) {
    where.push("v.CodEmp = @codEmp");
    params.codEmp = Math.floor(opts.codEmp);
  }

  const vendas = await readOnlyQuery<{
    Numero: number;
    NumPed: number | null;
    CodEmp: number;
    Empresa: string | null;
    Data: Date | string | null;
    NF: number | string | null;
    CFOP: string | null;
    Status: string | null;
    Codcli: number;
    Cliente: string | null;
    Razao: string | null;
    Desconto: number | null;
    Total: number | null;
  }>(
    target,
    `SELECT TOP 10
       v.Numero, v.NumPed, v.CodEmp, ISNULL(e.Empresa, '') AS Empresa,
       v.Data, v.NF, ISNULL(v.CFOP, '') AS CFOP, ISNULL(v.Status, '') AS Status,
       v.Codcli, ISNULL(c.Cliente, '') AS Cliente, ISNULL(c.Razao, '') AS Razao,
       ISNULL(v.Desconto, 0) AS Desconto, ISNULL(v.Total, 0) AS Total
     FROM Venda v
     LEFT JOIN CLIENTEs c ON c.CodCli = v.Codcli
     LEFT JOIN Empresa e ON e.CodEmp = v.CodEmp
     WHERE ${where.join(" AND ")}
     ORDER BY v.Numero DESC`,
    params
  );

  const result: VendaDetalhe[] = [];
  for (const v of vendas) {
    const itensRaw = await readOnlyQuery<{
      Item: number;
      Codpro: number;
      Produto: string | null;
      Qtd: number;
      Preco: number;
      Subtotal: number;
    }>(
      target,
      `SELECT TOP 50
         i.Item, i.Codpro, ISNULL(p.Produto, '') AS Produto,
         ISNULL(i.Qtd, 0) AS Qtd, ISNULL(i.Preco, 0) AS Preco,
         ISNULL(NULLIF(i.Total, 0), ISNULL(i.Qtd, 0) * ISNULL(i.Preco, 0)) AS Subtotal
       FROM Venda1 i
       LEFT JOIN Produto p ON p.CodPro = i.Codpro
       WHERE i.Numero = @num
       ORDER BY i.Item ASC`,
      { num: Number(v.Numero) }
    );

    result.push({
      numero: Number(v.Numero),
      num_ped: v.NumPed === null || v.NumPed === undefined ? null : Number(v.NumPed),
      cod_emp: Number(v.CodEmp),
      empresa: String(v.Empresa || "").trim(),
      data: fmtDate(v.Data),
      nf: v.NF ? String(v.NF).trim() : "—",
      cfop: String(v.CFOP || "—").trim() || "—",
      status: String(v.Status || "—").trim() || "—",
      cod_cli: Number(v.Codcli),
      cliente: String(v.Cliente || "").trim(),
      razao: String(v.Razao || "").trim(),
      desconto: Number(v.Desconto ?? 0),
      total: Number(v.Total ?? 0),
      itens: itensRaw.map((i) => ({
        item: Number(i.Item),
        codpro: Number(i.Codpro),
        produto: String(i.Produto || "").replace(/\s+/g, " ").trim(),
        qtd: Number(i.Qtd),
        preco: Number(i.Preco),
        subtotal: Number(i.Subtotal),
      })),
    });
  }

  return result;
}

export function formatVendaDetalheMarkdown(vendas: VendaDetalhe[]): string {
  if (!vendas.length) return "Nenhuma venda encontrada com esse número.";

  const blocks = vendas.map((v) => {
    const cli = v.razao || v.cliente || "Não informado";
    const lines = [
      `### Venda **#${v.numero}** · Pedido **${v.num_ped ?? "—"}** (Empresa ${v.cod_emp}${v.empresa ? ` – ${v.empresa}` : ""})`,
      `**Cliente:** ${cli} (\`#${v.cod_cli}\`) · **Emissão:** ${v.data} · **NF:** ${v.nf} · **CFOP:** ${v.cfop} · **Status:** \`${v.status}\``,
      `**Total:** **${brl(v.total)}**${v.desconto > 0 ? ` · **Desconto:** ${brl(v.desconto)}` : ""}`,
    ];

    if (v.itens.length > 0) {
      lines.push(
        "",
        "| Item | Código | Produto | Qtd | Preço | Subtotal |",
        "| ---: | ---: | --- | ---: | ---: | ---: |",
        ...v.itens.map(
          (i) =>
            `| ${i.item} | ${i.codpro} | ${i.produto.replace(/\|/g, "/").slice(0, 75)} | ${i.qtd.toLocaleString("pt-BR")} | ${brl(i.preco)} | ${brl(i.subtotal)} |`
        )
      );
    }
    return lines.join("\n");
  });

  if (vendas.length > 1) {
    return `Encontrei **${vendas.length} vendas** vinculadas a esse filtro:\n\n${blocks.join("\n\n---\n\n")}`;
  }
  return blocks[0];
}
