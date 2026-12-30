import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getEmpresaById } from "@/lib/control-db";
import { testSqlConnection } from "@/lib/db";

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (s.user.role !== "admin") return NextResponse.json({ error: "Acesso restrito." }, { status: 403 });

  const b = (await req.json()) as {
    id?: number;
    db_server?: string;
    db_port?: number;
    db_name?: string;
    db_user?: string;
    db_password?: string;
  };

  let password = b.db_password ?? "";
  if (!password && b.id) {
    password = getEmpresaById(Number(b.id))?.db_password ?? "";
  }

  if (!b.db_server?.trim() || !b.db_name?.trim() || !b.db_user?.trim()) {
    return NextResponse.json({ ok: false, error: "Preencha servidor, banco e usuário." }, { status: 400 });
  }

  const res = await testSqlConnection({
    db_server: b.db_server.trim(),
    db_port: Number(b.db_port) || 1433,
    db_name: b.db_name.trim(),
    db_user: b.db_user.trim(),
    db_password: password,
  });
  return NextResponse.json(res, { status: res.ok ? 200 : 400 });
}
