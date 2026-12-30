import { readOnlyQuery, type DbTarget } from "./db";

export type EstoqueItem = {
  cod_pro: number;
  produto: string;
  estoque: number;
  estoque1: number;
  reservado: number;
  minimo: number;
};

export type EstoqueResult = {
  total_encontrados: number;
  filtro: string;
  itens: EstoqueItem[];
};

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();

export async function consultarEstoque(
  target: DbTarget,
  opts?: {
    modo?: "negativo" | "zerado" | "abaixo_minimo" | "busca";
    busca?: string;
    limite?: number;
  }
): Promise<EstoqueResult> {
  const modo = opts?.modo ?? "negativo";
  const limit = Math.min(Math.max(opts?.limite ?? 5000, 1), 10000);
  const params: Record<string, unknown> = {};
  let where = "1 = 1";
  let filtro = "Todos os produtos";

  if (modo === "negativo") {
    where = "ISNULL(Estoque, 0) < 0";
    filtro = "Estoque negativo (Produto.Estoque < 0)";
  } else if (modo === "zerado") {
    where = "ISNULL(Estoque, 0) = 0";
    filtro = "Estoque zerado (Produto.Estoque = 0)";
  } else if (modo === "abaixo_minimo") {
    where = "ISNULL(QTDMinimo, 0) > 0 AND ISNULL(Estoque, 0) < ISNULL(QTDMinimo, 0)";
    filtro = "Estoque abaixo do mínimo";
  } else if (opts?.busca?.trim()) {
    const b = opts.busca.trim();
    if (/^\d+$/.test(b)) {
      where = "CodPro = @cod";
      params.cod = Number(b);
    } else {
      where = "Produto LIKE @b";
      params.b = `%${b}%`;
    }
    filtro = `Busca: "${b}"`;
  }

  const countRows = await readOnlyQuery<{ total: number }>(
    target,
    `SELECT COUNT(*) AS total FROM Produto WHERE ${where}`,
    params
  );

  const orderBy =
    modo === "negativo" || modo === "abaixo_minimo"
      ? "ISNULL(Estoque, 0) ASC, CodPro ASC"
      : "Produto ASC";

  const rows = await readOnlyQuery<{
    CodPro: number;
    Produto: string | null;
    Estoque: number | null;
    Estoque1: number | null;
    EstoqueReservado: number | null;
    QTDMinimo: number | null;
  }>(
    target,
    `SELECT TOP (${limit})
       CodPro, Produto,
       ISNULL(Estoque, 0) AS Estoque,
       ISNULL(Estoque1, 0) AS Estoque1,
       ISNULL(EstoqueReservado, 0) AS EstoqueReservado,
       ISNULL(QTDMinimo, 0) AS QTDMinimo
     FROM Produto
     WHERE ${where}
     ORDER BY ${orderBy}`,
    params,
    limit
  );

  return {
    total_encontrados: Number(countRows[0]?.total ?? 0),
    filtro,
    itens: rows.map((r) => ({
      cod_pro: Number(r.CodPro),
      produto: clean(r.Produto) || "Sem descrição",
      estoque: Number(r.Estoque ?? 0),
      estoque1: Number(r.Estoque1 ?? 0),
      reservado: Number(r.EstoqueReservado ?? 0),
      minimo: Number(r.QTDMinimo ?? 0),
    })),
  };
}

export function formatEstoqueMarkdown(res: EstoqueResult): string {
  if (res.total_encontrados === 0) {
    return `Não há produtos para o filtro **${res.filtro}**.`;
  }
  const header =
    res.total_encontrados > res.itens.length
      ? `Encontrei **${res.total_encontrados.toLocaleString("pt-BR")} produtos** (${res.filtro}). Exibindo **${res.itens.length}**:`
      : `Encontrei **${res.total_encontrados.toLocaleString("pt-BR")} produto(s)** (${res.filtro}) — lista completa:`;

  const lines = [
    header,
    "",
    "| Código | Produto | Estoque | Estoque Emp 1 | Reservado | Mínimo |",
    "| ---: | --- | ---: | ---: | ---: | ---: |",
    ...res.itens.map(
      (i) =>
        `| ${i.cod_pro} | ${i.produto.replace(/\|/g, "/").slice(0, 60)} | ${i.estoque.toLocaleString("pt-BR")} | ${i.estoque1.toLocaleString("pt-BR")} | ${i.reservado.toLocaleString("pt-BR")} | ${i.minimo.toLocaleString("pt-BR")} |`
    ),
  ];
  return lines.join("\n");
}
