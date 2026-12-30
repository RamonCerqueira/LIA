import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { toEmpresaPublica, updateEmpresaAI } from "@/lib/control-db";

export async function GET() {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  return NextResponse.json({ empresa: toEmpresaPublica(s.empresa) });
}

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const b = (await req.json()) as {
    ai_provider?: string;
    ai_model?: string;
    ai_base_url?: string;
    ai_api_key?: string;
    clear_key?: boolean;
  };

  const provider = (b.ai_provider || "google").toLowerCase().trim();

  // Segurança SSRF: apenas administrador pode apontar URLs customizadas/locais
  if (provider === "local" && s.user.role !== "admin") {
    return NextResponse.json(
      { error: "Apenas administradores podem configurar servidor de IA local." },
      { status: 403 }
    );
  }

  let baseUrl = b.ai_base_url !== undefined ? b.ai_base_url.trim().replace(/\/+$/, "") : s.empresa.ai_base_url;
  if (provider === "local") {
    if (!baseUrl) {
      return NextResponse.json({ error: "Informe a URL base do servidor local (ex: http://localhost:11434/v1)." }, { status: 400 });
    }
    try {
      const u = new URL(baseUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        return NextResponse.json({ error: "A URL base deve usar http:// ou https://." }, { status: 400 });
      }
      baseUrl = u.toString().replace(/\/+$/, "");
    } catch {
      return NextResponse.json({ error: "URL base inválida." }, { status: 400 });
    }
    if (!b.ai_model?.trim()) {
      return NextResponse.json({ error: "Informe o nome do modelo (ex: lumi-4b ou ceia-research/lumi-4b)." }, { status: 400 });
    }
  }

  const updated = updateEmpresaAI(s.empresa.id, {
    ai_provider: provider,
    ai_model: b.ai_model || "",
    ai_base_url: provider === "local" ? baseUrl : "",
    ai_api_key: b.ai_api_key,
    clear_key: Boolean(b.clear_key),
  });
  if (!updated) return NextResponse.json({ error: "Empresa não encontrada." }, { status: 404 });
  return NextResponse.json({ ok: true, empresa: toEmpresaPublica(updated) });
}
