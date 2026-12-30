import crypto from "node:crypto";
import dns from "node:dns/promises";
import sql from "mssql";
import { assertSafeReadOnlySql, sanitizeResultRows } from "./security";

export type DbTarget = {
  id: number;
  db_server: string;
  db_port: number;
  db_name: string;
  db_user: string;
  db_password: string;
};

type PoolEntry = { key: string; pool: Promise<sql.ConnectionPool> };
const g = globalThis as unknown as { _pools?: Map<number, PoolEntry> };

function pools() {
  if (!g._pools) g._pools = new Map();
  return g._pools;
}

function makeKey(t: DbTarget): string {
  const pwHash = crypto.createHash("sha256").update(t.db_password).digest("hex").slice(0, 12);
  return `${t.db_server}|${t.db_port}|${t.db_name}|${t.db_user}|${pwHash}`;
}

async function resolveServerIpv4(server: string): Promise<string> {
  const s = server.trim();
  // Já é IPv4 ou IPv6 literal
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s) || s.includes(":")) return s;
  try {
    const res = await dns.lookup(s, { family: 4 });
    return res.address;
  } catch {
    return s;
  }
}

function buildConfig(t: Omit<DbTarget, "id">, resolvedServer?: string): sql.config {
  return {
    server: resolvedServer || t.db_server,
    port: Number(t.db_port) || 1433,
    user: t.db_user,
    password: t.db_password,
    database: t.db_name,
    options: { encrypt: true, trustServerCertificate: true },
    connectionTimeout: 15000,
    requestTimeout: 15000,
    pool: { max: 5, idleTimeoutMillis: 60000 },
  };
}

export async function invalidateEmpresaPool(empresaId: number) {
  const cur = pools().get(empresaId);
  if (cur) {
    pools().delete(empresaId);
    try {
      const p = await cur.pool;
      await p.close();
    } catch {
      // ignore
    }
  }
}

function getPool(target: DbTarget): Promise<sql.ConnectionPool> {
  const key = makeKey(target);
  const map = pools();
  const existing = map.get(target.id);
  if (existing && existing.key === key) return existing.pool;
  if (existing) {
    existing.pool.then((p) => p.close()).catch(() => {});
  }
  const poolPromise = resolveServerIpv4(target.db_server)
    .then((ip) => new sql.ConnectionPool(buildConfig(target, ip)).connect())
    .catch((err) => {
      map.delete(target.id);
      throw err;
    });
  map.set(target.id, { key, pool: poolPromise });
  return poolPromise;
}

export async function readOnlyQuery<T = Record<string, unknown>>(
  target: DbTarget,
  query: string,
  params: Record<string, unknown> = {},
  maxRows = 200,
  opts?: { strictAllowlist?: boolean }
): Promise<T[]> {
  assertSafeReadOnlySql(query, opts);
  const pool = await getPool(target);
  const req = pool.request();
  for (const [k, v] of Object.entries(params)) req.input(k, v);
  const r = await req.query(query);
  const sliced = (r.recordset as T[]).slice(0, maxRows);
  return sanitizeResultRows(sliced as Record<string, unknown>[]) as T[];
}

export async function testSqlConnection(cfg: Omit<DbTarget, "id">): Promise<{
  ok: boolean;
  database?: string;
  hasWritePerms?: boolean;
  error?: string;
}> {
  let pool: sql.ConnectionPool | null = null;
  try {
    const ip = await resolveServerIpv4(cfg.db_server);
    pool = await new sql.ConnectionPool(buildConfig(cfg, ip)).connect();
    const res = await pool.request().query(`
      SELECT DB_NAME() AS db,
             (SELECT COUNT(*) FROM fn_my_permissions(NULL, 'DATABASE')
              WHERE permission_name IN ('INSERT','UPDATE','DELETE','CONTROL')) AS write_perms
    `);
    const row = res.recordset[0] as { db: string; write_perms: number };
    return { ok: true, database: row.db, hasWritePerms: row.write_perms > 0 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    if (pool) await pool.close().catch(() => {});
  }
}
