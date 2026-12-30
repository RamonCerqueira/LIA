import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createFiscalKb, deleteFiscalKb, listFiscalKb, updateFiscalKb } from "@/lib/control-db";

async function checkAdmin() {
  const s = await getSession();
  if (!s) return { error: NextResponse.json({ error: "Não autenticado." }, { status: 401 }) };
  if (s.user.role !== "admin") {
    return { error: NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 }) };
  }
  return { session: s };
}

export async function GET() {
  const { error } = await checkAdmin();
  if (error) return error;
  return NextResponse.json({ items: listFiscalKb(false) });
}

export async function POST(req: Request) {
  const { error } = await checkAdmin();
  if (error) return error;
  try {
    const b = (await req.json()) as {
      codigo?: string;
      titulo?: string;
      categoria?: string;
      causa?: string;
      permitidos?: string;
      solucao?: string;
      palavras_chave?: string;
    };
    if (!b.titulo?.trim() || !b.causa?.trim() || !b.solucao?.trim()) {
      return NextResponse.json({ error: "Preencha título, causa e solução." }, { status: 400 });
    }
    const item = createFiscalKb({
      codigo: b.codigo,
      titulo: b.titulo,
      categoria: b.categoria,
      causa: b.causa,
      permitidos: b.permitidos,
      solucao: b.solucao,
      palavras_chave: b.palavras_chave,
    });
    return NextResponse.json({ item }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao salvar regra fiscal." }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  const { error } = await checkAdmin();
  if (error) return error;
  try {
    const b = (await req.json()) as {
      id?: number;
      codigo?: string;
      titulo?: string;
      categoria?: string;
      causa?: string;
      permitidos?: string;
      solucao?: string;
      palavras_chave?: string;
      ativo?: boolean;
    };
    if (!b.id) return NextResponse.json({ error: "Informe o ID da regra." }, { status: 400 });
    const item = updateFiscalKb(Number(b.id), b);
    if (!item) return NextResponse.json({ error: "Regra não encontrada." }, { status: 404 });
    return NextResponse.json({ item });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro ao atualizar regra." }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const { error } = await checkAdmin();
  if (error) return error;
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "Informe o ID da regra." }, { status: 400 });
  const ok = deleteFiscalKb(id);
  if (!ok) return NextResponse.json({ error: "Regra não encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
