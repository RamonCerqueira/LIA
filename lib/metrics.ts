import { readOnlyQuery, type DbTarget } from "./db";

type Row = Record<string, number | string | null>;

export async function vendasPorMes(target: DbTarget, ano: number) {
  const rows = await readOnlyQuery<Row>(
    target,
    `SELECT MONTH(Data) AS mes, COUNT(*) AS pedidos, SUM(Total) AS total
     FROM Venda WHERE Status = 'VENDA' AND YEAR(Data) = @ano GROUP BY MONTH(Data) ORDER BY mes`,
    { ano }
  );
  return Array.from({ length: 12 }, (_, i) => {
    const r = rows.find((x) => Number(x.mes) === i + 1);
    return { mes: i + 1, pedidos: Number(r?.pedidos ?? 0), total: Number(r?.total ?? 0) };
  });
}

export async function topClientes(target: DbTarget, ano: number, n = 6) {
  const rows = await readOnlyQuery<Row>(
    target,
    `SELECT TOP (${n}) c.Cliente AS nome, COUNT(*) AS pedidos, SUM(v.Total) AS total
     FROM Venda v JOIN CLIENTEs c ON c.CodCli = v.Codcli
     WHERE v.Status = 'VENDA' AND YEAR(v.Data) = @ano GROUP BY c.CodCli, c.Cliente ORDER BY total DESC`,
    { ano }
  );
  return rows.map((r) => ({ nome: String(r.nome), pedidos: Number(r.pedidos), total: Number(r.total) }));
}

export async function topProdutos(target: DbTarget, ano: number, n = 6) {
  const rows = await readOnlyQuery<Row>(
    target,
    `SELECT TOP (${n}) p.Produto AS nome, SUM(i.Qtd) AS qtd, SUM(i.Qtd * i.Preco) AS total
     FROM Venda1 i JOIN Venda v ON v.Numero = i.Numero JOIN Produto p ON p.CodPro = i.Codpro
     WHERE v.Status = 'VENDA' AND YEAR(v.Data) = @ano GROUP BY p.CodPro, p.Produto ORDER BY total DESC`,
    { ano }
  );
  return rows.map((r) => ({
    nome: String(r.nome).replace(/\s+/g, " ").slice(0, 48),
    qtd: Number(r.qtd),
    total: Number(r.total),
  }));
}

export async function caixaPorMes(target: DbTarget, ano: number) {
  const rows = await readOnlyQuery<Row>(
    target,
    `SELECT MONTH(Pagamento) AS mes, SUM(Credito) AS entradas, SUM(Debito) AS saidas
     FROM Caixa WHERE Pagamento IS NOT NULL AND YEAR(Pagamento) = @ano GROUP BY MONTH(Pagamento) ORDER BY mes`,
    { ano }
  );
  return Array.from({ length: 12 }, (_, i) => {
    const r = rows.find((x) => Number(x.mes) === i + 1);
    return { mes: i + 1, entradas: Number(r?.entradas ?? 0), saidas: Number(r?.saidas ?? 0) };
  });
}

export async function contasReceberResumo(target: DbTarget) {
  return readOnlyQuery<{ situacao: string; titulos: number; total: number }>(
    target,
    `SELECT CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END AS situacao,
            COUNT(*) AS titulos, SUM(Valor) AS total
     FROM Receber
     GROUP BY CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END`
  );
}

export async function contasPagarResumo(target: DbTarget) {
  return readOnlyQuery<{ situacao: string; titulos: number; total: number }>(
    target,
    `SELECT CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END AS situacao,
            COUNT(*) AS titulos, SUM(Valor) AS total
     FROM pagar
     GROUP BY CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END`
  );
}
