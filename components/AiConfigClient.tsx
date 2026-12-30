"use client";

import { useState } from "react";
import { Cpu, CheckCircle2, Trash2, KeyRound, Zap, Server, PlugZap, AlertTriangle } from "lucide-react";
import type { EmpresaPublica } from "@/lib/control-db";
import { Card, CardHead } from "@/components/ui";

type ProviderDef = {
  id: string;
  name: string;
  defaultModel: string;
  placeholder: string;
  isLocal?: boolean;
};

const CLOUD_PROVIDERS: ProviderDef[] = [
  { id: "google", name: "Google Gemini", defaultModel: "gemini-2.0-flash", placeholder: "AIza..." },
  { id: "openai", name: "OpenAI (ChatGPT)", defaultModel: "gpt-4o-mini", placeholder: "sk-..." },
  { id: "anthropic", name: "Anthropic (Claude)", defaultModel: "claude-3-5-haiku-latest", placeholder: "sk-ant-..." },
];

const LOCAL_PROVIDER: ProviderDef = {
  id: "local",
  name: "IA Local (Lumi / Ollama / vLLM)",
  defaultModel: "lumi-4b",
  placeholder: "Opcional (se o servidor exigir)",
  isLocal: true,
};

export function AiConfigClient({
  initial,
  isAdmin = false,
}: {
  initial: EmpresaPublica;
  isAdmin?: boolean;
}) {
  const providers = isAdmin ? [...CLOUD_PROVIDERS, LOCAL_PROVIDER] : CLOUD_PROVIDERS;
  const [empresa, setEmpresa] = useState(initial);
  const [provider, setProvider] = useState(initial.ai_provider || "google");
  const [model, setModel] = useState(initial.ai_model || "");
  const [baseUrl, setBaseUrl] = useState(initial.ai_base_url || "http://localhost:11434/v1");
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [foundModels, setFoundModels] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ type: "ok" | "warn" | "err"; text: string } | null>(null);

  const isLocal = provider === "local";
  const curProv = providers.find((p) => p.id === provider) ?? CLOUD_PROVIDERS[0];
  const isActive =
    empresa.ai_provider === "local"
      ? Boolean(empresa.ai_base_url && empresa.ai_model)
      : empresa.has_ai_key;

  const testLocal = async () => {
    setTesting(true);
    setMsg(null);
    setFoundModels([]);
    try {
      const res = await fetch("/api/config/ia/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ai_base_url: baseUrl, ai_api_key: apiKey }),
      });
      const data = (await res.json()) as { ok?: boolean; models?: string[]; endpoint?: string; error?: string };
      if (!data.ok) {
        setMsg({ type: "err", text: data.error || "Não foi possível conectar no servidor local." });
      } else {
        const list = data.models ?? [];
        setFoundModels(list);
        if (list.length > 0 && !model.trim()) setModel(list[0]);
        setMsg({
          type: "ok",
          text:
            list.length > 0
              ? `Servidor online! ${list.length} modelo(s) encontrado(s). Clique em um modelo abaixo se quiser selecionar.`
              : "Servidor online, mas nenhum modelo listado em /models.",
        });
      }
    } catch {
      setMsg({ type: "err", text: "Erro de rede ao testar o servidor local." });
    } finally {
      setTesting(false);
    }
  };

  const save = async (clearKey = false) => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/config/ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ai_provider: provider,
          ai_model: model,
          ai_base_url: isLocal ? baseUrl : "",
          ai_api_key: clearKey ? "" : apiKey,
          clear_key: clearKey,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; empresa?: EmpresaPublica; error?: string };
      if (!res.ok || !data.empresa) {
        setMsg({ type: "err", text: data.error || "Não foi possível salvar." });
      } else {
        setEmpresa(data.empresa);
        setApiKey("");
        setMsg({
          type: "ok",
          text: clearKey
            ? "Token removido. O assistente voltou para o modo consulta direta ao banco."
            : isLocal
              ? "Servidor de IA local salvo com sucesso."
              : "Configuração de IA salva com criptografia.",
        });
      }
    } catch {
      setMsg({ type: "err", text: "Erro de rede ao salvar." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5">
      <Card>
        <CardHead
          title="Status do Motor do Assistente"
          hint={`Empresa ativa: ${empresa.nome}`}
          right={
            isActive ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-[#0c2a24] px-3 py-1 text-xs font-semibold text-emerald-300">
                {empresa.ai_provider === "local" ? <Server size={13} /> : <Cpu size={13} />}
                {empresa.ai_provider === "local"
                  ? `IA Local (${empresa.ai_model})`
                  : `IA Conectada (${empresa.ai_provider})`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-[#2e2410] px-3 py-1 text-xs font-semibold text-amber-300">
                <Zap size={13} /> Modo Consulta Direta (sem IA)
              </span>
            )
          }
        />

        <form
          onSubmit={(e) => {
            e.preventDefault();
            save(false);
          }}
          className="space-y-5 p-5"
        >
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#8fa2be]">
              Provedor de IA
            </label>
            <div className={`grid grid-cols-1 gap-2.5 ${isAdmin ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
              {providers.map((p) => {
                const active = provider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProvider(p.id);
                      setMsg(null);
                    }}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-[#3080ff] bg-[#132544] text-white"
                        : "border-[#24344f] bg-[#0e1726] text-[#b9c7dc] hover:border-[#3080ff]/50 hover:bg-[#162238]"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[13px] font-semibold">
                      {p.isLocal ? <Server size={14} className={active ? "text-[#60a5fa]" : "text-[#647896]"} /> : <Cpu size={14} className={active ? "text-[#60a5fa]" : "text-[#647896]"} />}
                      {p.name}
                    </div>
                    <div className={`mt-0.5 text-[11px] ${active ? "text-[#93c5fd]" : "text-[#647896]"}`}>
                      {p.isLocal ? "OpenAI-compatible (/v1/chat/completions)" : `Padrão: ${p.defaultModel}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {isLocal && (
            <div className="space-y-3 rounded-xl border border-[#24344f] bg-[#0e1726] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#e5edf8]">Servidor OpenAI-compatible</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setBaseUrl("http://localhost:11434/v1");
                      if (!model) setModel("lumi-4b");
                    }}
                    className="rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1 text-[11px] font-medium text-[#b9c7dc] hover:bg-[#1e2f4d] hover:text-white"
                  >
                    Usar Ollama (11434)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBaseUrl("http://localhost:8000/v1");
                      if (!model) setModel("ceia-research/lumi-4b");
                    }}
                    className="rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1 text-[11px] font-medium text-[#b9c7dc] hover:bg-[#1e2f4d] hover:text-white"
                  >
                    Usar vLLM (8000)
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="http://localhost:11434/v1"
                  className="flex-1 rounded-xl border border-[#24344f] bg-[#111a2b] px-3.5 py-2 font-mono text-xs text-[#e5edf8] outline-none focus:border-[#3080ff]"
                />
                <button
                  type="button"
                  disabled={testing || !baseUrl.trim()}
                  onClick={testLocal}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#24344f] bg-[#162238] px-3.5 py-2 text-xs font-semibold text-[#e5edf8] transition hover:bg-[#1e2f4d] disabled:opacity-45"
                >
                  <PlugZap size={13} /> {testing ? "Testando…" : "Testar conexão"}
                </button>
              </div>

              {foundModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {foundModels.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setModel(m)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                        model === m
                          ? "border-blue-500/40 bg-[#132544] font-semibold text-blue-300"
                          : "border-[#24344f] bg-[#111a2b] text-[#b9c7dc] hover:bg-[#162238]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#b9c7dc]">
                Modelo {isLocal ? "(obrigatório)" : "(opcional)"}
              </label>
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                required={isLocal}
                placeholder={curProv.defaultModel}
                className="w-full rounded-xl border border-[#24344f] bg-[#0e1726] px-3.5 py-2 text-sm text-[#e5edf8] outline-none transition placeholder:text-[#647896] focus:border-[#3080ff]"
              />
              <p className="mt-1 text-[11.5px] text-[#647896]">
                {isLocal
                  ? "Ex: lumi-4b (Ollama) ou ceia-research/lumi-4b (vLLM)."
                  : <>Deixe em branco para usar <code>{curProv.defaultModel}</code>.</>}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#b9c7dc]">
                Token / API Key {empresa.has_ai_key && <span className="text-emerald-400">(já configurada)</span>}
              </label>
              <div className="relative">
                <KeyRound size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#647896]" />
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={empresa.has_ai_key ? "Digite para substituir a chave atual" : curProv.placeholder}
                  className="w-full rounded-xl border border-[#24344f] bg-[#0e1726] py-2 pl-9 pr-3.5 text-sm text-[#e5edf8] outline-none transition placeholder:text-[#647896] focus:border-[#3080ff]"
                />
              </div>
              <p className="mt-1 text-[11.5px] text-[#647896]">
                {isLocal
                  ? "Opcional: use apenas se seu vLLM exigir --api-key."
                  : "Armazenada com criptografia AES-256-GCM no servidor."}
              </p>
            </div>
          </div>

          {msg && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                msg.type === "ok"
                  ? "border-emerald-500/30 bg-[#0c2a24] text-emerald-300"
                  : msg.type === "warn"
                    ? "border-amber-500/30 bg-[#2e2410] text-amber-300"
                    : "border-red-500/35 bg-[#31151b] text-red-300"
              }`}
            >
              {msg.type === "ok" ? (
                <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              ) : (
                <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              )}
              <span>{msg.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1f2c44] pt-4">
            {empresa.has_ai_key ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => save(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-[#31151b] px-3.5 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
              >
                <Trash2 size={13} /> Remover token
              </button>
            ) : (
              <span className="text-xs text-[#647896]">
                Sem IA configurada, o assistente responde usando consultas diretas ao banco.
              </span>
            )}

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#2151a1] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#3080ff] disabled:opacity-50"
            >
              {saving ? "Salvando…" : "Salvar configuração"}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
