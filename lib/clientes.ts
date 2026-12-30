import { readOnlyQuery, type DbTarget } from "./db";

export type ClienteRelatorio = {
  codcli: number;
  cliente: string;
  endereco_entrega: string;
  ultima_compra: string; // DD/MM/YYYY (01/01/1990 quando não há compra)
  sem_compra: boolean;
  telefone: string;
};

type RawRow = {
  codcli: number;
  cliente: string | null;
  end_ent_cli: string | null;
  end_entrega_tab: string | null;
  end_principal: string | null;
  ultima_compra: Date | string | null;
  telefone: string | null;
};

function clean(s: string | null | undefined) {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

function fmtDate(d: Date | string | null): { str: string; semCompra: boolean } {
  if (!d) return { str: "01/01/1990", semCompra: true };
  const dt = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(dt.getTime()) || dt.getFullYear() <= 1990) {
    return { str: "01/01/1990", semCompra: true };
  }
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = dt.getUTCFullYear();
  return { str: `${dd}/${mm}/${yyyy}`, semCompra: false };
}

/**
 * Relatório de clientes: codcli, cliente, endereço de entrega, data da última compra
 * (01/01/1990 quando não houver compra) e telefone.
 */
export async function getRelatorioClientes(
  target: DbTarget,
  opts?: {
    busca?: string;
    somenteSemCompra?: boolean;
    limite?: number;
  }
): Promise<ClienteRelatorio[]> {
  const limite = Math.min(Math.max(opts?.limite ?? 2000, 1), 5000);
  const busca = opts?.busca?.trim();

  const whereParts = ["LTRIM(RTRIM(ISNULL(c.Cliente, ''))) <> ''"];
  const params: Record<string, unknown> = {};

  if (busca) {
    whereParts.push("(c.Cliente LIKE @busca OR CAST(c.CodCli AS varchar(20)) = @exato OR c.Tel LIKE @busca OR c.Cidade LIKE @busca)");
    params.busca = `%${busca}%`;
    params.exato = busca;
  }

  const query = `
    SELECT TOP (${limite})
      c.CodCli AS codcli,
      c.Cliente AS cliente,
      LTRIM(RTRIM(
        ISNULL(NULLIF(LTRIM(RTRIM(c.EndEnt)), ''), '') +
        CASE WHEN NULLIF(LTRIM(RTRIM(c.BairroEnt)), '') IS NOT NULL THEN ' - ' + LTRIM(RTRIM(c.BairroEnt)) ELSE '' END +
        CASE WHEN NULLIF(LTRIM(RTRIM(c.CidEnt)), '') IS NOT NULL THEN ', ' + LTRIM(RTRIM(c.CidEnt)) ELSE '' END +
        CASE WHEN NULLIF(LTRIM(RTRIM(c.EstEnt)), '') IS NOT NULL THEN '/' + LTRIM(RTRIM(c.EstEnt)) ELSE '' END
      )) AS end_ent_cli,
      ce.end_entrega_tab,
      LTRIM(RTRIM(
        ISNULL(NULLIF(LTRIM(RTRIM(c.Endereco)), ''), '') +
        CASE WHEN NULLIF(LTRIM(RTRIM(c.Numero)), '') IS NOT NULL THEN ', ' + LTRIM(RTRIM(c.Numero)) ELSE '' END +
        CASE WHEN NULLIF(LTRIM(RTRIM(c.Bairro)), '') IS NOT NULL THEN ' - ' + LTRIM(RTRIM(c.Bairro)) ELSE '' END +
        CASE WHEN NULLIF(LTRIM(RTRIM(c.Cidade)), '') IS NOT NULL THEN ', ' + LTRIM(RTRIM(c.Cidade)) ELSE '' END +
        CASE WHEN NULLIF(LTRIM(RTRIM(c.Estado)), '') IS NOT NULL THEN '/' + LTRIM(RTRIM(c.Estado)) ELSE '' END
      )) AS end_principal,
      COALESCE(v.ultima_venda, CASE WHEN c.UltimaVenda > '1990-01-01' THEN c.UltimaVenda END, CAST('1990-01-01' AS datetime)) AS ultima_compra,
      COALESCE(
        NULLIF(LTRIM(RTRIM(c.TelCliente)), ''),
        NULLIF(LTRIM(RTRIM(c.Tel)), ''),
        NULLIF(LTRIM(RTRIM(c.Tel2)), ''),
        NULLIF(LTRIM(RTRIM(c.TelEnt)), ''),
        ce.tel_entrega,
        ''
      ) AS telefone
    FROM CLIENTEs c
    OUTER APPLY (
      SELECT MAX(vn.Data) AS ultima_venda
      FROM Venda vn
      WHERE vn.Codcli = c.CodCli
        AND vn.Status = 'VENDA'
        AND vn.Data > '1990-01-01'
    ) v
    OUTER APPLY (
      SELECT TOP 1
        LTRIM(RTRIM(
          ISNULL(NULLIF(LTRIM(RTRIM(e.Endereco)), ''), '') +
          CASE WHEN NULLIF(LTRIM(RTRIM(e.Numero)), '') IS NOT NULL THEN ', ' + LTRIM(RTRIM(e.Numero)) ELSE '' END +
          CASE WHEN NULLIF(LTRIM(RTRIM(e.Bairro)), '') IS NOT NULL THEN ' - ' + LTRIM(RTRIM(e.Bairro)) ELSE '' END +
          CASE WHEN NULLIF(LTRIM(RTRIM(e.Cidade)), '') IS NOT NULL THEN ', ' + LTRIM(RTRIM(e.Cidade)) ELSE '' END +
          CASE WHEN NULLIF(LTRIM(RTRIM(e.Estado)), '') IS NOT NULL THEN '/' + LTRIM(RTRIM(e.Estado)) ELSE '' END
        )) AS end_entrega_tab,
        NULLIF(LTRIM(RTRIM(e.Tel)), '') AS tel_entrega
      FROM Cliente_Entrega e
      WHERE e.CodCli = c.CodCli
        AND NULLIF(LTRIM(RTRIM(e.Endereco)), '') IS NOT NULL
        AND ISNULL(e.Inativo, '') <> 'S'
      ORDER BY e.Lanc DESC
    ) ce
    WHERE ${whereParts.join(" AND ")}
    ${opts?.somenteSemCompra ? "AND v.ultima_venda IS NULL AND (c.UltimaVenda IS NULL OR c.UltimaVenda <= '1990-01-01')" : ""}
    ORDER BY c.CodCli ASC
  `;

  const rows = await readOnlyQuery<RawRow>(target, query, params, limite);

  return rows.map((r) => {
    const endereco = clean(r.end_ent_cli) || clean(r.end_entrega_tab) || clean(r.end_principal) || "Não informado";
    const { str, semCompra } = fmtDate(r.ultima_compra);
    return {
      codcli: Number(r.codcli),
      cliente: clean(r.cliente),
      endereco_entrega: endereco,
      ultima_compra: str,
      sem_compra: semCompra,
      telefone: clean(r.telefone) || "—",
    };
  });
}
