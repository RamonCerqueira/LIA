import { Suspense } from "react";
import { connection } from "next/server";
import { requireSession } from "@/lib/auth";
import { getDRE } from "@/lib/dre";
import { DreTable } from "@/components/DreTable";
import { InteractiveBarChart } from "@/components/InteractiveBarChart";
import { Card, CardHead, Kpi, PageHead } from "@/components/ui";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const MES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export default function DrePage() {
  return (
    <Suspense fallback={<p className="text-[#8fa2be]">Carregando DRE…</p>}>
      <Dre />
    </Suspense>
  );
}

async function Dre() {
  await connection();
  const session = await requireSession();
  const dre = await getDRE(session.empresa);
  const find = (re: RegExp) => dre.find((l) => re.test(l.DRE));
  const bruta = find(/RECEITA OPERACIONAL BRUTA/);
  const liq = find(/RESULTADO L[ÍI]QUIDO/);
  const custos = find(/CUSTOS DE VENDA/);
  const desp = find(/DESPESAS OPERACIONAIS/);
  const margem = bruta?.total ? ((liq?.total ?? 0) / bruta.total) * 100 : 0;
  const chart = MES.map((label, i) => ({ label, a: bruta?.meses[i] ?? 0, b: liq?.meses[i] ?? 0 }));

  return (
    <>
      <PageHead
        title="Demonstrativo de Resultado"
        sub={`${session.empresa.nome} · visão mensal consolidada em R$`}
      />
      <div className="mb-4 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Receita bruta" value={brl(bruta?.total ?? 0)} hint="Acumulado no ano" />
        <Kpi label="Custos de venda" value={brl(custos?.total ?? 0)} hint="Produtos e serviços" />
        <Kpi label="Despesas operacionais" value={brl(desp?.total ?? 0)} hint="Vendas e administrativas" />
        <Kpi
          label="Resultado líquido"
          value={brl(liq?.total ?? 0)}
          tone={(liq?.total ?? 0) < 0 ? "neg" : "pos"}
          hint={`Margem ${margem.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
        />
      </div>
      <Card className="mb-4">
        <CardHead title="Receita bruta × Resultado líquido" hint="por mês" />
        <div className="p-5">
          <InteractiveBarChart
            data={chart}
            aLabel="Receita bruta"
            bLabel="Resultado líquido"
            aColor="#3080ff"
            bColor="#94a3b8"
          />
        </div>
      </Card>
      <Card className="overflow-hidden">
        <CardHead title="Demonstrativo mensal" hint="12 meses" />
        <DreTable dre={dre} />
      </Card>
    </>
  );
}
