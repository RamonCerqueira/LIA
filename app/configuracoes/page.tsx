import { Suspense } from "react";
import { connection } from "next/server";
import { requireSession } from "@/lib/auth";
import { toEmpresaPublica } from "@/lib/control-db";
import { AiConfigClient } from "@/components/AiConfigClient";
import { PageHead } from "@/components/ui";

export default function ConfiguracoesPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando configurações…</p>}>
      <ConfigContent />
    </Suspense>
  );
}

async function ConfigContent() {
  await connection();
  const session = await requireSession();
  return (
    <>
      <PageHead
        title="Configurações de IA"
        sub="Conecte o token da sua IA (Gemini, OpenAI ou Anthropic) ou, para administradores, um servidor local como Lumi-4B via Ollama/vLLM"
      />
      <AiConfigClient
        initial={toEmpresaPublica(session.empresa)}
        isAdmin={session.user.role === "admin"}
      />
    </>
  );
}
