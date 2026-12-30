"use client";

import { useState } from "react";
import {
  Building2,
  Users,
  Plus,
  PlugZap,
  CheckCircle2,
  AlertTriangle,
  Pencil,
  Shield,
  RefreshCw,
  ScrollText,
  BarChart3,
  BookOpen,
} from "lucide-react";
import type { AuditEvent, EmpresaMetrics, EmpresaPublica, FiscalKbItem, UsuarioPublico } from "@/lib/control-db";
import { Card, CardHead } from "@/components/ui";
import { FiscalKbTab } from "@/components/FiscalKbTab";

const inputCls =
  "w-full rounded-xl border border-[#24344f] bg-[#0e1726] px-3 py-2 text-[13px] text-[#e5edf8] outline-none transition placeholder:text-[#647896] focus:border-[#3080ff]";

const EVENT_BADGE: Record<string, { label: string; cls: string }> = {
  query: { label: "Consulta", cls: "border-blue-500/30 bg-[#132544] text-blue-300" },
  security_block: { label: "Bloqueio", cls: "border-red-500/35 bg-[#31151b] text-red-300" },
  login_ok: { label: "Login OK", cls: "border-emerald-500/30 bg-[#0c2a24] text-emerald-300" },
  login_fail: { label: "Login Falhou", cls: "border-amber-500/30 bg-[#2e2410] text-amber-300" },
  rate_limit: { label: "Rate Limit", cls: "border-orange-500/30 bg-[#2e1e10] text-orange-300" },
  reindex: { label: "Reindex", cls: "border-indigo-500/30 bg-[#191d3a] text-indigo-300" },
};

export function AdminClient({
  initialEmpresas,
  initialUsuarios,
  initialLogs,
  initialMetrics,
  initialFiscalKb,
}: {
  initialEmpresas: EmpresaPublica[];
  initialUsuarios: UsuarioPublico[];
  initialLogs: AuditEvent[];
  initialMetrics: EmpresaMetrics[];
  initialFiscalKb: FiscalKbItem[];
}) {
  const [tab, setTab] = useState<"empresas" | "usuarios" | "auditoria" | "metricas" | "fiscal">("empresas");
  const [fiscalCount, setFiscalCount] = useState(initialFiscalKb.length);
  const [empresas, setEmpresas] = useState<EmpresaPublica[]>(initialEmpresas);
  const [usuarios, setUsuarios] = useState<UsuarioPublico[]>(initialUsuarios);
  const [logs, setLogs] = useState<AuditEvent[]>(initialLogs);
  const [metrics, setMetrics] = useState<EmpresaMetrics[]>(initialMetrics);
  const [refreshingLogs, setRefreshingLogs] = useState(false);

  // Form Empresa
  const [editEmpId, setEditEmpId] = useState<number | null>(null);
  const [eNome, setENome] = useState("");
  const [eCnpj, setECnpj] = useState("");
  const [eServer, setEServer] = useState("");
  const [ePort, setEPort] = useState("1433");
  const [eDb, setEDb] = useState("");
  const [eUser, setEUser] = useState("");
  const [ePass, setEPass] = useState("");
  const [eNotes, setENotes] = useState("");
  const [eAtiva, setEAtiva] = useState(true);
  const [empBusy, setEmpBusy] = useState(false);
  const [indexingId, setIndexingId] = useState<number | null>(null);
  const [indexMsg, setIndexMsg] = useState("");
  const [empMsg, setEmpMsg] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);

  // Form Usuário
  const [editUserId, setEditUserId] = useState<number | null>(null);
  const [uEmpresa, setUEmpresa] = useState(String(initialEmpresas[0]?.id ?? ""));
  const [uLogin, setULogin] = useState("");
  const [uNome, setUNome] = useState("");
  const [uPass, setUPass] = useState("");
  const [uRole, setURole] = useState<"user" | "admin">("user");
  const [uAtivo, setUAtivo] = useState(true);
  const [userBusy, setUserBusy] = useState(false);
  const [userMsg, setUserMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const refreshLogs = async () => {
    setRefreshingLogs(true);
    try {
      const [auditRes, metricsRes] = await Promise.all([
        fetch("/api/admin/audit"),
        fetch("/api/admin/metrics"),
      ]);
      const data = (await auditRes.json()) as { logs?: AuditEvent[] };
      if (data.logs) setLogs(data.logs);
      const mData = (await metricsRes.json()) as { metrics?: EmpresaMetrics[] };
      if (mData.metrics) setMetrics(mData.metrics);
    } finally {
      setRefreshingLogs(false);
    }
  };

  const reindexEmpresa = async (empresaId: number, nome: string) => {
    setIndexingId(empresaId);
    setIndexMsg("");
    try {
      const res = await fetch("/api/admin/empresas/reindex", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empresaId }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        total_tables?: number;
        total_tables_with_data?: number;
        error?: string;
      };
      if (data.ok) {
        setIndexMsg(
          `Catálogo de "${nome}" indexado: ${data.total_tables} tabelas seguras (${data.total_tables_with_data} com dados).`
        );
      } else {
        setIndexMsg(`Erro ao indexar "${nome}": ${data.error || "falha desconhecida"}`);
      }
    } catch {
      setIndexMsg(`Erro de rede ao indexar "${nome}".`);
    } finally {
      setIndexingId(null);
    }
  };

  const resetEmpForm = () => {
    setEditEmpId(null);
    setENome("");
    setECnpj("");
    setEServer("");
    setEPort("1433");
    setEDb("");
    setEUser("");
    setEPass("");
    setENotes("");
    setEAtiva(true);
    setEmpMsg(null);
  };

  const startEditEmp = (e: EmpresaPublica) => {
    setEditEmpId(e.id);
    setENome(e.nome);
    setECnpj(e.cnpj);
    setEServer(e.db_server);
    setEPort(String(e.db_port));
    setEDb(e.db_name);
    setEUser(e.db_user);
    setEPass("");
    setENotes(e.ai_notes ?? "");
    setEAtiva(e.ativa);
    setEmpMsg(null);
  };

  const testConn = async () => {
    setEmpBusy(true);
    setEmpMsg(null);
    try {
      const res = await fetch("/api/admin/empresas/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editEmpId ?? undefined,
          db_server: eServer,
          db_port: Number(ePort) || 1433,
          db_name: eDb,
          db_user: eUser,
          db_password: ePass,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        database?: string;
        hasWritePerms?: boolean;
        error?: string;
      };
      if (!data.ok) {
        setEmpMsg({ tone: "err", text: `Falha na conexão: ${data.error || "verifique os dados"}` });
      } else if (data.hasWritePerms) {
        setEmpMsg({
          tone: "warn",
          text: `Conectado ao banco "${data.database}". Aviso: este usuário SQL tem escrita — use sql/setup_readonly_user.sql em produção.`,
        });
      } else {
        setEmpMsg({
          tone: "ok",
          text: `Conexão validada no banco "${data.database}" (usuário somente leitura).`,
        });
      }
    } catch {
      setEmpMsg({ tone: "err", text: "Erro ao testar conexão." });
    } finally {
      setEmpBusy(false);
    }
  };

  const saveEmpresa = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setEmpBusy(true);
    setEmpMsg(null);
    try {
      const method = editEmpId ? "PATCH" : "POST";
      const res = await fetch("/api/admin/empresas", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editEmpId ?? undefined,
          nome: eNome,
          cnpj: eCnpj,
          ativa: eAtiva,
          db_server: eServer,
          db_port: Number(ePort) || 1433,
          db_name: eDb,
          db_user: eUser,
          db_password: ePass || undefined,
          ai_notes: eNotes,
        }),
      });
      const data = (await res.json()) as { empresa?: EmpresaPublica; error?: string };
      if (!res.ok || !data.empresa) {
        setEmpMsg({ tone: "err", text: data.error || "Erro ao salvar empresa." });
      } else {
        const listRes = await fetch("/api/admin/empresas");
        const listData = (await listRes.json()) as { empresas?: EmpresaPublica[] };
        if (listData.empresas) setEmpresas(listData.empresas);
        setEmpMsg({ tone: "ok", text: editEmpId ? "Empresa atualizada." : "Empresa cadastrada com sucesso." });
        if (!editEmpId) resetEmpForm();
      }
    } catch {
      setEmpMsg({ tone: "err", text: "Erro de rede ao salvar empresa." });
    } finally {
      setEmpBusy(false);
    }
  };

  const resetUserForm = () => {
    setEditUserId(null);
    setULogin("");
    setUNome("");
    setUPass("");
    setURole("user");
    setUAtivo(true);
    setUserMsg(null);
  };

  const startEditUser = (u: UsuarioPublico) => {
    setEditUserId(u.id);
    setUEmpresa(String(u.empresa_id));
    setULogin(u.login);
    setUNome(u.nome);
    setUPass("");
    setURole(u.role);
    setUAtivo(u.ativo);
    setUserMsg(null);
  };

  const saveUsuario = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setUserBusy(true);
    setUserMsg(null);
    try {
      const method = editUserId ? "PATCH" : "POST";
      const res = await fetch("/api/admin/usuarios", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editUserId ?? undefined,
          empresa_id: Number(uEmpresa),
          login: uLogin,
          nome: uNome,
          password: uPass || undefined,
          role: uRole,
          ativo: uAtivo,
        }),
      });
      const data = (await res.json()) as { usuario?: UsuarioPublico; error?: string };
      if (!res.ok || !data.usuario) {
        setUserMsg({ tone: "err", text: data.error || "Erro ao salvar usuário." });
      } else {
        const listRes = await fetch("/api/admin/usuarios");
        const listData = (await listRes.json()) as { usuarios?: UsuarioPublico[] };
        if (listData.usuarios) setUsuarios(listData.usuarios);
        setUserMsg({ tone: "ok", text: editUserId ? "Usuário atualizado." : "Usuário cadastrado com sucesso." });
        if (!editUserId) resetUserForm();
      }
    } catch {
      setUserMsg({ tone: "err", text: "Erro de rede ao salvar usuário." });
    } finally {
      setUserBusy(false);
    }
  };

  const tabBtn = (active: boolean) =>
    `inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
      active ? "bg-[#2151a1] text-white" : "text-[#8fa2be] hover:bg-[#162238] hover:text-white"
    }`;

  return (
    <div className="space-y-5">
      {/* Abas */}
      <div className="inline-flex flex-wrap rounded-xl border border-[#1f2c44] bg-[#111a2b] p-1">
        <button type="button" onClick={() => setTab("empresas")} className={tabBtn(tab === "empresas")}>
          <Building2 size={14} /> Empresas e Bancos ({empresas.length})
        </button>
        <button type="button" onClick={() => setTab("usuarios")} className={tabBtn(tab === "usuarios")}>
          <Users size={14} /> Usuários ({usuarios.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("auditoria");
            refreshLogs();
          }}
          className={tabBtn(tab === "auditoria")}
        >
          <ScrollText size={14} /> Auditoria ({logs.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("metricas");
            refreshLogs();
          }}
          className={tabBtn(tab === "metricas")}
        >
          <BarChart3 size={14} /> Métricas ({metrics.length})
        </button>
        <button type="button" onClick={() => setTab("fiscal")} className={tabBtn(tab === "fiscal")}>
          <BookOpen size={14} /> Base Fiscal ({fiscalCount})
        </button>
      </div>

      {tab === "empresas" ? (
        <div className="grid gap-5 xl:grid-cols-[420px_1fr]">
          <Card>
            <CardHead
              title={editEmpId ? "Editar Empresa" : "Nova Empresa"}
              hint="Dados cadastrais e conexão SQL Server"
              right={
                editEmpId ? (
                  <button
                    type="button"
                    onClick={resetEmpForm}
                    className="text-xs font-medium text-[#8fa2be] hover:text-white"
                  >
                    Cancelar edição
                  </button>
                ) : null
              }
            />
            <form onSubmit={saveEmpresa} className="space-y-3.5 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Nome da empresa</label>
                <input required value={eNome} onChange={(e) => setENome(e.target.value)} placeholder="Ex: Cliente Alfa Ltda" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">CNPJ (opcional)</label>
                <input value={eCnpj} onChange={(e) => setECnpj(e.target.value)} placeholder="00.000.000/0001-00" className={inputCls} />
              </div>

              <div className="border-t border-[#1f2c44] pt-3">
                <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#647896]">
                  Conexão SQL Server
                </div>
                <div className="grid grid-cols-[1fr_100px] gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Servidor / Host</label>
                    <input required value={eServer} onChange={(e) => setEServer(e.target.value)} placeholder="SRV-S ou IP" className={inputCls} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Porta</label>
                    <input required value={ePort} onChange={(e) => setEPort(e.target.value)} placeholder="1433" className={inputCls} />
                  </div>
                </div>

                <div className="mt-2.5">
                  <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Nome do banco</label>
                  <input required value={eDb} onChange={(e) => setEDb(e.target.value)} placeholder="Ex: erp_cliente" className={inputCls} />
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Usuário SQL</label>
                    <input required value={eUser} onChange={(e) => setEUser(e.target.value)} placeholder="lia_leitura" className={inputCls} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Senha SQL</label>
                    <input
                      type="password"
                      required={!editEmpId}
                      value={ePass}
                      onChange={(e) => setEPass(e.target.value)}
                      placeholder={editEmpId ? "Manter atual" : "••••••"}
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-[#1f2c44] pt-3">
                <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">
                  Dicionário de Negócio / Notas da Lia (opcional)
                </label>
                <textarea
                  rows={3}
                  value={eNotes}
                  onChange={(e) => setENotes(e.target.value)}
                  placeholder="Ex: Empresa 1 é matriz. Status 'PROPOSTA' fica em Requisi. Ignorar CFOP 5.949..."
                  className={inputCls}
                />
                <p className="mt-1 text-[11px] text-[#647896]">
                  Instruções específicas do banco deste cliente usadas pela Lia em todas as consultas.
                </p>
              </div>

              {editEmpId && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[#b9c7dc]">
                  <input type="checkbox" checked={eAtiva} onChange={(e) => setEAtiva(e.target.checked)} />
                  Empresa ativa
                </label>
              )}

              {empMsg && (
                <div
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    empMsg.tone === "ok"
                      ? "border-emerald-500/30 bg-[#0c2a24] text-emerald-300"
                      : empMsg.tone === "warn"
                        ? "border-amber-500/30 bg-[#2e2410] text-amber-300"
                        : "border-red-500/35 bg-[#31151b] text-red-300"
                  }`}
                >
                  {empMsg.tone === "ok" ? (
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  )}
                  <span>{empMsg.text}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={empBusy || !eServer || !eDb || !eUser}
                  onClick={testConn}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#24344f] bg-[#162238] px-3.5 py-2 text-xs font-semibold text-[#e5edf8] transition hover:bg-[#1e2f4d] disabled:opacity-45"
                >
                  <PlugZap size={13} /> Testar conexão
                </button>
                <button
                  type="submit"
                  disabled={empBusy}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[#2151a1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#3080ff] disabled:opacity-45"
                >
                  <Plus size={14} /> {editEmpId ? "Salvar alterações" : "Cadastrar empresa"}
                </button>
              </div>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <CardHead title="Empresas cadastradas" hint="Cada empresa aponta para o seu banco SQL Server" />
            {indexMsg && (
              <div className="border-b border-[#1f2c44] bg-[#0c2a24] px-4 py-2 text-xs font-medium text-emerald-300">
                {indexMsg}
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#1f2c44] bg-[#0e1726] text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">
                    <th className="px-4 py-2.5 text-left">Empresa</th>
                    <th className="px-4 py-2.5 text-left">SQL Server</th>
                    <th className="px-4 py-2.5 text-left">IA</th>
                    <th className="px-4 py-2.5 text-left">Status</th>
                    <th className="px-4 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#182338]">
                  {empresas.map((e) => (
                    <tr key={e.id} className="hover:bg-[#162238]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#e5edf8]">{e.nome}</div>
                        {e.cnpj && <div className="text-[11px] text-[#647896]">{e.cnpj}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#b9c7dc]">
                        {e.db_server}:{e.db_port} / <b className="text-white">{e.db_name}</b>
                        <div className="font-sans text-[11px] text-[#647896]">usuário: {e.db_user}</div>
                      </td>
                      <td className="px-4 py-3">
                        {e.ai_provider === "local" && e.ai_base_url ? (
                          <span className="rounded-md border border-blue-500/30 bg-[#132544] px-2 py-0.5 text-[11px] font-medium text-blue-300">
                            local
                          </span>
                        ) : e.has_ai_key ? (
                          <span className="rounded-md border border-emerald-500/30 bg-[#0c2a24] px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                            {e.ai_provider}
                          </span>
                        ) : (
                          <span className="rounded-md bg-[#162238] px-2 py-0.5 text-[11px] font-medium text-[#8fa2be]">
                            Direta
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            e.ativa
                              ? "border-emerald-500/30 bg-[#0c2a24] text-emerald-300"
                              : "border-red-500/30 bg-[#31151b] text-red-300"
                          }`}
                        >
                          {e.ativa ? "Ativa" : "Inativa"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={indexingId === e.id}
                            onClick={() => reindexEmpresa(e.id, e.nome)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1 text-xs font-medium text-[#e5edf8] hover:bg-[#1e2f4d] disabled:opacity-50"
                          >
                            <RefreshCw size={12} className={indexingId === e.id ? "animate-spin" : ""} />
                            {indexingId === e.id ? "Indexando…" : "Reindexar"}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditEmp(e)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1 text-xs font-medium text-[#e5edf8] hover:bg-[#1e2f4d]"
                          >
                            <Pencil size={12} /> Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : tab === "usuarios" ? (
        <div className="grid gap-5 xl:grid-cols-[400px_1fr]">
          <Card>
            <CardHead
              title={editUserId ? "Editar Usuário" : "Novo Usuário"}
              hint="Vincule o acesso à empresa correspondente"
              right={
                editUserId ? (
                  <button
                    type="button"
                    onClick={resetUserForm}
                    className="text-xs font-medium text-[#8fa2be] hover:text-white"
                  >
                    Cancelar edição
                  </button>
                ) : null
              }
            />
            <form onSubmit={saveUsuario} className="space-y-3.5 p-5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Empresa</label>
                <select required value={uEmpresa} onChange={(e) => setUEmpresa(e.target.value)} className={inputCls}>
                  {empresas.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Nome completo</label>
                <input required value={uNome} onChange={(e) => setUNome(e.target.value)} placeholder="Ex: João Silva" className={inputCls} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Login de acesso</label>
                <input
                  required
                  disabled={Boolean(editUserId)}
                  value={uLogin}
                  onChange={(e) => setULogin(e.target.value)}
                  placeholder="ex: joao.alfa"
                  className={`${inputCls} disabled:opacity-50`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Senha</label>
                  <input
                    type="password"
                    required={!editUserId}
                    value={uPass}
                    onChange={(e) => setUPass(e.target.value)}
                    placeholder={editUserId ? "Manter atual" : "••••••"}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Perfil</label>
                  <select value={uRole} onChange={(e) => setURole(e.target.value as "user" | "admin")} className={inputCls}>
                    <option value="user">Cliente</option>
                    <option value="admin">Administrador</option>
                  </select>
                </div>
              </div>

              {editUserId && (
                <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[#b9c7dc]">
                  <input type="checkbox" checked={uAtivo} onChange={(e) => setUAtivo(e.target.checked)} />
                  Usuário ativo
                </label>
              )}

              {userMsg && (
                <div
                  className={`rounded-xl border px-3 py-2.5 text-xs ${
                    userMsg.tone === "ok"
                      ? "border-emerald-500/30 bg-[#0c2a24] text-emerald-300"
                      : "border-red-500/35 bg-[#31151b] text-red-300"
                  }`}
                >
                  {userMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={userBusy}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2151a1] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#3080ff] disabled:opacity-45"
              >
                <Plus size={14} /> {editUserId ? "Salvar alterações" : "Cadastrar usuário"}
              </button>
            </form>
          </Card>

          <Card className="overflow-hidden">
            <CardHead title="Usuários cadastrados" hint="Cada usuário acessa apenas os dados da própria empresa" />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#1f2c44] bg-[#0e1726] text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">
                    <th className="px-4 py-2.5 text-left">Usuário</th>
                    <th className="px-4 py-2.5 text-left">Empresa</th>
                    <th className="px-4 py-2.5 text-left">Perfil</th>
                    <th className="px-4 py-2.5 text-left">Status</th>
                    <th className="px-4 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#182338]">
                  {usuarios.map((u) => (
                    <tr key={u.id} className="hover:bg-[#162238]">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#e5edf8]">{u.nome}</div>
                        <div className="font-mono text-[11.5px] text-[#647896]">@{u.login}</div>
                      </td>
                      <td className="px-4 py-3 text-[#b9c7dc]">{u.empresa_nome}</td>
                      <td className="px-4 py-3">
                        {u.role === "admin" ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/30 bg-[#132544] px-2 py-0.5 text-[11px] font-medium text-blue-300">
                            <Shield size={11} /> Admin
                          </span>
                        ) : (
                          <span className="rounded-md bg-[#162238] px-2 py-0.5 text-[11px] font-medium text-[#b9c7dc]">
                            Cliente
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            u.ativo
                              ? "border-emerald-500/30 bg-[#0c2a24] text-emerald-300"
                              : "border-red-500/30 bg-[#31151b] text-red-300"
                          }`}
                        >
                          {u.ativo ? "Ativo" : "Inativo"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => startEditUser(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1 text-xs font-medium text-[#e5edf8] hover:bg-[#1e2f4d]"
                        >
                          <Pencil size={12} /> Editar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : tab === "metricas" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">Consultas totais</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-[#e5edf8]">
                {metrics.reduce((s, m) => s + m.total_queries, 0).toLocaleString("pt-BR")}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">Bloqueios de segurança</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-red-300">
                {metrics.reduce((s, m) => s + m.security_blocks, 0).toLocaleString("pt-BR")}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">Rate limits</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-amber-300">
                {metrics.reduce((s, m) => s + m.rate_limits, 0).toLocaleString("pt-BR")}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">Logins bem-sucedidos</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-300">
                {metrics.reduce((s, m) => s + m.login_ok, 0).toLocaleString("pt-BR")}
              </div>
            </Card>
          </div>
          <Card className="overflow-hidden">
            <CardHead
              title="Uso e Segurança por Empresa"
              hint="Consolidado automaticamente a partir dos logs de auditoria"
              right={
                <button
                  type="button"
                  onClick={refreshLogs}
                  disabled={refreshingLogs}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#24344f] bg-[#162238] px-3 py-1.5 text-xs font-semibold text-[#e5edf8] hover:bg-[#1e2f4d] disabled:opacity-50"
                >
                  <RefreshCw size={12} className={refreshingLogs ? "animate-spin" : ""} /> Atualizar
                </button>
              }
            />
            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[#1f2c44] bg-[#0e1726] text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">
                    <th className="px-4 py-2.5 text-left">Empresa</th>
                    <th className="px-4 py-2.5 text-right">Consultas</th>
                    <th className="px-4 py-2.5 text-right">Bloqueios</th>
                    <th className="px-4 py-2.5 text-right">Rate Limit</th>
                    <th className="px-4 py-2.5 text-right">Logins OK</th>
                    <th className="px-4 py-2.5 text-right">Logins Falhos</th>
                    <th className="px-4 py-2.5 text-right">Tempo médio (ms)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#182338]">
                  {metrics.map((m) => (
                    <tr key={m.empresa_id} className="hover:bg-[#162238]">
                      <td className="px-4 py-3 font-semibold text-[#e5edf8]">{m.empresa_nome}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-blue-300">{m.total_queries}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-red-300">{m.security_blocks}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-amber-300">{m.rate_limits}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-300">{m.login_ok}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#8fa2be]">{m.login_fail}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-[#b9c7dc]">{m.avg_duracao_ms}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : tab === "fiscal" ? (
        <FiscalKbTab initialItems={initialFiscalKb} onCountChange={setFiscalCount} />
      ) : (
        <Card className="overflow-hidden">
          <CardHead
            title="Logs de Auditoria & Segurança"
            hint="Últimos 150 eventos registrados (consultas, logins, bloqueios de senha/escrita e rate limit)"
            right={
              <button
                type="button"
                onClick={refreshLogs}
                disabled={refreshingLogs}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#24344f] bg-[#162238] px-3 py-1.5 text-xs font-semibold text-[#e5edf8] hover:bg-[#1e2f4d] disabled:opacity-50"
              >
                <RefreshCw size={12} className={refreshingLogs ? "animate-spin" : ""} /> Atualizar
              </button>
            }
          />
          <div className="no-scrollbar overflow-x-auto">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="border-b border-[#1f2c44] bg-[#0e1726] text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">
                  <th className="px-4 py-2.5 text-left">Data/Hora (UTC)</th>
                  <th className="px-4 py-2.5 text-left">Evento</th>
                  <th className="px-4 py-2.5 text-left">Usuário</th>
                  <th className="px-4 py-2.5 text-left">Empresa</th>
                  <th className="px-4 py-2.5 text-left">Detalhe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#182338]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#647896]">
                      Nenhum evento registrado ainda.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => {
                    const b = EVENT_BADGE[l.evento] ?? {
                      label: l.evento,
                      cls: "border-[#24344f] bg-[#162238] text-[#b9c7dc]",
                    };
                    return (
                      <tr key={l.id} className="hover:bg-[#162238]">
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] text-[#8fa2be]">
                          {l.created_at}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${b.cls}`}>
                            {b.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-[#e5edf8]">
                          {l.user_login || "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-[#b9c7dc]">{l.empresa_nome}</td>
                        <td className="max-w-[460px] truncate px-4 py-2.5 text-[#b9c7dc]" title={l.detalhe}>
                          {l.detalhe}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
