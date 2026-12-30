import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listAuditLogs } from "@/lib/control-db";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (s.user.role !== "admin") {
    return NextResponse.json({ error: "Acesso restrito ao administrador." }, { status: 403 });
  }
  return NextResponse.json({ logs: listAuditLogs(150) });
}
