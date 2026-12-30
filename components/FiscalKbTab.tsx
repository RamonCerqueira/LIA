"use client";

import { useState } from "react";
import { Plus, Pencil, Trash2, CheckCircle2, AlertTriangle } from "lucide-react";
import type { FiscalKbItem } from "@/lib/control-db";
import { Card, CardHead } from "@/components/ui";

const inputCls =
  "w-full rounded-xl border border-[#24344f] bg-[#0e1726] px-3 py-2 text-[13px] text-[#e5edf8] outline-none transition placeholder:text-[#647896] focus:border-[#3080ff]";

export function FiscalKbTab({
  initialItems,
  onCountChange,
}: {
  initialItems: FiscalKbItem[];
  onCountChange?: (count: number) => void;
}) {
  const [items, setItems] = useState<FiscalKbItem[]>(initialItems);
  const [editId, setEditId] = useState<number | null>(null);
  const [codigo, setCodigo] = useState("");
  const [titulo, setTitulo] = useState("");
  const [categoria, setCategoria] = useState("CST/CSOSN");
  const [causa, setCausa] = useState("");
  const [permitidos, setPermitidos] = useState("");
  const [solucao, setSolucao] = useState("");
  const [palavras, setPalavras] = useState("");
  const [ativo, setAtivo] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const reset = () => {
    setEditId(null);
    setCodigo("");
    setTitulo("");
    setCategoria("CST/CSOSN");
    setCausa("");
    setPermitidos("");
    setSolucao("");
    setPalavras("");
    setAtivo(true);
  };

  const syncList = async () => {
    const res = await fetch("/api/admin/fiscal-kb");
    const data = (await res.json()) as { items?: FiscalKbItem[] };
    if (data.items) {
      setItems(data.items);
      onCountChange?.(data.items.length);
    }
  };

  const startEdit = (item: FiscalKbItem) => {
    setEditId(item.id);
    setCodigo(item.codigo);
    setTitulo(item.titulo);
    setCategoria(item.categoria);
    setCausa(item.causa);
    setPermitidos(item.permitidos);
    setSolucao(item.solucao);
    setPalavras(item.palavras_chave);
    setAtivo(item.ativo);
    setMsg(null);
  };

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/fiscal-kb", {
        method: editId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editId ?? undefined,
          codigo,
          titulo,
          categoria,
          causa,
          permitidos,
          solucao,
          palavras_chave: palavras,
          ativo,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMsg({ tone: "err", text: data.error || "Erro ao salvar regra." });
      } else {
        await syncList();
        setMsg({ tone: "ok", text: editId ? "Regra fiscal atualizada." : "Regra adicionada à base da Lia." });
        if (!editId) reset();
      }
    } catch {
      setMsg({ tone: "err", text: "Erro de rede ao salvar regra." });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/fiscal-kb?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        await syncList();
        if (editId === id) reset();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[430px_1fr]">
      <Card>
        <CardHead
          title={editId ? "Editar Regra Fiscal" : "Nova Regra Fiscal"}
          hint="Usada pela Lia em perguntas de NF-e, NFC-e, IBS/CBS e rejeições"
          right={
            editId ? (
              <button type="button" onClick={reset} className="text-xs font-medium text-[#8fa2be] hover:text-white">
                Cancelar
              </button>
            ) : null
          }
        />
        <form onSubmit={handleSubmit} className="space-y-3 p-5">
          <div className="grid grid-cols-[110px_1fr] gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Código</label>
              <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="ex: 815" className={inputCls} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Categoria</label>
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={inputCls}>
                <option value="CST/CSOSN">CST/CSOSN</option>
                <option value="CFOP">CFOP</option>
                <option value="Cadastro">Cadastro / IE</option>
                <option value="Duplicidade">Duplicidade</option>
                <option value="ICMS/DIFAL">ICMS / DIFAL</option>
                <option value="ST/FCP">ST / FCP</option>
                <option value="NFC-e">NFC-e</option>
                <option value="Certificado">Certificado</option>
                <option value="Reforma IBS/CBS">Reforma IBS/CBS</option>
                <option value="Operações">Operações</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Título da rejeição / dúvida</label>
            <input required value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex: Rejeição cClassTrib inválido (IBS/CBS)" className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Causa</label>
            <textarea required rows={2} value={causa} onChange={(e) => setCausa(e.target.value)} placeholder="Explique por que o erro acontece…" className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Códigos permitidos (opcional)</label>
            <input value={permitidos} onChange={(e) => setPermitidos(e.target.value)} placeholder="Ex: 00, 20, 40, 60" className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Como resolver (um passo por linha)</label>
            <textarea required rows={4} value={solucao} onChange={(e) => setSolucao(e.target.value)} placeholder={"1. Confira o cadastro do produto.\n2. Ajuste o campo no Enterprise ERP."} className={inputCls} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#b9c7dc]">Palavras-chave (separadas por vírgula)</label>
            <input value={palavras} onChange={(e) => setPalavras(e.target.value)} placeholder="ibs, cbs, reforma, cclasstrib" className={inputCls} />
          </div>

          {editId && (
            <label className="flex items-center gap-2 pt-1 text-xs font-medium text-[#b9c7dc]">
              <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
              Regra ativa
            </label>
          )}

          {msg && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                msg.tone === "ok"
                  ? "border-emerald-500/30 bg-[#0c2a24] text-emerald-300"
                  : "border-red-500/35 bg-[#31151b] text-red-300"
              }`}
            >
              {msg.tone === "ok" ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
              <span>{msg.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2151a1] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#3080ff] disabled:opacity-45"
          >
            <Plus size={14} /> {editId ? "Salvar alterações" : "Adicionar regra fiscal"}
          </button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <CardHead
          title="Regras personalizadas da Soft Line"
          hint="Prioridade máxima sobre a base padrão (~35 códigos SEFAZ já embutidos)"
        />
        <div className="no-scrollbar overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr className="border-b border-[#1f2c44] bg-[#0e1726] text-[11px] font-semibold uppercase tracking-wider text-[#8fa2be]">
                <th className="px-4 py-2.5 text-left">Código</th>
                <th className="px-4 py-2.5 text-left">Título / Categoria</th>
                <th className="px-4 py-2.5 text-left">Status</th>
                <th className="px-4 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#182338]">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[#647896]">
                    Nenhuma regra personalizada cadastrada ainda. As ~35 rejeições SEFAZ padrão já estão ativas na Lia.
                  </td>
                </tr>
              ) : (
                items.map((it) => (
                  <tr key={it.id} className="hover:bg-[#162238]">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-300">{it.codigo || "KB"}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#e5edf8]">{it.titulo}</div>
                      <div className="text-[11px] text-[#647896]">{it.categoria}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          it.ativo
                            ? "border-emerald-500/30 bg-[#0c2a24] text-emerald-300"
                            : "border-red-500/30 bg-[#31151b] text-red-300"
                        }`}
                      >
                        {it.ativo ? "Ativa" : "Inativa"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(it)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#24344f] bg-[#162238] px-2.5 py-1 text-xs font-medium text-[#e5edf8] hover:bg-[#1e2f4d]"
                        >
                          <Pencil size={12} /> Editar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDelete(it.id)}
                          aria-label="Excluir regra"
                          className="inline-flex items-center rounded-lg border border-red-500/30 bg-[#31151b] p-1.5 text-red-300 hover:bg-red-900/40"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
