import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createUsuario, listUsuarios, updateUsuario } from "@/lib/control-db";

async function checkAdmin() {
  const s = await getSession();
  if (!s) return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  if (s.user.role !== "admin") return { error: NextResponse.json({ error: "Acesso restrito." }, { status: 403 }) };
  return { session: s };
}

export async function GET() {
  const { error } = await checkAdmin();
  if (error) return error;
  return NextResponse.json({ usuarios: listUsuarios() });
}

export async function POST(req: Request) {
  const { error } = await checkAdmin();
  if (error) return error;
  try {
    const b = (await req.json()) as {
      empresa_id?: number;
      login?: string;
      nome?: string;
      password?: string;
      role?: "admin" | "user";
    };
    if (!b.empresa_id || !b.login?.trim() || !b.nome?.trim() || !b.password) {
      return NextResponse.json({ error: "Preencha empresa, login, nome e senha." }, { status: 400 });
    }
    const created = createUsuario({
      empresa_id: Number(b.empresa_id),
      login: b.login,
      nome: b.nome,
      password: b.password,
      role: b.role === "admin" ? "admin" : "user",
    });
    return NextResponse.json({ usuario: created }, { status: 201 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro ao criar usuário.";
    const friendly = /UNIQUE/i.test(msg) ? "Já existe um usuário com esse login." : msg;
    return NextResponse.json({ error: friendly }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const { error } = await checkAdmin();
  if (error) return error;
  try {
    const b = (await req.json()) as {
      id?: number;
      nome?: string;
      empresa_id?: number;
      role?: "admin" | "user";
      ativo?: boolean;
      password?: string;
    };
    if (!b.id) return NextResponse.json({ error: "Informe o ID do usuário." }, { status: 400 });
    const updated = updateUsuario(Number(b.id), b);
    if (!updated) return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
    return NextResponse.json({ usuario: updated });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao atualizar usuário." }, { status: 400 });
  }
}
