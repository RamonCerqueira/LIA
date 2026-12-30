import { loadSchemaIndex, type IndexedTable } from "./schema-indexer";

const SYNONYMS: { terms: RegExp; tables: string[] }[] = [
  { terms: /propost|or[cç]ament|requisi|pedido.*abert/i, tables: ["Requisi", "Requisi1", "CLIENTEs", "Produto"] },
  { terms: /kardex|cardex|moviment.*estoque|estoque|entrada.*saida.*prod|saldo.*prod/i, tables: ["T_Movimentacao", "CustoMedio", "T_CustoMedio", "Produto", "Requisi", "Requisi1"] },
  { terms: /custo\s*medio|cmv/i, tables: ["CustoMedio", "T_CustoMedio", "T_CMV", "Produto"] },
  { terms: /compra|fornecedor|pedido.*compra/i, tables: ["Compra", "Compra1", "Fornec", "Produto"] },
  { terms: /comiss/i, tables: ["Comissao", "Venda", "CLIENTEs"] },
  { terms: /contrat/i, tables: ["Contrato", "Contratos", "CLIENTEs", "T_RetencaoContratual"] },
  { terms: /consig/i, tables: ["Consig", "Consig1", "CLIENTEs", "Produto"] },
  { terms: /produ[cç]/i, tables: ["Producao", "Produca1", "Produca2", "Producao_Alternativos", "Produto"] },
  { terms: /servi[cç]|ordem\s*de\s*servi|\bos\b|equipam/i, tables: ["Servico", "Servico1", "Equipame", "Equi_Ser", "CLIENTEs"] },
  { terms: /pre[cç]o|tabela\s*de\s*pre/i, tables: ["Produto_Preco", "Produto", "Grupo"] },
  { terms: /entrega|carga|frete|rota|transp/i, tables: ["T_MercadoriaEntrega", "Cliente_Entrega", "Carga", "Frete", "Frete1", "Rota"] },
  { terms: /nfe|nota\s*fiscal|fiscal|cfop|ncm|imposto|icms/i, tables: ["Venda", "Venda1", "PAFNFiscal", "CFOP", "NCM", "T_RegistroSaidas"] },
  { terms: /inadimpl|cartorio|protesto/i, tables: ["Receber", "inadiple", "Cartorio", "CLIENTEs"] },
  { terms: /caixa|fluxo|extrato|banco|cheque/i, tables: ["Caixa", "Tipo", "Banco", "Fluxo", "T_FluxoAnalitico"] },
  { terms: /dre|resultado/i, tables: ["DRE", "T_DRE", "Caixa", "Tipo"] },
  { terms: /venda|faturamento|pedido|ticket|sabado|domingo|segunda|terca|quarta|quinta|sexta/i, tables: ["Venda", "Venda1", "CLIENTEs", "Produto"] },
  { terms: /cliente|carteira|cadastro/i, tables: ["CLIENTEs", "Cliente_Entrega", "Venda"] },
  { terms: /produto|item|mercadoria|grupo|subgrupo/i, tables: ["Produto", "Produto_Preco", "Grupo", "SubGrupo"] },
  { terms: /receber|titulo/i, tables: ["Receber", "CLIENTEs", "Forma"] },
  { terms: /pagar|despesa/i, tables: ["pagar", "Fornec", "Tipo", "CentroCusto"] },
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function searchSchemaIndex(empresaId: number, question: string, limit = 5): IndexedTable[] {
  const index = loadSchemaIndex(empresaId);
  if (!index) return [];

  const q = norm(question);
  const tokens = q.split(/[^a-z0-9_]+/).filter((t) => t.length >= 3);
  const boosted = new Set<string>();
  for (const s of SYNONYMS) {
    if (s.terms.test(q)) {
      for (const t of s.tables) boosted.add(t.toLowerCase());
    }
  }

  const scored = index.tables
    .map((t) => {
      const nameLow = t.name.toLowerCase();
      const domLow = norm(t.domain);
      let score = 0;

      if (boosted.has(nameLow)) score += 60;
      if (t.rows > 0) score += 8;

      for (const tok of tokens) {
        if (nameLow === tok) score += 45;
        else if (nameLow.includes(tok)) score += 20;
        if (domLow.includes(tok)) score += 12;
        for (const col of t.columns) {
          if (col.name.toLowerCase().includes(tok)) {
            score += 3;
            break;
          }
        }
      }

      return { table: t, score };
    })
    .filter((x) => x.score >= 12)
    .sort((a, b) => b.score - a.score || b.table.rows - a.table.rows)
    .slice(0, limit);

  return scored.map((x) => x.table);
}

export function formatSchemaContext(tables: IndexedTable[]): string {
  if (!tables.length) return "Nenhuma tabela específica encontrada no índice.";
  return tables
    .map((t) => {
      const cols = t.columns.slice(0, 28).map((c) => `${c.name}(${c.type})`).join(", ");
      const keys = t.keys.length ? ` | Chaves: ${t.keys.join(", ")}` : "";
      return `TABELA ${t.name} [${t.domain}, ~${t.rows} linhas]${keys}\n  Colunas: ${cols}`;
    })
    .join("\n\n");
}
