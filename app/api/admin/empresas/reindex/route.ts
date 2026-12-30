import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getEmpresaById } from "@/lib/control-db";
import { buildSchemaIndex } from "@/lib/schema-indexer";

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (s.user.role !== "admin") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }

  try {
    const b = (await req.json().catch(() => ({}))) as { empresaId?: number };
    const id = Number(b.empresaId || s.empresa.id);
    const emp = getEmpresaById(id);
    if (!emp) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });

    const index = await buildSchemaIndex(emp);
    return NextResponse.json({
      ok: true,
      empresa_id: index.empresa_id,
      database: index.database,
      total_tables: index.total_tables,
      total_tables_with_data: index.total_tables_with_data,
      updated_at: index.updated_at,
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Erro ao indexar banco." },
      { status: 500 }
    );
  }
}
