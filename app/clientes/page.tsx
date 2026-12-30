import { Suspense } from "react";
import { connection } from "next/server";
import { Users, ShoppingBag, Clock } from "lucide-react";
import { requireSession } from "@/lib/auth";
import { getRelatorioClientes } from "@/lib/clientes";
import { ClientesTable } from "@/components/ClientesTable";
import { Kpi, PageHead } from "@/components/ui";

export default function ClientesPage() {
  return (
    <Suspense fallback={<p className="text-slate-500">Carregando carteira de clientes…</p>}>
      <Carteira />
    </Suspense>
  );
}

async function Carteira() {
  await connection();
  const session = await requireSession();
  const rows = await getRelatorioClientes(session.empresa, { limite: 5000 });
  const semCompra = rows.filter((r) => r.sem_compra).length;
  const comCompra = rows.length - semCompra;
  const pctAtivo = rows.length ? ((comCompra / rows.length) * 100).toFixed(1).replace(".", ",") : "0";

  return (
    <>
      <PageHead
        title="Carteira de Clientes"
        sub={`${session.empresa.nome} · CodCli, nome, endereço de entrega, última compra (01/01/1990 sem compra) e telefone`}
      />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Kpi
          label="Total de clientes"
          value={rows.length.toLocaleString("pt-BR")}
          hint="Base ativa cadastrada"
          icon={<Users size={15} />}
        />
        <Kpi
          label="Com compra registrada"
          value={comCompra.toLocaleString("pt-BR")}
          hint={`${pctAtivo}% da carteira`}
          tone="pos"
          icon={<ShoppingBag size={15} />}
        />
        <Kpi
          label="Sem compra (01/01/1990)"
          value={semCompra.toLocaleString("pt-BR")}
          hint="Sem pedidos concluídos"
          icon={<Clock size={15} />}
        />
      </div>

      <ClientesTable rows={rows} />
    </>
  );
}
