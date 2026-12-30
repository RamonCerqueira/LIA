import fs from "node:fs";
import path from "node:path";

const BASE_URL = (process.env.BASE_URL || "http://localhost:3100").replace(/\/+$/, "");
const LOGIN = process.env.TEST_LOGIN || "softline";
const PASSWORD = process.env.TEST_PASSWORD || "1971";
const OUT_FILE = process.env.OUT_FILE || path.join(process.cwd(), "battery_report.md");

const QUESTIONS = [
  // Propostas & Pedidos
  { id: 1, cat: "Propostas", q: "Qual foi a última proposta aberta?" },
  { id: 2, cat: "Propostas", q: "Propostas feitas nesta semana" },
  { id: 3, cat: "Propostas", q: "Propostas em aberto" },
  { id: 4, cat: "Pedidos", q: "Detalhes do pedido 10149" },
  { id: 5, cat: "Pedidos", q: "Resumo da venda do pedido 2243 feita na empresa 1" },
  { id: 6, cat: "Pedidos", q: "10149 03/12/2026 12:02 ITALO BARBOSA VENDA R$ 2.016,51" },

  // Vendas & Faturamento
  { id: 7, cat: "Vendas", q: "Vendas por mês em 2026" },
  { id: 8, cat: "Vendas", q: "Qual o faturamento somente dos sábados dos últimos 3 meses?" },
  { id: 9, cat: "Vendas", q: "Qual o faturamento das sextas-feiras dos últimos 3 meses?" },
  { id: 10, cat: "Vendas", q: "Produtos mais vendidos em 2026" },
  { id: 11, cat: "Vendas", q: "Curva ABC de produtos em 2026" },

  // Clientes & Movimentação
  { id: 12, cat: "Clientes", q: "Relatório de clientes com última compra e endereço de entrega" },
  { id: 13, cat: "Clientes", q: "Clientes sem compra" },
  { id: 14, cat: "Clientes", q: "Maiores clientes por faturamento em 2026" },
  { id: 15, cat: "Clientes", q: "Toda a movimentação do cliente italo" },

  // Estoque, Kardex & Compras
  { id: 16, cat: "Estoque", q: "Quais produtos no meu estoque estão negativos?" },
  { id: 17, cat: "Estoque", q: "Quais produtos estão com estoque zerado?" },
  { id: 18, cat: "Estoque", q: "Quais produtos estão abaixo do estoque mínimo?" },
  { id: 19, cat: "Kardex", q: "Kardex do produto 10055" },
  { id: 20, cat: "Compras", q: "Compras recentes" },

  // Financeiro, DRE & Comercial
  { id: 21, cat: "DRE", q: "Mostre o DRE" },
  { id: 22, cat: "Financeiro", q: "Entradas e saídas do caixa em 2026" },
  { id: 23, cat: "Financeiro", q: "Contas a receber" },
  { id: 24, cat: "Financeiro", q: "Inadimplência por cliente" },
  { id: 25, cat: "Financeiro", q: "Contas a pagar" },
  { id: 26, cat: "Comercial", q: "Comissões recentes" },
  { id: 27, cat: "Comercial", q: "Contratos recentes" },
];

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${BASE_URL}/login`);
      if (r.status === 200) return;
    } catch {}
    await new Promise((res) => setTimeout(res, 1000));
  }
  throw new Error("Servidor não respondeu em 30s.");
}

async function login() {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login: LOGIN, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Login falhou (${res.status}): ${await res.text()}`);
  const cookie = res.headers.get("set-cookie");
  if (!cookie) throw new Error("Cookie ausente.");
  return cookie.split(";")[0];
}

async function ask(cookie, text) {
  const t0 = Date.now();
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({
      messages: [{ id: `u-${Date.now()}`, role: "user", parts: [{ type: "text", text }] }],
    }),
  });
  const raw = await res.text();
  let textOut = "";
  const tools = [];
  for (const line of raw.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    const payload = line.slice(6).trim();
    if (!payload || payload === "[DONE]") continue;
    try {
      const obj = JSON.parse(payload);
      if (obj.type === "text-delta" && typeof obj.delta === "string") textOut += obj.delta;
      if (obj.type === "tool-output-available") {
        const out = obj.output;
        const count = Array.isArray(out) ? out.length : out && typeof out === "object" ? Object.keys(out).length : 0;
        tools.push(`tool-output(${count})`);
      }
      if (obj.type === "tool-input-available") tools.push(`tool:${obj.toolName}`);
    } catch {}
  }
  return { status: res.status, ms: Date.now() - t0, text: textOut.trim(), tools };
}

async function main() {
  await waitForServer();
  const cookie = await login();
  console.log(`▶ Rodando bateria com ${QUESTIONS.length} perguntas em ${BASE_URL}...\n`);

  const md = [`# Relatório da Bateria de Perguntas (${new Date().toISOString()})`, ""];
  let errs = 0;

  for (const item of QUESTIONS) {
    try {
      const r = await ask(cookie, item.q);
      const isErr =
        r.status !== 200 ||
        !r.text ||
        /não consegui|erro|incorrect syntax|nenhum registro|nenhuma venda nem proposta/i.test(r.text);
      const icon = isErr ? "⚠️" : "✔";
      if (r.status !== 200 || !r.text) errs++;
      console.log(`${icon} #${String(item.id).padStart(2, "0")} [${r.ms}ms] (${item.cat}) ${item.q} — ${r.text.length} chars ${r.tools.join(",")}`);
      md.push(
        `## #${item.id} · ${item.cat} — ${item.q}`,
        `- **Status:** HTTP ${r.status} | **Tempo:** ${r.ms}ms | **Tamanho:** ${r.text.length} chars | **Tools:** ${r.tools.join(", ") || "nenhuma"}`,
        "",
        r.text.slice(0, 1200) + (r.text.length > 1200 ? "\n\n_(…truncado no relatório…)_" : ""),
        "",
        "---",
        ""
      );
    } catch (e) {
      errs++;
      console.log(`✖ #${item.id} (${item.cat}) ERRO: ${e.message}`);
      md.push(`## #${item.id} · ${item.cat} — ${item.q}`, `**ERRO:** ${e.message}`, "", "---", "");
    }
  }

  fs.writeFileSync(OUT_FILE, md.join("\n"), "utf8");
  console.log(`\nRelatório salvo em: ${OUT_FILE} (erros críticos: ${errs})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
