import { NextResponse } from "next/server";
import { findUsuarioByLogin, getEmpresaById, logAuditEvent } from "@/lib/control-db";
import { verifyPassword } from "@/lib/crypto";
import { createSessionCookie } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { login?: string; password?: string };
    const login = (body.login ?? "").trim();
    const password = body.password ?? "";
    if (!login || !password) {
      return NextResponse.json({ error: "Informe login e senha." }, { status: 400 });
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit(`login:${ip}:${login.toLowerCase()}`, 10, 5 * 60 * 1000);
    if (!rl.allowed) {
      logAuditEvent({
        user_login: login,
        evento: "rate_limit",
        detalhe: `Muitas tentativas de login (${ip}). Aguarde ${rl.retryAfterSec}s.`,
      });
      return NextResponse.json(
        { error: `Muitas tentativas de acesso. Aguarde ${rl.retryAfterSec} segundos.` },
        { status: 429 }
      );
    }

    const user = findUsuarioByLogin(login);
    if (!user || !verifyPassword(password, user.password_hash)) {
      logAuditEvent({
        user_login: login,
        evento: "login_fail",
        detalhe: `Credenciais inválidas (${ip}).`,
      });
      return NextResponse.json({ error: "Login ou senha inválidos." }, { status: 401 });
    }
    if (!user.ativo) {
      logAuditEvent({
        empresa_id: user.empresa_id,
        user_id: user.id,
        user_login: user.login,
        evento: "login_fail",
        detalhe: "Usuário desativado.",
      });
      return NextResponse.json({ error: "Usuário desativado. Contate o administrador." }, { status: 403 });
    }

    const empresa = getEmpresaById(user.empresa_id);
    if (!empresa || (!empresa.ativa && user.role !== "admin")) {
      return NextResponse.json({ error: "Empresa inativa. Contate o suporte." }, { status: 403 });
    }

    await createSessionCookie(user.id, empresa.id);
    logAuditEvent({
      empresa_id: empresa.id,
      user_id: user.id,
      user_login: user.login,
      evento: "login_ok",
      detalhe: `Login efetuado (${ip}).`,
    });
    return NextResponse.json({
      ok: true,
      user: { id: user.id, login: user.login, nome: user.nome, role: user.role },
      empresa: { id: empresa.id, nome: empresa.nome },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Erro ao autenticar." },
      { status: 500 }
    );
  }
}
