import fs from "node:fs";
import path from "node:path";
import sql from "mssql";
import type { DbTarget } from "./db";
import { isSensitiveColumnName, isSensitiveTableName } from "./security";

export type IndexedColumn = {
  name: string;
  type: string;
};

export type IndexedTable = {
  name: string;
  rows: number;
  domain: string;
  keys: string[];
  columns: IndexedColumn[];
};

export type SchemaIndex = {
  empresa_id: number;
  database: string;
  updated_at: string;
  total_tables: number;
  total_tables_with_data: number;
  tables: IndexedTable[];
};

const SCHEMAS_DIR = path.join(process.cwd(), "data", "schemas");
const JOIN_KEY_CANDIDATES = new Set([
  "codcli",
  "codfor",
  "codpro",
  "codemp",
  "codven",
  "codcen",
  "codtipo",
  "codforma",
  "codban",
  "coddre",
  "codgrp",
  "codsub",
  "numero",
  "lanc",
  "numped",
  "numven",
]);

function inferDomain(name: string): string {
  const n = name.toLowerCase();
  if (/moviment|estoque|customedio|requisi|saldo/.test(n)) return "Estoque / Kardex";
  if (/^venda|pedido|tentvenda|cupom|consig|reposi/.test(n)) return "Vendas";
  if (/^compra|fornec|for_his/.test(n)) return "Compras / Fornecedores";
  if (/^produto|grupo|subgrupo|cor|embalagem|ncm|sky_/.test(n)) return "Produtos / Preços";
  if (/^produca|^fichatecnica|sucata/.test(n)) return "Produção";
  if (/^servico|^equipame|manutencao/.test(n)) return "Serviços / OS";
  if (/^caixa|^receber|^pagar|^dre|^t_dre|^fluxo|^banco|^cheque|^credito|^rateio|^centrocusto|^inadiple|^qfx|^extrato/.test(n))
    return "Financeiro";
  if (/^cliente|^cli_|contato|prospec|midia|segmento|categoria|indicado/.test(n)) return "Clientes / CRM";
  if (/^comissa/.test(n)) return "Comissões";
  if (/^contrat/.test(n)) return "Contratos";
  if (/^carga|^frete|^rota|entrega|veiculo/.test(n)) return "Logística / Entregas";
  if (/nfe|fiscal|tribut|cfop|cset|pis|cofins|icms|fcp|decreto|cprb|tab/.test(n)) return "Fiscal / Tributos";
  return "Geral";
}

function schemaPath(empresaId: number) {
  return path.join(SCHEMAS_DIR, `empresa-${empresaId}.json`);
}

export function loadSchemaIndex(empresaId: number): SchemaIndex | null {
  try {
    const p = schemaPath(empresaId);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8")) as SchemaIndex;
  } catch {
    return null;
  }
}

export function getSchemaIndexMeta(empresaId: number): {
  indexed: boolean;
  total_tables: number;
  total_tables_with_data: number;
  updated_at: string | null;
} {
  const idx = loadSchemaIndex(empresaId);
  if (!idx) {
    return { indexed: false, total_tables: 0, total_tables_with_data: 0, updated_at: null };
  }
  return {
    indexed: true,
    total_tables: idx.total_tables,
    total_tables_with_data: idx.total_tables_with_data,
    updated_at: idx.updated_at,
  };
}

/**
 * Indexa TODAS as tabelas e colunas comerciais não sensíveis de uma empresa
 * usando estritamente SELECT nos metadados do SQL Server (sem alterar o banco).
 */
export async function buildSchemaIndex(target: DbTarget): Promise<SchemaIndex> {
  let pool: sql.ConnectionPool | null = null;
  try {
    pool = await new sql.ConnectionPool({
      server: target.db_server,
      port: Number(target.db_port) || 1433,
      user: target.db_user,
      password: target.db_password,
      database: target.db_name,
      options: { encrypt: true, trustServerCertificate: true },
      connectionTimeout: 12000,
      requestTimeout: 30000,
    }).connect();

    const tablesRes = await pool.request().query(`
      SELECT t.TABLE_NAME,
             ISNULL((
               SELECT SUM(p.rows)
               FROM sys.partitions p
               WHERE p.object_id = OBJECT_ID(t.TABLE_SCHEMA + '.' + t.TABLE_NAME)
                 AND p.index_id IN (0, 1)
             ), 0) AS row_count
      FROM INFORMATION_SCHEMA.TABLES t
      WHERE t.TABLE_TYPE = 'BASE TABLE'
      ORDER BY row_count DESC, t.TABLE_NAME ASC
    `);

    const colsRes = await pool.request().query(`
      SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
      FROM INFORMATION_SCHEMA.COLUMNS
      ORDER BY TABLE_NAME, ORDINAL_POSITION
    `);

    const colMap = new Map<string, IndexedColumn[]>();
    for (const r of colsRes.recordset as { TABLE_NAME: string; COLUMN_NAME: string; DATA_TYPE: string }[]) {
      if (isSensitiveTableName(r.TABLE_NAME)) continue;
      if (isSensitiveColumnName(r.COLUMN_NAME)) continue;
      const list = colMap.get(r.TABLE_NAME) ?? [];
      // Limita ruído de colunas irrelevantes de integração/sincronização para manter o índice enxuto
      if (/^Sinc\d*$/i.test(r.COLUMN_NAME) || /^Anexo\d*$/i.test(r.COLUMN_NAME)) continue;
      list.push({ name: r.COLUMN_NAME, type: r.DATA_TYPE });
      colMap.set(r.TABLE_NAME, list);
    }

    const tables: IndexedTable[] = [];
    for (const r of tablesRes.recordset as { TABLE_NAME: string; row_count: number }[]) {
      if (isSensitiveTableName(r.TABLE_NAME)) continue;
      const cols = colMap.get(r.TABLE_NAME) ?? [];
      const keys = cols
        .filter((c) => JOIN_KEY_CANDIDATES.has(c.name.toLowerCase()))
        .map((c) => c.name);
      tables.push({
        name: r.TABLE_NAME,
        rows: Number(r.row_count) || 0,
        domain: inferDomain(r.TABLE_NAME),
        keys,
        // Guarda até 45 colunas principais por tabela (prioriza chaves, datas, valores e descrições)
        columns: prioritizeColumns(cols, 45),
      });
    }

    const index: SchemaIndex = {
      empresa_id: target.id,
      database: target.db_name,
      updated_at: new Date().toISOString(),
      total_tables: tables.length,
      total_tables_with_data: tables.filter((t) => t.rows > 0).length,
      tables,
    };

    if (!fs.existsSync(SCHEMAS_DIR)) fs.mkdirSync(SCHEMAS_DIR, { recursive: true });
    fs.writeFileSync(schemaPath(target.id), JSON.stringify(index, null, 2), "utf8");
    return index;
  } finally {
    if (pool) await pool.close().catch(() => {});
  }
}

function prioritizeColumns(cols: IndexedColumn[], max: number): IndexedColumn[] {
  const score = (c: IndexedColumn) => {
    const n = c.name.toLowerCase();
    if (JOIN_KEY_CANDIDATES.has(n)) return 100;
    if (/^(data|emissao|vencimento|pagamento|movimento|ultimavenda|status|situacao|tipo|total|valor|credito|debito|saldo|qtd|quantidade|preco|custo|produto|cliente|fornec|razao|historico|descricao|observacao|cidade|estado|tel|estoque)/.test(n))
      return 80;
    if (c.type === "datetime" || c.type === "date" || c.type === "float" || c.type === "numeric" || c.type === "money")
      return 50;
    return 10;
  };
  return [...cols].sort((a, b) => score(b) - score(a)).slice(0, max);
}
