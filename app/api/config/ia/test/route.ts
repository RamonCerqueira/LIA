import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  if (s.user.role !== "admin") {
    return NextResponse.json({ error: "Apenas administradores podem testar endpoints locais." }, { status: 403 });
  }

  const b = (await req.json()) as {
    ai_base_url?: string;
    ai_api_key?: string;
  };

  const rawUrl = (b.ai_base_url ?? s.empresa.ai_base_url ?? "").trim().replace(/\/+$/, "");
  if (!rawUrl) {
    return NextResponse.json({ ok: false, error: "Informe a URL base do servidor local." }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return NextResponse.json({ ok: false, error: "Use http:// ou https://." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ ok: false, error: "URL base inválida." }, { status: 400 });
  }

  const apiKey = b.ai_api_key?.trim() || s.empresa.ai_api_key || "";
  const modelsUrl = `${parsed.toString().replace(/\/+$/, "")}/models`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(modelsUrl, {
      method: "GET",
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: `Servidor respondeu com HTTP ${res.status} em ${modelsUrl}.` },
        { status: 400 }
      );
    }

    const data = (await res.json()) as { data?: { id?: string }[] };
    const models = Array.isArray(data?.data)
      ? data.data.map((m) => m.id).filter((id): id is string => Boolean(id))
      : [];

    return NextResponse.json({ ok: true, endpoint: modelsUrl, models });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json(
      { ok: false, error: `Não foi possível conectar em ${modelsUrl}: ${msg}` },
      { status: 400 }
    );
  }
}
