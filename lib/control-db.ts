import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { decrypt, encrypt, hashPassword } from "./crypto";

export type Empresa = {
  id: number;
  nome: string;
  cnpj: string;
  ativa: boolean;
  db_server: string;
  db_port: number;
  db_name: string;
  db_user: string;
  db_password: string; // descriptografada apenas no servidor
  ai_provider: string;
  ai_model: string;
  ai_base_url: string;
  ai_notes: string;
  ai_api_key: string; // descriptografada apenas no servidor
  created_at: string;
};

export type EmpresaPublica = Omit<Empresa, "db_password" | "ai_api_key"> & {
  has_db_password: boolean;
  has_ai_key: boolean;
};

export type Usuario = {
  id: number;
  empresa_id: number;
  login: string;
  nome: string;
  password_hash: string;
  role: "admin" | "user";
  ativo: boolean;
  created_at: string;
};

export type AuditEvent = {
  id: number;
  empresa_id: number | null;
  empresa_nome: string;
  user_id: number | null;
  user_login: string;
  evento: string;
  detalhe: string;
  duracao_ms: number;
  created_at: string;
};

export type EmpresaMetrics = {
  empresa_id: number;
  empresa_nome: string;
  total_queries: number;
  security_blocks: number;
  rate_limits: number;
  login_ok: number;
  login_fail: number;
  avg_duracao_ms: number;
};

export type FiscalKbItem = {
  id: number;
  codigo: string;
  titulo: string;
  categoria: string;
  causa: string;
  permitidos: string;
  solucao: string;
  palavras_chave: string;
  ativo: boolean;
  updated_at: string;
};

export type UsuarioPublico = Omit<Usuario, "password_hash"> & { empresa_nome?: string };

const g = globalThis as unknown as { _controlDb?: DatabaseSync };

function ensureMigrations(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER,
      user_id INTEGER,
      user_login TEXT NOT NULL DEFAULT '',
      evento TEXT NOT NULL,
      detalhe TEXT NOT NULL DEFAULT '',
      duracao_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS fiscal_kb (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT NOT NULL DEFAULT '',
      titulo TEXT NOT NULL,
      categoria TEXT NOT NULL DEFAULT 'Personalizado',
      causa TEXT NOT NULL,
      permitidos TEXT NOT NULL DEFAULT '',
      solucao TEXT NOT NULL,
      palavras_chave TEXT NOT NULL DEFAULT '',
      ativo INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const cols = db.prepare("PRAGMA table_info(empresas)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "ai_base_url")) {
    db.exec("ALTER TABLE empresas ADD COLUMN ai_base_url TEXT NOT NULL DEFAULT ''");
  }
  if (!cols.some((c) => c.name === "ai_notes")) {
    db.exec("ALTER TABLE empresas ADD COLUMN ai_notes TEXT NOT NULL DEFAULT ''");
  }
}

function getDb(): DatabaseSync {
  if (g._controlDb) {
    ensureMigrations(g._controlDb);
    return g._controlDb;
  }

  const dir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, "control.db"));

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS empresas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      cnpj TEXT NOT NULL DEFAULT '',
      ativa INTEGER NOT NULL DEFAULT 1,
      db_server TEXT NOT NULL,
      db_port INTEGER NOT NULL DEFAULT 1433,
      db_name TEXT NOT NULL,
      db_user TEXT NOT NULL,
      db_password_enc TEXT NOT NULL DEFAULT '',
      ai_provider TEXT NOT NULL DEFAULT 'google',
      ai_model TEXT NOT NULL DEFAULT '',
      ai_base_url TEXT NOT NULL DEFAULT '',
      ai_notes TEXT NOT NULL DEFAULT '',
      ai_api_key_enc TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER NOT NULL,
      login TEXT NOT NULL UNIQUE COLLATE NOCASE,
      nome TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      ativo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (empresa_id) REFERENCES empresas(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      empresa_id INTEGER,
      user_id INTEGER,
      user_login TEXT NOT NULL DEFAULT '',
      evento TEXT NOT NULL,
      detalhe TEXT NOT NULL DEFAULT '',
      duracao_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  ensureMigrations(db);

  // Seed inicial: Empresa Teste + Admin softline / 1971
  const count = db.prepare("SELECT COUNT(*) AS n FROM empresas").get() as { n: number };
  if (count.n === 0) {
    const empRes = db
      .prepare(
        `INSERT INTO empresas (nome, cnpj, ativa, db_server, db_port, db_name, db_user, db_password_enc, ai_provider, ai_model, ai_api_key_enc)
         VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        "Empresa Teste",
        "",
        process.env.DB_SERVER || "SRV-S",
        Number(process.env.DB_PORT || 6973),
        process.env.DB_NAME || "teste",
        process.env.DB_USER || "soft line",
        encrypt(process.env.DB_PASSWORD || "4321"),
        process.env.AI_PROVIDER || "google",
        process.env.AI_MODEL || "",
        encrypt(process.env.AI_API_KEY || "")
      );

    db.prepare(
      `INSERT INTO usuarios (empresa_id, login, nome, password_hash, role, ativo)
       VALUES (?, ?, ?, ?, 'admin', 1)`
    ).run(Number(empRes.lastInsertRowid), "softline", "Administrador Softline", hashPassword("1971"));
  }

  g._controlDb = db;
  return db;
}

type RawEmpresa = {
  id: number;
  nome: string;
  cnpj: string;
  ativa: number;
  db_server: string;
  db_port: number;
  db_name: string;
  db_user: string;
  db_password_enc: string;
  ai_provider: string;
  ai_model: string;
  ai_base_url?: string;
  ai_notes?: string;
  ai_api_key_enc: string;
  created_at: string;
};

function mapEmpresa(r: RawEmpresa): Empresa {
  return {
    id: r.id,
    nome: r.nome,
    cnpj: r.cnpj,
    ativa: Boolean(r.ativa),
    db_server: r.db_server,
    db_port: r.db_port,
    db_name: r.db_name,
    db_user: r.db_user,
    db_password: decrypt(r.db_password_enc),
    ai_provider: r.ai_provider || "google",
    ai_model: r.ai_model || "",
    ai_base_url: r.ai_base_url || "",
    ai_notes: r.ai_notes || "",
    ai_api_key: decrypt(r.ai_api_key_enc),
    created_at: r.created_at,
  };
}

export function toEmpresaPublica(e: Empresa): EmpresaPublica {
  const { db_password, ai_api_key, ...rest } = e;
  return {
    ...rest,
    has_db_password: Boolean(db_password),
    has_ai_key: Boolean(ai_api_key),
  };
}

export function listEmpresas(): Empresa[] {
  const rows = getDb().prepare("SELECT * FROM empresas ORDER BY id ASC").all() as unknown as RawEmpresa[];
  return rows.map(mapEmpresa);
}

export function getEmpresaById(id: number): Empresa | null {
  const r = getDb().prepare("SELECT * FROM empresas WHERE id = ?").get(id) as unknown as RawEmpresa | undefined;
  return r ? mapEmpresa(r) : null;
}

export function createEmpresa(input: {
  nome: string;
  cnpj?: string;
  db_server: string;
  db_port: number;
  db_name: string;
  db_user: string;
  db_password: string;
}): Empresa {
  const res = getDb()
    .prepare(
      `INSERT INTO empresas (nome, cnpj, ativa, db_server, db_port, db_name, db_user, db_password_enc)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?)`
    )
    .run(
      input.nome.trim(),
      (input.cnpj ?? "").trim(),
      input.db_server.trim(),
      Number(input.db_port) || 1433,
      input.db_name.trim(),
      input.db_user.trim(),
      encrypt(input.db_password)
    );
  return getEmpresaById(Number(res.lastInsertRowid))!;
}

export function updateEmpresa(
  id: number,
  input: {
    nome?: string;
    cnpj?: string;
    ativa?: boolean;
    db_server?: string;
    db_port?: number;
    db_name?: string;
    db_user?: string;
    db_password?: string;
    ai_notes?: string;
  }
): Empresa | null {
  const cur = getEmpresaById(id);
  if (!cur) return null;
  getDb()
    .prepare(
      `UPDATE empresas
       SET nome = ?, cnpj = ?, ativa = ?, db_server = ?, db_port = ?, db_name = ?, db_user = ?, db_password_enc = ?, ai_notes = ?
       WHERE id = ?`
    )
    .run(
      input.nome?.trim() || cur.nome,
      input.cnpj !== undefined ? input.cnpj.trim() : cur.cnpj,
      input.ativa !== undefined ? (input.ativa ? 1 : 0) : cur.ativa ? 1 : 0,
      input.db_server?.trim() || cur.db_server,
      input.db_port !== undefined ? Number(input.db_port) : cur.db_port,
      input.db_name?.trim() || cur.db_name,
      input.db_user?.trim() || cur.db_user,
      input.db_password ? encrypt(input.db_password) : encrypt(cur.db_password),
      input.ai_notes !== undefined ? input.ai_notes.trim().slice(0, 4000) : cur.ai_notes,
      id
    );
  return getEmpresaById(id);
}

export function updateEmpresaAI(
  id: number,
  input: {
    ai_provider: string;
    ai_model: string;
    ai_base_url?: string;
    ai_api_key?: string;
    clear_key?: boolean;
  }
): Empresa | null {
  const cur = getEmpresaById(id);
  if (!cur) return null;
  const nextKeyEnc = input.clear_key
    ? ""
    : input.ai_api_key && input.ai_api_key.trim()
      ? encrypt(input.ai_api_key.trim())
      : encrypt(cur.ai_api_key);
  const nextBaseUrl =
    input.ai_base_url !== undefined ? input.ai_base_url.trim().replace(/\/+$/, "") : cur.ai_base_url;
  getDb()
    .prepare(
      `UPDATE empresas SET ai_provider = ?, ai_model = ?, ai_base_url = ?, ai_api_key_enc = ? WHERE id = ?`
    )
    .run(input.ai_provider.trim() || "google", input.ai_model.trim(), nextBaseUrl, nextKeyEnc, id);
  return getEmpresaById(id);
}

type RawUsuario = {
  id: number;
  empresa_id: number;
  login: string;
  nome: string;
  password_hash: string;
  role: string;
  ativo: number;
  created_at: string;
  empresa_nome?: string;
};

function mapUsuario(r: RawUsuario): Usuario {
  return {
    id: r.id,
    empresa_id: r.empresa_id,
    login: r.login,
    nome: r.nome,
    password_hash: r.password_hash,
    role: r.role === "admin" ? "admin" : "user",
    ativo: Boolean(r.ativo),
    created_at: r.created_at,
  };
}

export function findUsuarioByLogin(login: string): Usuario | null {
  const r = getDb()
    .prepare("SELECT * FROM usuarios WHERE login = ? COLLATE NOCASE")
    .get(login.trim()) as unknown as RawUsuario | undefined;
  return r ? mapUsuario(r) : null;
}

export function getUsuarioById(id: number): Usuario | null {
  const r = getDb().prepare("SELECT * FROM usuarios WHERE id = ?").get(id) as unknown as RawUsuario | undefined;
  return r ? mapUsuario(r) : null;
}

export function listUsuarios(): UsuarioPublico[] {
  const rows = getDb()
    .prepare(
      `SELECT u.*, e.nome AS empresa_nome
       FROM usuarios u
       JOIN empresas e ON e.id = u.empresa_id
       ORDER BY u.id ASC`
    )
    .all() as unknown as RawUsuario[];
  return rows.map((r) => ({
    id: r.id,
    empresa_id: r.empresa_id,
    login: r.login,
    nome: r.nome,
    role: r.role === "admin" ? "admin" : "user",
    ativo: Boolean(r.ativo),
    created_at: r.created_at,
    empresa_nome: r.empresa_nome,
  }));
}

export function createUsuario(input: {
  empresa_id: number;
  login: string;
  nome: string;
  password: string;
  role: "admin" | "user";
}): UsuarioPublico {
  const res = getDb()
    .prepare(
      `INSERT INTO usuarios (empresa_id, login, nome, password_hash, role, ativo)
       VALUES (?, ?, ?, ?, ?, 1)`
    )
    .run(
      Number(input.empresa_id),
      input.login.trim().toLowerCase(),
      input.nome.trim(),
      hashPassword(input.password),
      input.role === "admin" ? "admin" : "user"
    );
  const u = getUsuarioById(Number(res.lastInsertRowid))!;
  const e = getEmpresaById(u.empresa_id);
  return {
    id: u.id,
    empresa_id: u.empresa_id,
    login: u.login,
    nome: u.nome,
    role: u.role,
    ativo: u.ativo,
    created_at: u.created_at,
    empresa_nome: e?.nome,
  };
}

export function updateUsuario(
  id: number,
  input: { nome?: string; empresa_id?: number; role?: "admin" | "user"; ativo?: boolean; password?: string }
): UsuarioPublico | null {
  const cur = getUsuarioById(id);
  if (!cur) return null;
  getDb()
    .prepare(`UPDATE usuarios SET nome = ?, empresa_id = ?, role = ?, ativo = ?, password_hash = ? WHERE id = ?`)
    .run(
      input.nome?.trim() || cur.nome,
      input.empresa_id !== undefined ? Number(input.empresa_id) : cur.empresa_id,
      input.role ?? cur.role,
      input.ativo !== undefined ? (input.ativo ? 1 : 0) : cur.ativo ? 1 : 0,
      input.password && input.password.trim() ? hashPassword(input.password) : cur.password_hash,
      id
    );
  const u = getUsuarioById(id)!;
  const e = getEmpresaById(u.empresa_id);
  return {
    id: u.id,
    empresa_id: u.empresa_id,
    login: u.login,
    nome: u.nome,
    role: u.role,
    ativo: u.ativo,
    created_at: u.created_at,
    empresa_nome: e?.nome,
  };
}

export function logAuditEvent(input: {
  empresa_id?: number | null;
  user_id?: number | null;
  user_login?: string;
  evento: "query" | "security_block" | "login_ok" | "login_fail" | "rate_limit" | "reindex";
  detalhe: string;
  duracao_ms?: number;
}) {
  try {
    const safe = input.detalhe.replace(/\s+/g, " ").slice(0, 240);
    getDb()
      .prepare(
        `INSERT INTO audit_logs (empresa_id, user_id, user_login, evento, detalhe, duracao_ms)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.empresa_id ?? null,
        input.user_id ?? null,
        (input.user_login ?? "").slice(0, 80),
        input.evento,
        safe,
        Math.max(0, Math.round(input.duracao_ms ?? 0))
      );
  } catch {
    // Auditoria nunca deve derrubar a operação principal
  }
}

export function listAuditLogs(limit = 150): AuditEvent[] {
  const safeLimit = Math.min(Math.max(limit, 1), 500);
  const rows = getDb()
    .prepare(
      `SELECT a.id, a.empresa_id, IFNULL(e.nome, '—') AS empresa_nome,
              a.user_id, a.user_login, a.evento, a.detalhe, a.duracao_ms, a.created_at
       FROM audit_logs a
       LEFT JOIN empresas e ON e.id = a.empresa_id
       ORDER BY a.id DESC
       LIMIT ?`
    )
    .all(safeLimit) as unknown as AuditEvent[];
  return rows.map((r) => ({
    id: Number(r.id),
    empresa_id: r.empresa_id === null ? null : Number(r.empresa_id),
    empresa_nome: String(r.empresa_nome ?? "—"),
    user_id: r.user_id === null ? null : Number(r.user_id),
    user_login: String(r.user_login ?? ""),
    evento: String(r.evento ?? ""),
    detalhe: String(r.detalhe ?? ""),
    duracao_ms: Number(r.duracao_ms ?? 0),
    created_at: String(r.created_at ?? ""),
  }));
}

export function getAuditMetrics(): EmpresaMetrics[] {
  const rows = getDb()
    .prepare(
      `SELECT e.id AS empresa_id,
              e.nome AS empresa_nome,
              SUM(CASE WHEN a.evento = 'query' THEN 1 ELSE 0 END) AS total_queries,
              SUM(CASE WHEN a.evento = 'security_block' THEN 1 ELSE 0 END) AS security_blocks,
              SUM(CASE WHEN a.evento = 'rate_limit' THEN 1 ELSE 0 END) AS rate_limits,
              SUM(CASE WHEN a.evento = 'login_ok' THEN 1 ELSE 0 END) AS login_ok,
              SUM(CASE WHEN a.evento = 'login_fail' THEN 1 ELSE 0 END) AS login_fail,
              AVG(CASE WHEN a.evento = 'query' AND a.duracao_ms > 0 THEN a.duracao_ms ELSE NULL END) AS avg_duracao_ms
       FROM empresas e
       LEFT JOIN audit_logs a ON a.empresa_id = e.id
       GROUP BY e.id, e.nome
       ORDER BY e.id ASC`
    )
    .all() as unknown as Record<string, unknown>[];
  return rows.map((r) => ({
    empresa_id: Number(r.empresa_id),
    empresa_nome: String(r.empresa_nome ?? ""),
    total_queries: Number(r.total_queries ?? 0),
    security_blocks: Number(r.security_blocks ?? 0),
    rate_limits: Number(r.rate_limits ?? 0),
    login_ok: Number(r.login_ok ?? 0),
    login_fail: Number(r.login_fail ?? 0),
    avg_duracao_ms: Math.round(Number(r.avg_duracao_ms ?? 0)),
  }));
}

function mapFiscalKb(r: Record<string, unknown>): FiscalKbItem {
  return {
    id: Number(r.id),
    codigo: String(r.codigo ?? ""),
    titulo: String(r.titulo ?? ""),
    categoria: String(r.categoria ?? "Personalizado"),
    causa: String(r.causa ?? ""),
    permitidos: String(r.permitidos ?? ""),
    solucao: String(r.solucao ?? ""),
    palavras_chave: String(r.palavras_chave ?? ""),
    ativo: Boolean(r.ativo),
    updated_at: String(r.updated_at ?? ""),
  };
}

export function listFiscalKb(onlyActive = false): FiscalKbItem[] {
  const sql = onlyActive
    ? "SELECT * FROM fiscal_kb WHERE ativo = 1 ORDER BY id DESC"
    : "SELECT * FROM fiscal_kb ORDER BY id DESC";
  const rows = getDb().prepare(sql).all() as unknown as Record<string, unknown>[];
  return rows.map(mapFiscalKb);
}

export function createFiscalKb(input: {
  codigo?: string;
  titulo: string;
  categoria?: string;
  causa: string;
  permitidos?: string;
  solucao: string;
  palavras_chave?: string;
}): FiscalKbItem {
  const res = getDb()
    .prepare(
      `INSERT INTO fiscal_kb (codigo, titulo, categoria, causa, permitidos, solucao, palavras_chave, ativo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      (input.codigo ?? "").trim().slice(0, 20),
      input.titulo.trim().slice(0, 180),
      (input.categoria ?? "Personalizado").trim().slice(0, 40),
      input.causa.trim().slice(0, 1500),
      (input.permitidos ?? "").trim().slice(0, 500),
      input.solucao.trim().slice(0, 3000),
      (input.palavras_chave ?? "").trim().slice(0, 500)
    );
  const row = getDb()
    .prepare("SELECT * FROM fiscal_kb WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as unknown as Record<string, unknown>;
  return mapFiscalKb(row);
}

export function updateFiscalKb(
  id: number,
  input: {
    codigo?: string;
    titulo?: string;
    categoria?: string;
    causa?: string;
    permitidos?: string;
    solucao?: string;
    palavras_chave?: string;
    ativo?: boolean;
  }
): FiscalKbItem | null {
  const curRow = getDb()
    .prepare("SELECT * FROM fiscal_kb WHERE id = ?")
    .get(id) as unknown as Record<string, unknown> | undefined;
  if (!curRow) return null;
  const cur = mapFiscalKb(curRow);
  getDb()
    .prepare(
      `UPDATE fiscal_kb
       SET codigo = ?, titulo = ?, categoria = ?, causa = ?, permitidos = ?, solucao = ?, palavras_chave = ?, ativo = ?, updated_at = datetime('now')
       WHERE id = ?`
    )
    .run(
      input.codigo !== undefined ? input.codigo.trim().slice(0, 20) : cur.codigo,
      input.titulo !== undefined ? input.titulo.trim().slice(0, 180) : cur.titulo,
      input.categoria !== undefined ? input.categoria.trim().slice(0, 40) : cur.categoria,
      input.causa !== undefined ? input.causa.trim().slice(0, 1500) : cur.causa,
      input.permitidos !== undefined ? input.permitidos.trim().slice(0, 500) : cur.permitidos,
      input.solucao !== undefined ? input.solucao.trim().slice(0, 3000) : cur.solucao,
      input.palavras_chave !== undefined ? input.palavras_chave.trim().slice(0, 500) : cur.palavras_chave,
      input.ativo !== undefined ? (input.ativo ? 1 : 0) : cur.ativo ? 1 : 0,
      id
    );
  const next = getDb()
    .prepare("SELECT * FROM fiscal_kb WHERE id = ?")
    .get(id) as unknown as Record<string, unknown>;
  return mapFiscalKb(next);
}

export function deleteFiscalKb(id: number): boolean {
  const res = getDb().prepare("DELETE FROM fiscal_kb WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}
