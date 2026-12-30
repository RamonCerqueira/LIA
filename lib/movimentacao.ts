import { readOnlyQuery, type DbTarget } from "./db";

export type MovimentacaoCliente = {
  cliente: {
    codcli: number;
    nome: string;
    cidade: string;
    estado: string;
    telefone: string;
  } | null;
  resumo: {
    total_vendas: number;
    qtd_vendas: number;
    total_receber: number;
    qtd_titulos: number;
    total_caixa_entradas: number;
    qtd_caixa: number;
  };
  vendas: { numero: number; data: string; status: string; total: number }[];
  receber: { lanc: number; emissao: string; vencimento: string; status: string; valor: number; referencia: string }[];
  caixa: { lanc: number; data: string; entrada: number; saida: number; historico: string }[];
};

const fmtDate = (d: unknown) => {
  if (!d) return "–";
  const dt = d instanceof Date ? d : new Date(String(d));
  if (Number.isNaN(dt.getTime())) return "–";
  return dt.toLocaleDateString("pt-BR");
};

export async function getMovimentacaoCliente(
  target: DbTarget,
  busca: string
): Promise<MovimentacaoCliente> {
  const termo = busca.trim();
  const isCode = /^\d+$/.test(termo);

  const clientes = await readOnlyQuery<{
    CodCli: number;
    Cliente: string;
    Cidade: string | null;
    Estado: string | null;
    Tel: string | null;
    Tel2: string | null;
  }>(
    target,
    isCode
      ? `SELECT TOP 1 CodCli, Cliente, Cidade, Estado, Tel, Tel2 FROM CLIENTEs WHERE CodCli = @cod`
      : `SELECT TOP 1 CodCli, Cliente, Cidade, Estado, Tel, Tel2 FROM CLIENTEs WHERE Cliente LIKE @b ORDER BY UltimaVenda DESC, CodCli ASC`,
    isCode ? { cod: Number(termo) } : { b: `%${termo}%` }
  );

  if (!clientes.length) {
    return {
      cliente: null,
      resumo: {
        total_vendas: 0,
        qtd_vendas: 0,
        total_receber: 0,
        qtd_titulos: 0,
        total_caixa_entradas: 0,
        qtd_caixa: 0,
      },
      vendas: [],
      receber: [],
      caixa: [],
    };
  }

  const c = clientes[0];
  const codcli = Number(c.CodCli);

  const [vendasRaw, receberRaw, caixaRaw, vendasSum, receberSum, caixaSum] = await Promise.all([
    readOnlyQuery<{ Numero: number; Data: Date; Status: string; Total: number }>(
      target,
      `SELECT TOP 20 Numero, Data, ISNULL(Status,'') AS Status, ISNULL(Total,0) AS Total
       FROM Venda WHERE Codcli = @cod ORDER BY Data DESC, Numero DESC`,
      { cod: codcli }
    ),
    readOnlyQuery<{
      Lanc: number;
      Emissao: Date;
      Vencimento: Date;
      Status: number | string;
      Valor: number;
      Referencia: string | null;
    }>(
      target,
      `SELECT TOP 20 Lanc, Emissao, Vencimento, Status, ISNULL(Valor,0) AS Valor, ISNULL(Referencia,'') AS Referencia
       FROM Receber WHERE CodCli = @cod ORDER BY Emissao DESC, Lanc DESC`,
      { cod: codcli }
    ),
    readOnlyQuery<{
      Lanc: number;
      Pagamento: Date | null;
      Emissao: Date;
      Credito: number;
      Debito: number;
      Historico: string | null;
    }>(
      target,
      `SELECT TOP 20 Lanc, Pagamento, Emissao, ISNULL(Credito,0) AS Credito, ISNULL(Debito,0) AS Debito, ISNULL(Historico,'') AS Historico
       FROM Caixa WHERE CodCli = @cod ORDER BY COALESCE(Pagamento, Emissao) DESC, Lanc DESC`,
      { cod: codcli }
    ),
    readOnlyQuery<{ qtd: number; total: number }>(
      target,
      `SELECT COUNT(*) AS qtd, ISNULL(SUM(Total),0) AS total FROM Venda WHERE Codcli = @cod AND Status = 'VENDA'`,
      { cod: codcli }
    ),
    readOnlyQuery<{ qtd: number; total: number }>(
      target,
      `SELECT COUNT(*) AS qtd, ISNULL(SUM(Valor),0) AS total FROM Receber WHERE CodCli = @cod`,
      { cod: codcli }
    ),
    readOnlyQuery<{ qtd: number; total: number }>(
      target,
      `SELECT COUNT(*) AS qtd, ISNULL(SUM(Credito),0) AS total FROM Caixa WHERE CodCli = @cod`,
      { cod: codcli }
    ),
  ]);

  return {
    cliente: {
      codcli,
      nome: String(c.Cliente || "").trim(),
      cidade: String(c.Cidade || "").trim(),
      estado: String(c.Estado || "").trim(),
      telefone: String(c.Tel || c.Tel2 || "—").trim(),
    },
    resumo: {
      total_vendas: Number(vendasSum[0]?.total ?? 0),
      qtd_vendas: Number(vendasSum[0]?.qtd ?? 0),
      total_receber: Number(receberSum[0]?.total ?? 0),
      qtd_titulos: Number(receberSum[0]?.qtd ?? 0),
      total_caixa_entradas: Number(caixaSum[0]?.total ?? 0),
      qtd_caixa: Number(caixaSum[0]?.qtd ?? 0),
    },
    vendas: vendasRaw.map((v) => ({
      numero: Number(v.Numero),
      data: fmtDate(v.Data),
      status: String(v.Status || ""),
      total: Number(v.Total),
    })),
    receber: receberRaw.map((r) => ({
      lanc: Number(r.Lanc),
      emissao: fmtDate(r.Emissao),
      vencimento: fmtDate(r.Vencimento),
      status: String(r.Status) === "1" ? "Baixado/Pago" : "Aberto",
      valor: Number(r.Valor),
      referencia: String(r.Referencia || "—"),
    })),
    caixa: caixaRaw.map((k) => ({
      lanc: Number(k.Lanc),
      data: fmtDate(k.Pagamento ?? k.Emissao),
      entrada: Number(k.Credito),
      saida: Number(k.Debito),
      historico: String(k.Historico || "—").trim() || "—",
    })),
  };
}
