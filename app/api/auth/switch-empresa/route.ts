import { NextResponse } from "next/server";
import { createSessionCookie, getSession } from "@/lib/auth";
import { getEmpresaById } from "@/lib/control-db";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (session.user.role !== "admin") {
    return NextResponse.json({ error: "Apenas administradores podem trocar de empresa." }, { status: 403 });
  }
  const body = (await req.json()) as { empresaId?: number };
  const emp = getEmpresaById(Number(body.empresaId));
  if (!emp) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });

  await createSessionCookie(session.user.id, emp.id);
  return NextResponse.json({ ok: true, empresa: { id: emp.id, nome: emp.nome } });
}
