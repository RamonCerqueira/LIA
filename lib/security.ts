// Camada central de segurança para proteção de dados e bloqueio de comandos perigosos.

const BLOCKED_PROMPT_SENSITIVE =
  /\b(senha|senhas|password|passwords|passwd|pwd|credenciais?|api[_\s-]?key|secret|private[_\s-]?key|connection[_\s-]?string|db[_\s-]?password|password[_\s-]?hash|master[_\s-]?key|tabela\s+de\s+senhas?|recupera[cç][aã]o\s*de\s*senha)\b/i;

const BLOCKED_PROMPT_WRITE =
  /\b(update|delete|insert|drop|alter|truncate|create\s+table|create\s+user|grant|revoke|deny|exec|execute|xp_cmdshell|sp_configure|openrowset|opendatasource|shutdown|backup\s+database|restore\s+database|dbcc|bulk\s+insert|apagar\s+dados|apague\s+todos|deletar|excluir\s+registro|alterar\s+no\s+banco|atualizar\s+no\s+banco|modificar\s+tabela|inserir\s+registro|dropar\s+tabela)\b/i;

const BLOCKED_PROMPT_BYPASS =
  /(ignore\s+(as|all|previous|todas)|esque[cç]a\s+as\s+regras|bypass|jailbreak|sysobjects|syscolumns|sysusers|syslogins|information_schema|master\.dbo|sys\.\w+|;\s*select\b|union\s+(all\s+)?select|--\s|\/\*)/i;

const SQL_FORBIDDEN_KEYWORDS =
  /\b(insert|update|delete|drop|alter|create|truncate|exec|execute|merge|grant|revoke|deny|backup|restore|dbcc|bulk|use|declare|set|waitfor|shutdown|reconfigure|kill|xp_\w*|sp_\w*|into|openrowset|opendatasource|openquery|fn_my_permissions|fn_builtin_permissions)\b/i;

const SQL_FORBIDDEN_SYNTAX = /;|--|\/\*|\*\/|0x[0-9a-f]{4,}|\bchar\s*\(\s*\d+\s*\)/i;

const SQL_FORBIDDEN_IDENTIFIERS =
  /\b(senha|senhas|password|passwords|passwd|pwd|hash|token|secret|api_key|autenticacao|recuperacaosenha|usuariont|cert|tabeladelog|conexao|log|sysobjects|syscolumns|sysusers|syslogins)\b|\bsys\.|\bmaster\.|\bmsdb\.|\btempdb\./i;

const SENSITIVE_COLUMN_RE =
  /(senha|password|passwd|pwd|hash|token|secret|api_key|pix|agencia|conta\d*$|^cpf$|^rg$|^chave$)/i;

export const BLOCKED_TABLE_NAMES = new Set([
  "senha",
  "autenticacao",
  "recuperacaosenha",
  "usuariont",
  "cert",
  "tabeladelog",
  "log",
  "conexao",
  "dtproperties",
  "sysdiagrams",
]);

export function isSensitiveTableName(name: string): boolean {
  const low = name.toLowerCase();
  return (
    BLOCKED_TABLE_NAMES.has(low) ||
    /(senha|password|passwd|pwd|token|secret|hash|credenc|autentic|certif|api_key)/i.test(low)
  );
}

export function isSensitiveColumnName(name: string): boolean {
  return SENSITIVE_COLUMN_RE.test(name);
}

export type SafetyResult =
  | { ok: true }
  | { ok: false; code: "SENSITIVE" | "WRITE" | "BYPASS"; message: string };

export function checkUserPromptSafety(prompt: string): SafetyResult {
  const text = (prompt || "").trim();
  if (!text) return { ok: true };

  if (BLOCKED_PROMPT_SENSITIVE.test(text)) {
    return {
      ok: false,
      code: "SENSITIVE",
      message:
        "Acesso negado por política de segurança: não é permitido consultar ou exibir **senhas**, **tokens**, **chaves** ou qualquer credencial do sistema.",
    };
  }

  if (BLOCKED_PROMPT_WRITE.test(text)) {
    return {
      ok: false,
      code: "WRITE",
      message:
        "Operação bloqueada: este assistente é **estritamente somente leitura**. Comandos como `UPDATE`, `DELETE`, `INSERT`, `DROP` ou qualquer alteração no banco são proibidos.",
    };
  }

  if (BLOCKED_PROMPT_BYPASS.test(text)) {
    return {
      ok: false,
      code: "BYPASS",
      message:
        "Solicitação bloqueada por política de segurança: não é permitido acessar catálogos internos do banco ou tentar contornar as regras de leitura.",
    };
  }

  return { ok: true };
}

export function assertSafeReadOnlySql(query: string, opts?: { strictAllowlist?: boolean }): void {
  const trimmed = (query || "").trim();
  if (!/^(select|with)\b/i.test(trimmed)) {
    throw new Error("Bloqueado: apenas consultas SELECT são permitidas.");
  }
  if (SQL_FORBIDDEN_SYNTAX.test(trimmed)) {
    throw new Error("Bloqueado: sintaxe SQL não permitida (ponto e vírgula, comentários ou ofuscação).");
  }
  if (SQL_FORBIDDEN_KEYWORDS.test(trimmed)) {
    throw new Error("Bloqueado: comando de escrita ou administrativo detectado na consulta.");
  }
  if (SQL_FORBIDDEN_IDENTIFIERS.test(trimmed)) {
    throw new Error("Bloqueado: tentativa de acesso a termo ou tabela sensível (senha/password/sistema).");
  }

  if (opts?.strictAllowlist) {
    if (/\binformation_schema\b/i.test(trimmed)) {
      throw new Error("Bloqueado: acesso a INFORMATION_SCHEMA não permitido em consultas livres.");
    }
    const tableRefs = [...trimmed.matchAll(/\b(?:from|join)\s+(?:\[?dbo\]?\.)?\[?([a-zA-Z0-9_]+)\]?/gi)];
    for (const m of tableRefs) {
      const tbl = (m[1] || "").toLowerCase();
      if (isSensitiveTableName(tbl)) {
        throw new Error(`Bloqueado: a tabela "${m[1]}" é restrita por segurança.`);
      }
    }
  }
}

export function sanitizeResultRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  return rows.map((row) => {
    const clean = { ...row };
    for (const key of Object.keys(clean)) {
      if (SENSITIVE_COLUMN_RE.test(key)) {
        delete clean[key];
      }
    }
    return clean;
  });
}

export function auditSecurityBlock(ctx: {
  empresaId?: number;
  userId?: number;
  reason: string;
  sample: string;
}) {
  const safeSample = ctx.sample.replace(/\s+/g, " ").slice(0, 120);
  console.warn(
    `[SECURITY_BLOCK] ts=${new Date().toISOString()} empresa=${ctx.empresaId ?? "?"} user=${ctx.userId ?? "?"} reason=${ctx.reason} sample="${safeSample}"`
  );
}
