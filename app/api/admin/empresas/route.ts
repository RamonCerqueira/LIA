import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createEmpresa, listEmpresas, toEmpresaPublica, updateEmpresa } from "@/lib/control-db";
import { invalidateEmpresaPool } from "@/lib/db";

async function checkAdmin() {
  const s = await getSession();
  if (!s) return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  if (s.user.role !== "admin") return { error: NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 }) };
  return { session: s };
}

export async function GET() {
  const { error } = await checkAdmin();
  if (error) return error;
  return NextResponse.json({ empresas: listEmpresas().map(toEmpresaPublica) });
}

export async function POST(req: Request) {
  const { error } = await checkAdmin();
  if (error) return error;
  try {
    const b = (await req.json()) as {
      nome?: string;
      cnpj?: string;
      db_server?: string;
      db_port?: number;
      db_name?: string;
      db_user?: string;
      db_password?: string;
      ai_notes?: string;
    };
    if (!b.nome?.trim() || !b.db_server?.trim() || !b.db_name?.trim() || !b.db_user?.trim()) {
      return NextResponse.json({ error: "Preencha nome, servidor, banco e usuário SQL." }, { status: 400 });
    }
    const created = createEmpresa({
      nome: b.nome,
      cnpj: b.cnpj,
      db_server: b.db_server,
      db_port: Number(b.db_port) || 1433,
      db_name: b.db_name,
      db_user: b.db_user,
      db_password: b.db_password ?? "",
    });
    return NextResponse.json({ empresa: toEmpresaPublica(created) }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao criar empresa." }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const { error } = await checkAdmin();
  if (error) return error;
  try {
    const b = (await req.json()) as {
      id?: number;
      nome?: string;
      cnpj?: string;
      ativa?: boolean;
      db_server?: string;
      db_port?: number;
      db_name?: string;
      db_user?: string;
      db_password?: string;
      ai_notes?: string;
    };
    if (!b.id) return NextResponse.json({ error: "Informe o ID da empresa." }, { status: 400 });
    const updated = updateEmpresa(Number(b.id), b);
    if (!updated) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
    await invalidateEmpresaPool(updated.id);
    return NextResponse.json({ empresa: toEmpresaPublica(updated) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao atualizar empresa." }, { status: 400 });
  }
}
