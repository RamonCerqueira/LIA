import { Suspense } from "react";
import { connection } from "next/server";
import { requireSession } from "@/lib/auth";
import { resolveAIConfig } from "@/lib/model";
import { Chat } from "@/components/Chat";

export default function Home() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-400">Carregando assistente…</div>}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const session = await requireSession();
  const ai = resolveAIConfig(session.empresa);
  return (
    <Chat
      key={`${session.empresa.id}-${ai.provider}-${ai.model}`}
      modoIA={ai.enabled}
      motorLabel={ai.enabled ? (ai.isLocal ? `IA Local · ${ai.label}` : ai.label) : "Consulta direta ao banco"}
    />
  );
}
