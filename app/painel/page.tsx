import { Suspense } from "react";
import { connection } from "next/server";
import { TrendingUp, ShoppingCart, Receipt, ArrowDownUp } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { vendasPorMes, topClientes, topProdutos, caixaPorMes } from "@/lib/metrics";
import { InteractiveBarChart } from "@/components/InteractiveBarChart";
import { Card, CardHead, Kpi, PageHead } from "@/components/ui";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const MES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export default function Painel() {
  return (
    <Suspense fallback={<p className="text-[#8fa2be]">Carregando indicadores…</p>}>
      <Dados />
    </Suspense>
  );
}

function Ranking({ items }: { items: { nome: string; total: number }[] }) {
  const max = Math.max(1, ...items.map((c) => c.total));
  return (
    <ol className="m-0 list-none p-0">
      {items.map((c, i) => (
        <li key={c.nome} className="grid grid-cols-[22px_1fr_auto] items-center gap-2.5 border-b border-[#182338] px-5 py-2.5 last:border-0">
          <span className="text-xs tabular-nums text-[#647896]">{i + 1}</span>
          <span className="min-w-0">
            <b className="block truncate font-medium text-[#e5edf8]">{c.nome}</b>
            <span className="mt-1.5 block h-1 rounded-full bg-[#1a2842]">
              <i className="block h-full rounded-full bg-emerald-500/80" style={{ width: `${(c.total / max) * 100}%` }} />
            </span>
          </span>
          <span className="font-semibold tabular-nums text-[#e5edf8]">{brl(c.total)}</span>
        </li>
      ))}
    </ol>
  );
}

async function Dados() {
  await connection();
  const session = await requireSession();
  const ano = new Date().getFullYear();
  const mesAtual = new Date().getMonth();
  const [vendas, clientes, produtos, caixa] = await Promise.all([
    vendasPorMes(session.empresa, ano),
    topClientes(session.empresa, ano),
    topProdutos(session.empresa, ano),
    caixaPorMes(session.empresa, ano),
  ]);
  const totalAno = vendas.reduce((s, v) => s + v.total, 0);
  const pedidos = vendas.reduce((s, v) => s + v.pedidos, 0);
  const cx = caixa[mesAtual];

  return (
    <>
      <PageHead
        title="Visão Geral"
        sub={`${session.empresa.nome} · indicadores de ${ano} em tempo real`}
      />
      <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Faturamento no ano" value={brl(totalAno)} hint={`${ano} · pedidos concluídos`} icon={<TrendingUp size={15} />} />
        <Kpi label="Pedidos" value={pedidos.toLocaleString("pt-BR")} hint="No ano" icon={<ShoppingCart size={15} />} />
        <Kpi label="Ticket médio" value={brl(pedidos ? totalAno / pedidos : 0)} hint="Faturamento ÷ pedidos" icon={<Receipt size={15} />} />
        <Kpi label={`Entradas no caixa · ${MES[mesAtual]}`} value={brl(cx.entradas)} hint={`Saídas ${brl(cx.saidas)}`} icon={<ArrowDownUp size={15} />} />
      </div>
      <div className="mb-4 grid gap-4 xl:grid-cols-[1.7fr_1fr]">
        <Card>
          <CardHead title="Faturamento mensal" hint={String(ano)} />
          <div className="p-5">
            <InteractiveBarChart data={vendas.map((v) => ({ label: MES[v.mes - 1], a: v.total }))} aLabel="Faturamento" />
          </div>
        </Card>
        <Card>
          <CardHead title="Entradas × saídas do caixa" hint={String(ano)} />
          <div className="p-5">
            <InteractiveBarChart
              data={caixa.map((c) => ({ label: MES[c.mes - 1], a: c.entradas, b: c.saidas }))}
              aLabel="Entradas"
              bLabel="Saídas"
              aColor="#059669"
              bColor="#fca5a5"
            />
          </div>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHead title="Maiores clientes" hint="por faturamento" /><Ranking items={clientes} /></Card>
        <Card><CardHead title="Produtos mais vendidos" hint="por valor" /><Ranking items={produtos} /></Card>
      </div>
    </>
  );
}
