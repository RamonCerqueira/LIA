"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sparkles,
  LayoutDashboard,
  BarChart3,
  Users,
  ShieldCheck,
  ChevronRight,
  Plus,
  MessageSquare,
  Trash2,
  Settings,
  Shield,
  LogOut,
  Building2,
} from "lucide-react";
import {
  loadConversations,
  deleteConversation,
  subscribeConversations,
  emitSelectConversation,
  type Conversation,
} from "@/lib/conversations";
import type { ClientSession } from "@/lib/auth";

const pages: Record<string, string> = {
  "/": "Lia · Assistente",
  "/painel": "Visão Geral",
  "/dre": "DRE",
  "/clientes": "Carteira de Clientes",
  "/configuracoes": "Configurações de IA",
  "/admin": "Administração",
};

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [session, setSession] = useState<ClientSession | null>(null);

  useEffect(() => {
    if (path === "/login") return;
    const sync = () => setConvs(loadConversations());
    sync();
    return subscribeConversations(sync);
  }, [path]);

  useEffect(() => {
    if (path === "/login") return;
    let alive = true;
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (alive && data?.authenticated) setSession(data as ClientSession);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [path]);

  // Tela de login ocupa 100% sem sidebar/topbar
  if (path === "/login") {
    return <>{children}</>;
  }

  const startNew = () => {
    setActiveId(null);
    if (path !== "/") router.push("/");
    emitSelectConversation(null);
  };

  const openConv = (id: string) => {
    setActiveId(id);
    if (path !== "/") {
      router.push("/");
      setTimeout(() => emitSelectConversation(id), 50);
    } else {
      emitSelectConversation(id);
    }
  };

  const removeConv = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    deleteConversation(id);
    if (activeId === id) {
      setActiveId(null);
      emitSelectConversation(null);
    }
  };

  const switchEmpresa = async (empresaId: number) => {
    await fetch("/api/auth/switch-empresa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ empresaId }),
    });
    window.location.reload();
  };

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const navItem = (href: string, label: string, Icon: typeof BarChart3) => {
    const active = path === href;
    return (
      <Link
        href={href}
        className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all ${
          active
            ? "bg-white/[0.10] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
            : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
        }`}
      >
        <Icon
          size={16}
          strokeWidth={1.85}
          className={active ? "text-blue-400" : "text-slate-500 transition-colors group-hover:text-slate-300"}
        />
        <span>{label}</span>
      </Link>
    );
  };

  const empresaNome = session?.empresa.nome ?? "Carregando…";
  const userNome = session?.user.nome ?? "";
  const initials = (userNome || empresaNome)
    .split(" ")
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="grid h-screen grid-cols-1 md:grid-cols-[268px_1fr]">
      {/* Sidebar Obsidian Executive */}
      <aside className="hidden h-screen flex-col border-r border-white/[0.06] bg-obsidian px-3.5 py-4 text-slate-300 md:flex">
        {/* Brand */}
        <div className="mb-3.5 flex items-center gap-3 px-2 pt-0.5">
          <img
            src="/brand/lia-icon.png"
            alt="Lia · Soft Line IA"
            width={36}
            height={36}
            style={{ width: 36, height: 36 }}
            className="shrink-0 rounded-xl object-cover ring-1 ring-white/15 shadow-[0_0_20px_-4px_rgba(0,200,255,0.45)]"
          />
          <div className="min-w-0 leading-tight">
            <div className="font-display text-[15px] font-semibold tracking-tight text-white">Lia</div>
            <div className="truncate text-[11px] font-medium text-blue-300/80">Soft Line IA · Enterprise</div>
          </div>
        </div>

        {/* Seletor de empresa (Admin alterna entre empresas; Cliente vê apenas a sua) */}
        {session && (
          <div className="mb-3.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-2">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <Building2 size={11} className="text-blue-400" />
              {session.user.role === "admin" ? "Empresa em visualização" : "Sua empresa"}
            </div>
            {session.user.role === "admin" && session.empresasDisponiveis.length > 1 ? (
              <select
                value={session.empresa.id}
                onChange={(e) => switchEmpresa(Number(e.target.value))}
                className="w-full cursor-pointer rounded-lg border-0 bg-obsidian-2 px-2 py-1 text-[12.5px] font-medium text-white outline-none"
              >
                {session.empresasDisponiveis.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome} {!e.ativa ? "(Inativa)" : ""}
                  </option>
                ))}
              </select>
            ) : (
              <div className="truncate px-1 text-[12.5px] font-semibold text-white">{empresaNome}</div>
            )}
          </div>
        )}

        {/* Botão Nova Conversa estilo ChatGPT */}
        <button
          onClick={startNew}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.10] bg-white/[0.05] px-3 py-2 text-[13px] font-medium text-white transition hover:border-white/[0.18] hover:bg-white/[0.09] active:scale-[0.99]"
        >
          <Plus size={15} strokeWidth={2.2} className="text-blue-400" />
          Nova conversa
        </button>

        {/* Navegação */}
        <div className="mb-1 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
          Workspace
        </div>
        <nav className="flex flex-col gap-0.5">
          {navItem("/", "Pergunte à Lia", Sparkles)}
          {navItem("/painel", "Visão Geral", LayoutDashboard)}
          {navItem("/dre", "DRE Financeiro", BarChart3)}
          {navItem("/clientes", "Carteira de Clientes", Users)}
          {navItem("/configuracoes", "Minha IA (Token)", Settings)}
          {session?.user.role === "admin" && navItem("/admin", "Administração", Shield)}
        </nav>

        {/* Histórico de conversas */}
        <div className="mb-1.5 mt-5 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
          Conversas recentes
        </div>
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pr-0.5">
          {convs.length === 0 ? (
            <p className="px-3 py-1.5 text-xs text-slate-600">Nenhuma conversa salva ainda.</p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {convs.map((c) => {
                const isSel = path === "/" && activeId === c.id;
                return (
                  <div
                    key={c.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openConv(c.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") openConv(c.id);
                    }}
                    className={`group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-[12.5px] transition ${
                      isSel
                        ? "bg-white/[0.09] font-medium text-white"
                        : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                    }`}
                  >
                    <MessageSquare size={13} className="shrink-0 text-slate-600" />
                    <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    <button
                      type="button"
                      onClick={(e) => removeConv(e, c.id)}
                      aria-label="Excluir conversa"
                      className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-red-400 group-hover:opacity-100"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer usuário + Sair */}
        <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
          <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-800 text-xs font-semibold text-blue-300 ring-1 ring-white/10">
            {initials || "US"}
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[12.5px] font-medium text-white">{userNome || "Usuário"}</div>
            <div className="truncate text-[11px] text-slate-500">
              {session?.user.role === "admin" ? "Administrador" : "Acesso cliente"}
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sair"
            aria-label="Sair"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut size={14} />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="tile-bg flex h-screen min-w-0 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#1f2c44] bg-[#0e1624]/95 px-6 backdrop-blur-md">
          <div className="flex items-center gap-2 text-[13px] text-[#8fa2be]">
            <span className="font-medium text-[#8fa2be]">{empresaNome}</span>
            <ChevronRight size={14} className="text-[#4c607e]" />
            <span className="font-semibold text-[#e5edf8]">{pages[path] ?? "Assistente"}</span>
          </div>
          <div className="flex items-center gap-2.5">
            {path === "/" && (
              <button
                onClick={startNew}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1.5 text-xs font-medium text-[#e5edf8] transition hover:bg-[#1d2d4a] md:hidden"
              >
                <Plus size={13} /> Nova conversa
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-[#0c2a24] px-3 py-1 text-[11.5px] font-semibold text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              <ShieldCheck size={13} className="text-emerald-400" />
              Somente leitura
            </span>
          </div>
        </header>

        <main className={`min-h-0 flex-1 ${path === "/" ? "overflow-hidden" : "no-scrollbar overflow-auto p-6 lg:p-8"}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
