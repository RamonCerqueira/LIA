import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminSession } from "@/lib/auth";
import {
  getAuditMetrics,
  listAuditLogs,
  listEmpresas,
  listFiscalKb,
  listUsuarios,
  toEmpresaPublica,
} from "@/lib/control-db";
import { AdminClient } from "@/components/AdminClient";
import { PageHead } from "@/components/ui";

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="text-[#8fa2be]">Carregando painel administrativo…</p>}>
      <AdminContent />
    </Suspense>
  );
}

async function AdminContent() {
  await connection();
  await requireAdminSession();
  const empresas = listEmpresas().map(toEmpresaPublica);
  const usuarios = listUsuarios();
  const logs = listAuditLogs(150);
  const metrics = getAuditMetrics();
  const fiscalKb = listFiscalKb(false);
  return (
    <>
      <PageHead
        title="Administração"
        sub="Empresas, bancos SQL Server, usuários, base fiscal e auditoria de segurança da Lia"
      />
      <AdminClient
        initialEmpresas={empresas}
        initialUsuarios={usuarios}
        initialLogs={logs}
        initialMetrics={metrics}
        initialFiscalKb={fiscalKb}
      />
    </>
  );
}
