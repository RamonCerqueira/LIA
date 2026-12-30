import { readOnlyQuery, type DbTarget } from "./db";

// Fórmula de dia da semana 100% independente de @@DATEFIRST e idioma do SQL Server:
// 1900-01-06 foi um SÁBADO -> 0 = Sábado, 1 = Domingo, 2 = Segunda, 3 = Terça, 4 = Quarta, 5 = Quinta, 6 = Sexta
const DOW_SQL = (col: string) => `((DATEDIFF(DAY, '19000106', ${col}) % 7) + 7) % 7`;

export const DOW_LABELS: Record<number, string> = {
  0: "Sábado",
  1: "Domingo",
  2: "Segunda-feira",
  3: "Terça-feira",
  4: "Quarta-feira",
  5: "Quinta-feira",
  6: "Sexta-feira",
};

const MES_NOME = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export type VendasAnaliseInput = {
  ultimosMeses?: number;
  ultimosDias?: number;
  ano?: number;
  mes?: number;
  dataInicio?: string; // YYYY-MM-DD
  dataFim?: string; // YYYY-MM-DD
  diasSemana?: number[]; // 0=Sáb, 1=Dom, 2=Seg, 3=Ter, 4=Qua, 5=Qui, 6=Sex
  agruparPor?: "total" | "data" | "mes" | "dia_semana" | "cliente" | "produto";
  limite?: number;
};

export type VendasAnaliseResult = {
  descricaoPeriodo: string;
  filtroDias: string;
  resumo: { pedidos: number; faturamento: number; ticket_medio: number };
  linhas: Record<string, unknown>[];
  sql: string;
};

function buildDateFilter(
  col: string,
  input: Pick<VendasAnaliseInput, "ultimosMeses" | "ultimosDias" | "ano" | "mes" | "dataInicio" | "dataFim">,
  params: Record<string, unknown>
): { where: string; label: string } {
  if (input.dataInicio && input.dataFim && /^\d{4}-\d{2}-\d{2}$/.test(input.dataInicio) && /^\d{4}-\d{2}-\d{2}$/.test(input.dataFim)) {
    params.dtIni = input.dataInicio;
    params.dtFim = input.dataFim;
    return {
      where: `${col} >= CAST(@dtIni AS date) AND ${col} < DATEADD(DAY, 1, CAST(@dtFim AS date))`,
      label: `de ${input.dataInicio} até ${input.dataFim}`,
    };
  }
  if (input.ultimosDias && input.ultimosDias > 0) {
    const dias = Math.min(Math.floor(input.ultimosDias), 1825);
    params.uDias = dias;
    return {
      where: `${col} >= DATEADD(DAY, -@uDias, CAST(GETDATE() AS date))`,
      label: `últimos ${dias} dias`,
    };
  }
  if (input.ultimosMeses && input.ultimosMeses > 0) {
    const meses = Math.min(Math.floor(input.ultimosMeses), 60);
    params.uMeses = meses;
    return {
      where: `${col} >= DATEADD(MONTH, -@uMeses, CAST(GETDATE() AS date))`,
      label: `últimos ${meses} meses`,
    };
  }
  const ano = input.ano ?? new Date().getFullYear();
  params.ano = ano;
  if (input.mes && input.mes >= 1 && input.mes <= 12) {
    params.mes = input.mes;
    return {
      where: `YEAR(${col}) = @ano AND MONTH(${col}) = @mes`,
      label: `${MES_NOME[input.mes - 1]}/${ano}`,
    };
  }
  return { where: `YEAR(${col}) = @ano`, label: `ano de ${ano}` };
}

export async function analisarVendas(
  target: DbTarget,
  input: VendasAnaliseInput
): Promise<VendasAnaliseResult> {
  const params: Record<string, unknown> = {};
  const { where: dateWhere, label: periodoLabel } = buildDateFilter("v.Data", input, params);
  const whereParts = ["v.Status = 'VENDA'", dateWhere];

  const validDays = (input.diasSemana ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  let filtroDias = "todos os dias";
  if (validDays.length > 0) {
    const unique = [...new Set(validDays)];
    whereParts.push(`${DOW_SQL("v.Data")} IN (${unique.join(",")})`);
    filtroDias = unique.map((d) => DOW_LABELS[d]).join(", ");
  }

  const whereSql = whereParts.join(" AND ");
  const limit = Math.min(Math.max(input.limite ?? 30, 1), 100);
  const group = input.agruparPor ?? "data";

  const resumoRows = await readOnlyQuery<{ pedidos: number; faturamento: number }>(
    target,
    `SELECT COUNT(*) AS pedidos, ISNULL(SUM(v.Total), 0) AS faturamento FROM Venda v WHERE ${whereSql}`,
    params
  );
  const pedidos = Number(resumoRows[0]?.pedidos ?? 0);
  const faturamento = Number(resumoRows[0]?.faturamento ?? 0);

  let sql = "";
  let linhas: Record<string, unknown>[] = [];

  if (group === "total") {
    linhas = [{ periodo: periodoLabel, dias: filtroDias, pedidos, total: faturamento }];
  } else if (group === "mes") {
    sql = `SELECT TOP (${limit}) YEAR(v.Data) AS ano, MONTH(v.Data) AS mes, COUNT(*) AS pedidos, ISNULL(SUM(v.Total), 0) AS total
           FROM Venda v WHERE ${whereSql}
           GROUP BY YEAR(v.Data), MONTH(v.Data) ORDER BY ano DESC, mes DESC`;
    const rows = await readOnlyQuery<{ ano: number; mes: number; pedidos: number; total: number }>(target, sql, params);
    linhas = rows.map((r) => ({
      mes: `${MES_NOME[(r.mes ?? 1) - 1]}/${r.ano}`,
      pedidos: Number(r.pedidos),
      total: Number(r.total),
    }));
  } else if (group === "dia_semana") {
    sql = `SELECT ${DOW_SQL("v.Data")} AS dow, COUNT(*) AS pedidos, ISNULL(SUM(v.Total), 0) AS total
           FROM Venda v WHERE ${whereSql}
           GROUP BY ${DOW_SQL("v.Data")} ORDER BY dow ASC`;
    const rows = await readOnlyQuery<{ dow: number; pedidos: number; total: number }>(target, sql, params);
    linhas = rows.map((r) => ({
      dia_semana: DOW_LABELS[Number(r.dow)] ?? String(r.dow),
      pedidos: Number(r.pedidos),
      total: Number(r.total),
    }));
  } else if (group === "cliente") {
    sql = `SELECT TOP (${limit}) c.Cliente AS cliente, COUNT(*) AS pedidos, ISNULL(SUM(v.Total), 0) AS total
           FROM Venda v JOIN CLIENTEs c ON c.CodCli = v.Codcli WHERE ${whereSql}
           GROUP BY c.CodCli, c.Cliente ORDER BY total DESC`;
    linhas = await readOnlyQuery(target, sql, params);
  } else if (group === "produto") {
    sql = `SELECT TOP (${limit}) p.Produto AS produto, ISNULL(SUM(i.Qtd), 0) AS quantidade, ISNULL(SUM(i.Qtd * i.Preco), 0) AS total
           FROM Venda1 i JOIN Venda v ON v.Numero = i.Numero JOIN Produto p ON p.CodPro = i.Codpro WHERE ${whereSql}
           GROUP BY p.CodPro, p.Produto ORDER BY total DESC`;
    linhas = await readOnlyQuery(target, sql, params);
  } else {
    sql = `SELECT TOP (${limit}) CAST(v.Data AS date) AS data, COUNT(*) AS pedidos, ISNULL(SUM(v.Total), 0) AS total
           FROM Venda v WHERE ${whereSql}
           GROUP BY CAST(v.Data AS date) ORDER BY data DESC`;
    linhas = await readOnlyQuery(target, sql, params);
  }

  return {
    descricaoPeriodo: periodoLabel,
    filtroDias,
    resumo: { pedidos, faturamento, ticket_medio: pedidos ? faturamento / pedidos : 0 },
    linhas,
    sql,
  };
}

export async function analisarFinanceiro(
  target: DbTarget,
  input: {
    fonte: "caixa" | "receber" | "pagar";
    ultimosMeses?: number;
    ano?: number;
    mes?: number;
    agruparPor?: "mes" | "categoria" | "situacao";
  }
) {
  const params: Record<string, unknown> = {};
  if (input.fonte === "receber" || input.fonte === "pagar") {
    const tbl = input.fonte === "receber" ? "Receber" : "pagar";
    const rows = await readOnlyQuery<{ situacao: string; titulos: number; total: number }>(
      target,
      `SELECT CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END AS situacao,
              COUNT(*) AS titulos, ISNULL(SUM(Valor), 0) AS total
       FROM ${tbl}
       GROUP BY CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END`
    );
    const total = rows.reduce((s, r) => s + Number(r.total), 0);
    const titulos = rows.reduce((s, r) => s + Number(r.titulos), 0);
    return { fonte: input.fonte, total, titulos, linhas: rows };
  }

  const { where: dateWhere, label } = buildDateFilter("c.Pagamento", input, params);
  if (input.agruparPor === "categoria") {
    const rows = await readOnlyQuery<{ categoria: string; entradas: number; saidas: number }>(
      target,
      `SELECT TOP 20 ISNULL(t.Tipo, 'Sem categoria') AS categoria, ISNULL(SUM(c.Credito), 0) AS entradas, ISNULL(SUM(c.Debito), 0) AS saidas
       FROM Caixa c LEFT JOIN Tipo t ON t.CodTipo = c.CodTipo
       WHERE c.Pagamento IS NOT NULL AND ${dateWhere}
       GROUP BY t.Tipo ORDER BY (ISNULL(SUM(c.Credito),0) + ISNULL(SUM(c.Debito),0)) DESC`,
      params
    );
    return { fonte: "caixa", periodo: label, linhas: rows };
  }

  const rows = await readOnlyQuery<{ ano: number; mes: number; entradas: number; saidas: number }>(
    target,
    `SELECT YEAR(c.Pagamento) AS ano, MONTH(c.Pagamento) AS mes, ISNULL(SUM(c.Credito), 0) AS entradas, ISNULL(SUM(c.Debito), 0) AS saidas
     FROM Caixa c WHERE c.Pagamento IS NOT NULL AND ${dateWhere}
     GROUP BY YEAR(c.Pagamento), MONTH(c.Pagamento) ORDER BY ano DESC, mes DESC`,
    params
  );
  return {
    fonte: "caixa",
    periodo: label,
    linhas: rows.map((r) => ({
      mes: `${MES_NOME[(r.mes ?? 1) - 1]}/${r.ano}`,
      entradas: Number(r.entradas),
      saidas: Number(r.saidas),
      saldo: Number(r.entradas) - Number(r.saidas),
    })),
  };
}
