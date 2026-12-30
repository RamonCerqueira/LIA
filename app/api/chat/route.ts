import {
  streamText,
  UIMessage,
  convertToModelMessages,
  tool,
  stepCountIs,
  createUIMessageStream,
  createUIMessageStreamResponse,
  toUIMessageStream,
} from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { getModel, resolveAIConfig } from "@/lib/model";
import { readOnlyQuery, type DbTarget } from "@/lib/db";
import { getDRE } from "@/lib/dre";
import { getRelatorioClientes } from "@/lib/clientes";
import { getMovimentacaoCliente } from "@/lib/movimentacao";
import { formatVendaDetalheMarkdown, getVendaPorPedidoOuNumero } from "@/lib/vendas-detalhe";
import { consultarPropostas, formatPropostasMarkdown } from "@/lib/propostas";
import { consultarEstoque, formatEstoqueMarkdown } from "@/lib/estoque";
import {
  formatComissoesMarkdown,
  formatComprasMarkdown,
  formatContratosMarkdown,
  formatCurvaABCMarkdown,
  formatInadimplenciaMarkdown,
  formatKardexMarkdown,
  getComissoesResumo,
  getComprasRecentes,
  getContratosResumo,
  getCurvaABCProdutos,
  getInadimplenciaClientes,
  getKardexProduto,
} from "@/lib/modules-erp";
import {
  auditarCadastroFiscal,
  buscarRejeicaoSefaz,
  diagnosticarFiscalVenda,
  formatRejeicoesMarkdown,
} from "@/lib/fiscal";
import { analisarFinanceiro, analisarVendas, DOW_LABELS } from "@/lib/analytics";
import { formatSchemaContext, searchSchemaIndex } from "@/lib/schema-search";
import {
  vendasPorMes,
  topClientes,
  topProdutos,
  caixaPorMes,
  contasReceberResumo,
  contasPagarResumo,
} from "@/lib/metrics";
import { answerOffline, formatMovimentacaoMarkdown, toMarkdownTable } from "@/lib/offline";
import { auditSecurityBlock, checkUserPromptSafety } from "@/lib/security";
import { logAuditEvent } from "@/lib/control-db";
import { checkRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

const SYSTEM = `Você é a Lia, a assistente executiva de dados SOMENTE LEITURA do Enterprise ERP (Soft Line Sistemas, SQL Server).
Responda sempre em português do Brasil, de forma objetiva, usando APENAS números retornados pelas ferramentas.

Regras:
- Nunca invente dados. Se não houver registros, diga claramente.
- Nunca altere dados; recuse pedidos de INSERT, UPDATE ou DELETE.
- Prefira SEMPRE as ferramentas prontas antes de escrever SQL:
  • dre: Demonstrativo de Resultado mensal completo.
  • relatorio_clientes: codcli, nome, endereço de entrega, última compra (01/01/1990 sem compra) e telefone.
  • movimentacao_cliente: toda a movimentação (vendas, títulos a receber e lançamentos no caixa) de um cliente específico (por nome ou código).
  • venda_detalhe: resumo completo (cabeçalho + itens) de uma venda específica pelo número do pedido (NumPed), número da venda (Numero) e empresa opcional (CodEmp). USE SEMPRE quando o usuário informar um número de pedido ou de venda.
  • propostas_consulta: consulta propostas e orçamentos em aberto ou recentes na tabela Requisi / Requisi1.
  • estoque_consulta: consulta saldo de estoque em Produto (negativos, zerados, abaixo do mínimo ou por produto/código).
  • vendas_analise: análise flexível de vendas por período (ultimosMeses, ultimosDias, ano, mes, dataInicio/dataFim), dia da semana (0=Sáb, 1=Dom, 2=Seg, 3=Ter, 4=Qua, 5=Qui, 6=Sex) e agrupamento (total, data, mes, dia_semana, cliente, produto).
  • financeiro_analise: caixa, receber ou pagar por categoria, mês ou situação.
  • buscar_tabelas: busca no Índice Semântico completo do ERP (estoque, kardex, compras, produção, serviços/OS, comissões, contratos, etc.) as tabelas e colunas relevantes.
  • vendas_por_mes: faturamento e quantidade de pedidos mês a mês por ano.
  • top_clientes: ranking dos maiores clientes por faturamento no ano.
  • top_produtos: ranking dos produtos mais vendidos no ano.
  • caixa_por_mes: entradas e saídas mensais do caixa por ano.
  • contas_receber: resumo de títulos a receber (vencidos x a vencer).
  • contas_pagar: resumo de títulos a pagar (vencidos x a vencer).
  • kardex_produto: histórico real de entradas (Compra1) e saídas (Venda1) de um produto por nome ou código.
  • curva_abc: classificação ABC dos produtos por faturamento no ano.
  • inadimplencia_clientes: clientes com títulos vencidos em Receber, total vencido e título mais antigo.
  • comissoes_resumo: registros recentes de comissões (tabela Comissao).
  • contratos_resumo: registros recentes de contratos (tabela Contrato).
  • compras_recentes: compras recentes (Compra + Fornec).
  • rejeicao_sefaz: explica rejeições da SEFAZ (204, 209, 210, 233, 234, 302, 508, 510, 521, 539, 590, 591, 600, 694, 725, 728, 778, 794, 806) sobre CFOP, CST/CSOSN, Inscrição Estadual (IE), denegação e duplicidade de NF-e; se informado um número de venda, analisa a venda real no banco.
- Apenas se nenhuma ferramenta pronta atender, use "esquema" e depois "consultar" com um único SELECT (sempre com TOP).
- Formate valores monetários em R$ (pt-BR) e apresente listas em tabelas Markdown quando útil.`;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Sessão expirada. Faça login novamente." }, { status: 401 });
  }

  const empresa = session.empresa;
  const startedAt = Date.now();

  // Rate limit por usuário: até 30 perguntas por minuto
  const rl = checkRateLimit(`chat:${session.user.id}`, 30, 60 * 1000);
  if (!rl.allowed) {
    logAuditEvent({
      empresa_id: empresa.id,
      user_id: session.user.id,
      user_login: session.user.login,
      evento: "rate_limit",
      detalhe: `Limite de perguntas atingido. Aguarde ${rl.retryAfterSec}s.`,
    });
    return NextResponse.json(
      { error: `Muitas perguntas em sequência. Aguarde ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  const { messages }: { messages: UIMessage[] } = await req.json();

  // Camada 1: Bloqueio imediato de senhas/password, UPDATE/DELETE/INSERT e tentativas de bypass
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const lastText = (lastUser?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
  const safety = checkUserPromptSafety(lastText);
  if (!safety.ok) {
    auditSecurityBlock({
      empresaId: empresa.id,
      userId: session.user.id,
      reason: safety.code,
      sample: lastText,
    });
    logAuditEvent({
      empresa_id: empresa.id,
      user_id: session.user.id,
      user_login: session.user.login,
      evento: "security_block",
      detalhe: `[${safety.code}] ${lastText}`,
      duracao_ms: Date.now() - startedAt,
    });
    return securityBlockedResponse(safety.message);
  }

  logAuditEvent({
    empresa_id: empresa.id,
    user_id: session.user.id,
    user_login: session.user.login,
    evento: "query",
    detalhe: lastText,
    duracao_ms: Date.now() - startedAt,
  });

  const aiCfg = resolveAIConfig(empresa);

  if (!aiCfg.enabled) return offlineResponse(empresa, messages);

  // Para servidores locais (ex: Lumi-4B via Ollama), usamos roteamento JSON + execução determinística
  // porque modelos GGUF com tags XML de <tool_call>/<think> frequentemente falham no parser de tools.
  if (aiCfg.isLocal) return localLumiResponse(empresa, aiCfg, messages, empresa.ai_notes);

  const currentYear = new Date().getFullYear();
  const systemPrompt = empresa.ai_notes?.trim()
    ? `${SYSTEM}\n\nNotas específicas desta empresa (Dicionário de Negócio):\n${empresa.ai_notes.trim()}`
    : SYSTEM;

  const result = streamText({
    model: getModel(empresa),
    system: systemPrompt,
    messages: await convertToModelMessages(messages),
    stopWhen: stepCountIs(8),
    tools: {
      dre: tool({
        description: "Retorna o DRE (demonstrativo de resultado) mensal completo.",
        inputSchema: z.object({}),
        execute: async () => getDRE(empresa),
      }),
      relatorio_clientes: tool({
        description:
          "Retorna o relatório de clientes com codcli, nome, endereço de entrega, data da última compra (01/01/1990 quando sem compra) e telefone.",
        inputSchema: z.object({
          busca: z.string().optional().describe("Filtro opcional por nome, código, telefone ou cidade"),
          somenteSemCompra: z.boolean().optional().describe("True para listar apenas clientes sem compra registrada"),
        }),
        execute: async ({ busca, somenteSemCompra }) =>
          getRelatorioClientes(empresa, { busca, somenteSemCompra, limite: 2000 }),
      }),
      movimentacao_cliente: tool({
        description:
          "Retorna toda a movimentação (vendas, títulos a receber e caixa) de um cliente específico pelo nome ou código.",
        inputSchema: z.object({
          busca: z.string().describe("Nome ou código (CodCli) do cliente, ex: 'italo' ou '5687'"),
        }),
        execute: async ({ busca }) => getMovimentacaoCliente(empresa, busca),
      }),
      venda_detalhe: tool({
        description:
          "Retorna o resumo completo (cabeçalho e itens) de uma venda específica por NumPed (número do pedido), Numero (número da venda) e opcionalmente CodEmp (empresa).",
        inputSchema: z.object({
          numPed: z.number().int().optional().describe("Número do pedido (coluna Venda.NumPed)"),
          numero: z.number().int().optional().describe("Número da venda (coluna Venda.Numero)"),
          codEmp: z.number().int().optional().describe("Código da empresa/filial (coluna Venda.CodEmp)"),
        }),
        execute: async (args) => getVendaPorPedidoOuNumero(empresa, args),
      }),
      propostas_consulta: tool({
        description:
          "Consulta propostas e orçamentos (tabela Requisi e Requisi1). Permite filtrar propostas abertas/pendentes, buscar por número ou listar as mais recentes.",
        inputSchema: z.object({
          somenteAbertas: z.boolean().optional().describe("True para filtrar apenas propostas abertas/pendentes"),
          pedido: z.number().int().optional().describe("Número específico da proposta/pedido em Requisi.Pedido"),
          codEmp: z.number().int().optional().describe("Código da empresa opcional"),
          limite: z.number().int().min(1).max(50).optional().describe("Quantidade de registros (padrão 10)"),
        }),
        execute: async (args) => consultarPropostas(empresa, args),
      }),
      estoque_consulta: tool({
        description:
          "Consulta saldo de estoque em Produto.Estoque (negativos, zerados, abaixo do mínimo ou busca por nome/código).",
        inputSchema: z.object({
          modo: z.enum(["negativo", "zerado", "abaixo_minimo", "busca"]),
          busca: z.string().optional(),
          limite: z.number().int().min(1).max(100).optional(),
        }),
        execute: async (args) => consultarEstoque(empresa, args),
      }),
      vendas_analise: tool({
        description:
          "Análise flexível de vendas com filtro por período (ultimosMeses, ultimosDias, ano, mes, dataInicio/dataFim), dias da semana (0=Sábado, 1=Domingo, 2=Segunda, 3=Terça, 4=Quarta, 5=Quinta, 6=Sexta) e agrupamento.",
        inputSchema: z.object({
          ultimosMeses: z.number().int().optional(),
          ultimosDias: z.number().int().optional(),
          ano: z.number().int().optional(),
          mes: z.number().int().optional(),
          dataInicio: z.string().optional(),
          dataFim: z.string().optional(),
          diasSemana: z.array(z.number().int().min(0).max(6)).optional(),
          agruparPor: z.enum(["total", "data", "mes", "dia_semana", "cliente", "produto"]).optional(),
          limite: z.number().int().optional(),
        }),
        execute: async (args) => analisarVendas(empresa, args),
      }),
      financeiro_analise: tool({
        description: "Análise de caixa, contas a receber ou a pagar por mês, categoria ou situação.",
        inputSchema: z.object({
          fonte: z.enum(["caixa", "receber", "pagar"]),
          ultimosMeses: z.number().int().optional(),
          ano: z.number().int().optional(),
          mes: z.number().int().optional(),
          agruparPor: z.enum(["mes", "categoria", "situacao"]).optional(),
        }),
        execute: async (args) => analisarFinanceiro(empresa, args),
      }),
      buscar_tabelas: tool({
        description:
          "Busca no Índice Semântico completo do ERP (estoque, kardex, compras, produção, OS, comissões, contratos, etc.) as tabelas e colunas mais relevantes para uma pergunta.",
        inputSchema: z.object({ pergunta: z.string() }),
        execute: async ({ pergunta }) => ({
          contexto: formatSchemaContext(searchSchemaIndex(empresa.id, pergunta, 5)),
        }),
      }),
      vendas_por_mes: tool({
        description: "Retorna vendas (pedidos e valor total) mês a mês para um ano.",
        inputSchema: z.object({
          ano: z.number().int().optional().describe(`Ano desejado (padrão ${currentYear})`),
        }),
        execute: async ({ ano }) => vendasPorMes(empresa, ano ?? currentYear),
      }),
      top_clientes: tool({
        description: "Retorna o ranking dos maiores clientes por faturamento em um ano.",
        inputSchema: z.object({
          ano: z.number().int().optional().describe(`Ano desejado (padrão ${currentYear})`),
          limite: z.number().int().min(1).max(50).optional().describe("Quantidade de clientes (padrão 10)"),
        }),
        execute: async ({ ano, limite }) => topClientes(empresa, ano ?? currentYear, limite ?? 10),
      }),
      top_produtos: tool({
        description: "Retorna o ranking dos produtos mais vendidos por valor em um ano.",
        inputSchema: z.object({
          ano: z.number().int().optional().describe(`Ano desejado (padrão ${currentYear})`),
          limite: z.number().int().min(1).max(50).optional().describe("Quantidade de produtos (padrão 10)"),
        }),
        execute: async ({ ano, limite }) => topProdutos(empresa, ano ?? currentYear, limite ?? 10),
      }),
      caixa_por_mes: tool({
        description: "Retorna entradas e saídas mensais do caixa (por data de pagamento) em um ano.",
        inputSchema: z.object({
          ano: z.number().int().optional().describe(`Ano desejado (padrão ${currentYear})`),
        }),
        execute: async ({ ano }) => caixaPorMes(empresa, ano ?? currentYear),
      }),
      contas_receber: tool({
        description: "Retorna o resumo de contas a receber (títulos vencidos e a vencer).",
        inputSchema: z.object({}),
        execute: async () => contasReceberResumo(empresa),
      }),
      contas_pagar: tool({
        description: "Retorna o resumo de contas a pagar (títulos vencidos e a vencer).",
        inputSchema: z.object({}),
        execute: async () => contasPagarResumo(empresa),
      }),
      kardex_produto: tool({
        description: "Retorna o Kardex real (entradas de Compra1 e saídas de Venda1) de um produto por nome ou código.",
        inputSchema: z.object({ busca: z.string().describe("Código ou parte do nome do produto") }),
        execute: async ({ busca }) => getKardexProduto(empresa, busca),
      }),
      curva_abc: tool({
        description: "Retorna a Curva ABC de produtos por faturamento no ano.",
        inputSchema: z.object({ ano: z.number().int().optional() }),
        execute: async ({ ano }) => getCurvaABCProdutos(empresa, ano ?? currentYear),
      }),
      inadimplencia_clientes: tool({
        description: "Retorna inadimplência real por cliente (títulos vencidos em Receber).",
        inputSchema: z.object({ limite: z.number().int().min(1).max(200).optional() }),
        execute: async ({ limite }) => getInadimplenciaClientes(empresa, limite ?? 30),
      }),
      comissoes_resumo: tool({
        description: "Retorna comissões recentes da tabela Comissao.",
        inputSchema: z.object({ limite: z.number().int().min(1).max(100).optional() }),
        execute: async ({ limite }) => getComissoesResumo(empresa, limite ?? 25),
      }),
      contratos_resumo: tool({
        description: "Retorna contratos recentes da tabela Contrato.",
        inputSchema: z.object({ limite: z.number().int().min(1).max(100).optional() }),
        execute: async ({ limite }) => getContratosResumo(empresa, limite ?? 25),
      }),
      compras_recentes: tool({
        description: "Retorna compras recentes (Compra + Fornec).",
        inputSchema: z.object({ limite: z.number().int().min(1).max(100).optional() }),
        execute: async ({ limite }) => getComprasRecentes(empresa, limite ?? 25),
      }),
      rejeicao_sefaz: tool({
        description:
          "Diagnostica rejeições da SEFAZ relacionadas a CFOP, CST, CSOSN, IE, duplicidade, certificado, CC-e, inutilização, contingência, devolução, DIFAL, CEST, NCM e GTIN. Se numeroVenda for informado, inspeciona a venda real. Se auditarCadastro for true, executa auditoria fiscal pré-emissão.",
        inputSchema: z.object({
          pergunta: z.string(),
          numeroVenda: z.number().int().optional(),
          auditarCadastro: z.boolean().optional(),
        }),
        execute: async ({ pergunta, numeroVenda, auditarCadastro }) => {
          if (auditarCadastro) return { auditoria: await auditarCadastroFiscal(empresa) };
          if (numeroVenda) return { diagnostico: await diagnosticarFiscalVenda(empresa, numeroVenda) };
          return { guia: formatRejeicoesMarkdown(buscarRejeicaoSefaz(pergunta)) };
        },
      }),
      esquema: tool({
        description:
          "Lista colunas de tabelas. Informe 'busca' (parte do nome da tabela) para filtrar; sem busca lista só nomes de tabelas.",
        inputSchema: z.object({ busca: z.string().optional() }),
        execute: async ({ busca }) => {
          if (!busca) {
            return readOnlyQuery(
              empresa,
              "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME"
            );
          }
          return readOnlyQuery(
            empresa,
            "SELECT TOP 150 TABLE_NAME, COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME LIKE @b ORDER BY TABLE_NAME, ORDINAL_POSITION",
            { b: `%${busca}%` }
          );
        },
      }),
      consultar: tool({
        description: "Executa um SELECT (somente leitura, máx. 200 linhas) no banco SQL Server.",
        inputSchema: z.object({ sql: z.string().describe("Uma única instrução SELECT (T-SQL)") }),
        execute: async ({ sql }) => {
          try {
            return { linhas: await readOnlyQuery(empresa, sql, {}, 200, { strictAllowlist: true }) };
          } catch (e) {
            return { erro: e instanceof Error ? e.message : String(e) };
          }
        },
      }),
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({ stream: result.stream }),
  });
}

function localLumiResponse(
  target: DbTarget,
  aiCfg: { baseUrl: string; model: string; apiKey: string },
  messages: UIMessage[],
  aiNotes = ""
) {
  const last = [...messages].reverse().find((m) => m.role === "user");
  const pergunta = (last?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
  const currentYear = new Date().getFullYear();

  // Memória de conversa (últimos 3 turnos antes da pergunta atual)
  const historyLines = messages
    .slice(0, -1)
    .slice(-6)
    .map((m) => {
      const txt = (m.parts ?? [])
        .map((p) => (p.type === "text" ? p.text : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 180);
      if (!txt) return "";
      return `${m.role === "user" ? "Usuario" : "Lia"}: ${txt}`;
    })
    .filter(Boolean);
  const memoryCtx = historyLines.length
    ? `\nContexto recente da conversa:\n${historyLines.join("\n")}\n`
    : "";
  const notesCtx = aiNotes.trim()
    ? `\nNotas de negocio desta empresa:\n${aiNotes.trim().slice(0, 1200)}\n`
    : "";

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const say = (id: string, text: string) => {
        writer.write({ type: "text-start", id });
        writer.write({ type: "text-delta", id, delta: text });
        writer.write({ type: "text-end", id });
      };

      const callLocal = async (system: string, user: string, maxTokens = 260): Promise<string> => {
        const isOllama = aiCfg.baseUrl.includes(":11434");
        if (isOllama) {
          const ollamaBase = aiCfg.baseUrl.replace(/\/v1\/?$/, "");
          const res = await fetch(`${ollamaBase}/api/chat`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(aiCfg.apiKey ? { Authorization: `Bearer ${aiCfg.apiKey}` } : {}),
            },
            body: JSON.stringify({
              model: aiCfg.model,
              stream: false,
              think: false,
              options: { num_predict: maxTokens, temperature: 0.1 },
              messages: [
                { role: "system", content: system },
                { role: "user", content: user },
              ],
            }),
          });
          if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
          const data = (await res.json()) as { message?: { content?: string } };
          return (data.message?.content ?? "").trim();
        }

        // Fallback genérico OpenAI-compatible (vLLM / llama.cpp)
        const res = await fetch(`${aiCfg.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(aiCfg.apiKey ? { Authorization: `Bearer ${aiCfg.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: aiCfg.model,
            temperature: 0.1,
            max_tokens: maxTokens,
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
          }),
        });
        if (!res.ok) throw new Error(`Servidor local HTTP ${res.status}`);
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        return (data.choices?.[0]?.message?.content ?? "").trim();
      };

      try {
        // Interceptação determinística para propostas / orçamentos (Requisi e Requisi1)
        const qNormPre = pergunta.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

        // Interceptação determinística para estoque negativo / zerado / abaixo do mínimo (Produto.Estoque)
        if (/estoque/.test(qNormPre) && /negativ|zerad|sem\s+estoque|abaixo\s+do\s+(?:estoque\s+)?minim|estoque\s+minim|faltando/.test(qNormPre)) {
          const modo = /negativ/.test(qNormPre)
            ? "negativo"
            : /minim/.test(qNormPre)
              ? "abaixo_minimo"
              : "zerado";
          const res = await consultarEstoque(target, { modo, limite: 5000 });
          say("t1", formatEstoqueMarkdown(res));
          return;
        }

        // Interceptação determinística para Auditoria Fiscal Pré-Emissão e Rejeições SEFAZ / Base Fiscal Soft Line
        if (/auditoria\s+fiscal|pre[- ]?emiss|clientes?\s+sem\s+(?:uf|ie)|produtos?\s+sem\s+ncm/.test(qNormPre)) {
          say("t1", await auditarCadastroFiscal(target));
          return;
        }
        if (/rejei|\bcfop\b|\bcst\b|\bcsosn\b|\bdifal\b|\bcest\b|\bncm\b|\bgtin\b|\bean\b|nao contribuinte|inscricao estadual|duplicid|denegad|carta de corre|\bcc-?e\b|inutiliz|contingenc|devoluc.*(?:nota|nf)|certificado.*(?:vencid|expirad|invalid)|status codigo\s*\d{3}|\b(204|209|210|225|228|233|234|280|290|302|501|508|510|521|528|539|590|591|600|610|611|694|703|725|728|778|794|806|866|869|882)\b/.test(qNormPre)) {
          const vendaNumMatch = qNormPre.match(/(?:venda|pedido|nf(?:-?e)?)\D{0,10}(\d{3,8})/);
          if (vendaNumMatch && /diagnost|analis|verific|confer|item|venda\s+\d|pedido\s+\d/.test(qNormPre)) {
            say("t1", await diagnosticarFiscalVenda(target, Number(vendaNumMatch[1])));
            return;
          }
          say("t1", formatRejeicoesMarkdown(buscarRejeicaoSefaz(pergunta)));
          return;
        }

        // Interceptação determinística dos novos módulos ERP (P2.12)
        if (/kardex/.test(qNormPre)) {
          const termo = pergunta
            .replace(/.*kardex/i, "")
            .replace(/^[\s:,-]*(?:do|da|de|o|a|produto|cod(?:pro)?|c[óo]digo)[\s:,-]*/i, "")
            .replace(/^(?:do|da|de|o|a|produto|cod(?:pro)?|c[óo]digo)[\s:,-]*/i, "")
            .replace(/[?!.]+$/g, "")
            .trim();
          if (termo) {
            const res = await getKardexProduto(target, termo);
            say("t1", formatKardexMarkdown(res));
            return;
          }
        }
        if (/curva\s*abc|\babc\b/.test(qNormPre)) {
          const anoMatch = qNormPre.match(/\b(20\d{2})\b/);
          const ano = anoMatch ? Number(anoMatch[1]) : currentYear;
          const rows = await getCurvaABCProdutos(target, ano);
          say("t1", formatCurvaABCMarkdown(ano, rows));
          return;
        }
        if (/inadimpl|atrasad|vencid.*cliente|cliente.*vencid/.test(qNormPre)) {
          const rows = await getInadimplenciaClientes(target, 50);
          say("t1", formatInadimplenciaMarkdown(rows));
          return;
        }
        if (/comiss[aoe]/.test(qNormPre)) {
          const rows = await getComissoesResumo(target, 30);
          say("t1", formatComissoesMarkdown(rows));
          return;
        }
        if (/contrato/.test(qNormPre)) {
          const rows = await getContratosResumo(target, 30);
          say("t1", formatContratosMarkdown(rows));
          return;
        }
        if (/compra/.test(qNormPre) && !/ultima compra|sem compra/.test(qNormPre)) {
          const rows = await getComprasRecentes(target, 30);
          say("t1", formatComprasMarkdown(rows));
          return;
        }

        if (/propost|orcament/.test(qNormPre)) {
          const isUltima = /\b(ultima|ultimo|mais recente)\b/.test(qNormPre);
          const somenteAbertas = /\b(aberta|abertas|aberto|abertos|pendente|pendentes|pendencia)\b/.test(qNormPre);
          const estaSemana = /\b(nesta|esta|essa)\s+semana\b/.test(qNormPre);
          const numMatch = qNormPre.match(/(?:proposta|pedido|n[º°o]?)\s*(?:n[º°o]?|num(?:ero)?)?\s*[:#]?\s*(\d+)/);
          const empMatch = qNormPre.match(/empresa\D{0,8}(\d+)/);
          let dataInicio: string | undefined;
          if (estaSemana && !numMatch) {
            const d = new Date();
            const day = d.getDay(); // 0=Dom..6=Sáb
            const diff = day === 0 ? 6 : day - 1; // segunda-feira da semana atual
            d.setDate(d.getDate() - diff);
            dataInicio = d.toISOString().slice(0, 10);
          }
          const res = await consultarPropostas(target, {
            somenteAbertas: numMatch ? false : somenteAbertas,
            pedido: numMatch ? Number(numMatch[1]) : undefined,
            codEmp: empMatch ? Number(empMatch[1]) : undefined,
            dataInicio,
            limite: isUltima || numMatch ? 1 : estaSemana ? 50 : 10,
          });
          // Quando pergunta "esta semana" e não há propostas no período, traz as 5 mais recentes como contexto útil
          if (estaSemana && !numMatch && res.propostas.length === 0) {
            const fallback = await consultarPropostas(target, {
              somenteAbertas,
              codEmp: empMatch ? Number(empMatch[1]) : undefined,
              limite: 5,
            });
            const [yy, mm, dd] = (dataInicio ?? "").split("-");
            say(
              "t1",
              `Nenhuma proposta registrada nesta semana (desde **${dd}/${mm}/${yy}**).\n\n${formatPropostasMarkdown(fallback.propostas, fallback.itens, "As 5 propostas mais recentes para referência")}`
            );
            return;
          }
          // Quando pergunta "última proposta aberta", já carrega os itens de Requisi1!
          if (isUltima && !numMatch && res.propostas[0]) {
            const det = await consultarPropostas(target, { pedido: res.propostas[0].pedido, limite: 1 });
            res.itens = det.itens;
          }
          const titulo = numMatch
            ? "Proposta"
            : isUltima
              ? somenteAbertas
                ? "Última proposta em aberto"
                : "Última proposta registrada"
              : estaSemana
                ? "Propostas desta semana"
                : somenteAbertas
                  ? "Propostas em aberto"
                  : "Propostas mais recentes";
          say("t1", formatPropostasMarkdown(res.propostas, res.itens, titulo));
          return;
        }

        // Interceptação determinística para consulta de pedido/venda específica (evita que modelos 4B confundam com resumo anual)
        // Também reconhece linha colada diretamente da tabela (ex.: "10149 03/12/2026 12:02 ITALO BARBOSA VENDA R$ 2.016,51")
        const leadingNumPre = qNormPre.match(/^\s*#?(\d{3,8})\b/);
        const pedMatchPre = qNormPre.match(/(?:pedido|numped|n[º°o]?\s*ped(?:ido)?)\D{0,15}(\d+)/i);
        const venMatchPre =
          !pedMatchPre && !leadingNumPre && !/ultimos?\s+\d+/.test(qNormPre)
            ? qNormPre.match(/(?:venda|n[º°o]?\s*venda)\s*(?:n[º°o]?|num(?:ero)?)?\s*[:#]?\s*(\d+)/i)
            : null;
        if (pedMatchPre || venMatchPre || leadingNumPre) {
          const empMatchPre = qNormPre.match(/empresa\D{0,8}(\d+)/i);
          const codEmp = empMatchPre ? Number(empMatchPre[1]) : undefined;
          const targetNum = Number(pedMatchPre?.[1] ?? leadingNumPre?.[1] ?? venMatchPre?.[1]);
          const vendas = await getVendaPorPedidoOuNumero(target, {
            numPed: pedMatchPre || leadingNumPre ? targetNum : undefined,
            numero: venMatchPre ? targetNum : undefined,
            codEmp,
          });
          if (vendas.length) {
            say("t1", formatVendaDetalheMarkdown(vendas));
            return;
          }
          // Fallback: muitos pedidos/propostas (ex.: 10149) estão na tabela Requisi / Requisi1 e ainda não viraram Venda
          if (pedMatchPre || leadingNumPre) {
            const prop = await consultarPropostas(target, { pedido: targetNum, codEmp, limite: 1 });
            if (prop.propostas.length) {
              say("t1", formatPropostasMarkdown(prop.propostas, prop.itens, "Detalhes da Proposta / Pedido"));
              return;
            }
          }
          say(
            "t1",
            `Não encontrei nenhuma venda nem proposta/pedido para o ${venMatchPre ? `número de venda **${targetNum}**` : `pedido **${targetNum}**`}${codEmp !== undefined ? ` na empresa **${codEmp}**` : ""}.`
          );
          return;
        }

        // 1. Classificação de intenção via Lumi-4B (JSON enxuto)
        const routerPrompt = `Classifique a pergunta do usuario de um ERP em APENAS um JSON valido, sem markdown e sem explicacoes.
Opcoes de "tool":
- "dre": demonstrativo de resultado / DRE
- "relatorio_clientes": lista/carteira de clientes, codcli, endereco de entrega, ultima compra, telefone, clientes sem compra
- "movimentacao_cliente": toda a movimentacao, historico, vendas, titulos ou caixa de UM cliente especifico (preencha "busca" com o nome ou codigo)
- "vendas_analise": faturamento/vendas com filtro por dia da semana (0=Sabado,1=Domingo,2=Segunda,3=Terca,4=Quarta,5=Quinta,6=Sexta), ultimos X meses/dias ou agrupamento (total/data/mes/dia_semana/cliente/produto)
- "vendas_por_mes": faturamento ou vendas por mes do ano inteiro
- "top_clientes": maiores clientes / ranking de clientes por faturamento
- "top_produtos": produtos mais vendidos
- "caixa_por_mes": entradas, saidas, fluxo de caixa
- "contas_receber": contas a receber, titulos vencidos/a vencer de clientes
- "contas_pagar": contas a pagar, fornecedores
- "consulta_dinamica": QUALQUER outro dado do ERP (estoque, kardex, T_Movimentacao, compras, requisicoes, producao, servicos/OS, comissoes, contratos, consignacao, precos, entregas, etc.)
- "chat": apenas saudacao ou pergunta geral sem dados do banco

Formato exato:
{"tool":"<opcao>","ano":${currentYear},"ultimosMeses":0,"ultimosDias":0,"diasSemana":[],"agruparPor":"data","somenteSemCompra":false,"busca":""}${notesCtx}${memoryCtx}`;

        const rawRoute = await callLocal(routerPrompt, pergunta, 130);
        const jsonMatch = rawRoute.match(/\{[\s\S]*\}/);
        let route = {
          tool: "chat",
          ano: currentYear,
          ultimosMeses: 0,
          ultimosDias: 0,
          diasSemana: [] as number[],
          agruparPor: "data" as "total" | "data" | "mes" | "dia_semana" | "cliente" | "produto",
          somenteSemCompra: false,
          busca: "",
        };
        if (jsonMatch) {
          try {
            const p = JSON.parse(jsonMatch[0]) as Partial<typeof route>;
            if (p.tool) route.tool = String(p.tool);
            if (p.ano && Number.isFinite(Number(p.ano))) route.ano = Number(p.ano);
            if (p.ultimosMeses && Number.isFinite(Number(p.ultimosMeses))) route.ultimosMeses = Number(p.ultimosMeses);
            if (p.ultimosDias && Number.isFinite(Number(p.ultimosDias))) route.ultimosDias = Number(p.ultimosDias);
            if (Array.isArray(p.diasSemana)) route.diasSemana = p.diasSemana.map(Number).filter((n) => n >= 0 && n <= 6);
            if (p.agruparPor) route.agruparPor = p.agruparPor;
            if (typeof p.somenteSemCompra === "boolean") route.somenteSemCompra = p.somenteSemCompra;
            if (p.busca) route.busca = String(p.busca);
          } catch {
            // mantém chat
          }
        }

        // Reforço determinístico para dias da semana / períodos relativos (ajuda modelos 4B a não errar o código do dia)
        const qNorm = pergunta.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        const detectedDays: number[] = [];
        if (/sabado/.test(qNorm)) detectedDays.push(0);
        if (/domingo/.test(qNorm)) detectedDays.push(1);
        if (/segunda/.test(qNorm)) detectedDays.push(2);
        if (/terca/.test(qNorm)) detectedDays.push(3);
        if (/quarta/.test(qNorm)) detectedDays.push(4);
        if (/quinta/.test(qNorm)) detectedDays.push(5);
        if (/sexta/.test(qNorm)) detectedDays.push(6);
        if (detectedDays.length > 0 && /venda|faturamento|pedido|ticket/.test(qNorm)) {
          route.tool = "vendas_analise";
          route.diasSemana = detectedDays;
        }
        const mMeses = qNorm.match(/ultimos?\s+(\d+)\s+mes/);
        if (mMeses) route.ultimosMeses = Number(mMeses[1]);
        const mDias = qNorm.match(/ultimos?\s+(\d+)\s+dia/);
        if (mDias) route.ultimosDias = Number(mDias[1]);

        // 2. Execução determinística da ferramenta somente leitura no SQL Server
        const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        const narrar = async (titulo: string, dadosResumo: string, fallback: string) => {
          try {
            const txt = await callLocal(
              "Voce e o assistente executivo de um ERP em portugues do Brasil. Comente os dados em 2 frases curtas e objetivas. Use EXATAMENTE os valores fornecidos, sem inventar numeros.",
              `Pergunta: ${pergunta}\nDados (${titulo}):\n${dadosResumo}`,
              140
            );
            return txt || fallback;
          } catch {
            return fallback;
          }
        };

        switch (route.tool) {
          case "dre": {
            const dre = await getDRE(target);
            writer.write({ type: "tool-input-available", toolCallId: "lumi-dre", toolName: "dre", input: {} });
            writer.write({ type: "tool-output-available", toolCallId: "lumi-dre", output: dre });
            const resumo = dre
              .filter((l) => /^\(/.test(l.DRE))
              .map((l) => `${l.DRE}: ${brl(l.total)}`)
              .join("\n");
            say("t1", await narrar("DRE consolidado", resumo, "Aqui está o **DRE** consolidado, mês a mês:"));
            return;
          }
          case "relatorio_clientes": {
            const rows = await getRelatorioClientes(target, {
              busca: route.busca || undefined,
              somenteSemCompra: route.somenteSemCompra,
              limite: 2000,
            });
            const semCompra = rows.filter((r) => r.sem_compra).length;
            writer.write({
              type: "tool-input-available",
              toolCallId: "lumi-cli",
              toolName: "relatorio_clientes",
              input: {},
            });
            writer.write({ type: "tool-output-available", toolCallId: "lumi-cli", output: rows });
            const resumo = `Total exibido: ${rows.length} clientes | Sem compra (01/01/1990): ${semCompra} | Com compra: ${rows.length - semCompra}`;
            say(
              "t1",
              await narrar(
                "Relatório de Clientes",
                resumo,
                `Aqui está o **Relatório de Clientes** (**${rows.length.toLocaleString("pt-BR")}** registros).`
              )
            );
            return;
          }
          case "vendas_por_mes": {
            const rows = await vendasPorMes(target, route.ano);
            const total = rows.reduce((s, r) => s + r.total, 0);
            const pedidos = rows.reduce((s, r) => s + r.pedidos, 0);
            const md = toMarkdownTable(rows.map((r) => ({ mes: r.mes, pedidos: r.pedidos, total: r.total })));
            const intro = await narrar(
              `Vendas ${route.ano}`,
              `Total no ano: ${brl(total)} em ${pedidos} pedidos.`,
              `**Vendas por mês (${route.ano}):**`
            );
            say("t1", `${intro}\n\n${md}`);
            return;
          }
          case "top_clientes": {
            const rows = await topClientes(target, route.ano, 10);
            const md = toMarkdownTable(rows.map((r) => ({ cliente: r.nome, pedidos: r.pedidos, total: r.total })));
            const intro = await narrar(
              `Maiores clientes ${route.ano}`,
              rows.slice(0, 3).map((r, i) => `${i + 1}. ${r.nome}: ${brl(r.total)}`).join("\n"),
              `**Maiores clientes (${route.ano}):**`
            );
            say("t1", `${intro}\n\n${md}`);
            return;
          }
          case "top_produtos": {
            const rows = await topProdutos(target, route.ano, 10);
            const md = toMarkdownTable(rows.map((r) => ({ produto: r.nome, quantidade: r.qtd, total: r.total })));
            const intro = await narrar(
              `Produtos mais vendidos ${route.ano}`,
              rows.slice(0, 3).map((r, i) => `${i + 1}. ${r.nome}: ${brl(r.total)}`).join("\n"),
              `**Produtos mais vendidos (${route.ano}):**`
            );
            say("t1", `${intro}\n\n${md}`);
            return;
          }
          case "caixa_por_mes": {
            const rows = await caixaPorMes(target, route.ano);
            const md = toMarkdownTable(
              rows.map((r) => ({ mes: r.mes, entradas: r.entradas, saidas: r.saidas, saldo: r.entradas - r.saidas }))
            );
            const totE = rows.reduce((s, r) => s + r.entradas, 0);
            const totS = rows.reduce((s, r) => s + r.saidas, 0);
            const intro = await narrar(
              `Fluxo de caixa ${route.ano}`,
              `Entradas no ano: ${brl(totE)} | Saídas: ${brl(totS)} | Saldo: ${brl(totE - totS)}`,
              `**Movimento do caixa (${route.ano}):**`
            );
            say("t1", `${intro}\n\n${md}`);
            return;
          }
          case "movimentacao_cliente": {
            const termo =
              route.busca ||
              pergunta.replace(/.*?\bcliente\s+/i, "").replace(/[^\wÀ-ÿ\s]/g, "").trim();
            const data = await getMovimentacaoCliente(target, termo);
            if (!data.cliente) {
              say("t1", `Não encontrei nenhum cliente correspondente a **"${termo}"**.`);
              return;
            }
            const md = formatMovimentacaoMarkdown(data);
            const r = data.resumo;
            const resumo = `Cliente: ${data.cliente.nome} (#${data.cliente.codcli}) | Vendas concluídas: ${r.qtd_vendas} (${brl(r.total_vendas)}) | Títulos em Receber: ${r.qtd_titulos} (${brl(r.total_receber)}) | Entradas no Caixa: ${r.qtd_caixa} (${brl(r.total_caixa_entradas)})`;
            const intro = await narrar(
              "Movimentação do cliente",
              resumo,
              `Resumo da movimentação de **${data.cliente.nome}**:`
            );
            say("t1", `${intro}\n\n${md}`);
            return;
          }
          case "vendas_analise": {
            const res = await analisarVendas(target, {
              ano: route.ultimosMeses || route.ultimosDias ? undefined : route.ano,
              ultimosMeses: route.ultimosMeses || undefined,
              ultimosDias: route.ultimosDias || undefined,
              diasSemana: route.diasSemana.length ? route.diasSemana : undefined,
              agruparPor: route.agruparPor || "data",
              limite: 30,
            });
            const resumo = `Período: ${res.descricaoPeriodo} | Dias: ${res.filtroDias} | Total pedidos: ${res.resumo.pedidos} | Faturamento total: ${brl(res.resumo.faturamento)} | Ticket médio: ${brl(res.resumo.ticket_medio)}`;
            const intro = await narrar(
              "Análise de vendas",
              resumo,
              `Resultado para **${res.filtroDias}** (${res.descricaoPeriodo}): **${brl(res.resumo.faturamento)}** em **${res.resumo.pedidos}** pedido(s).`
            );
            const md = res.linhas.length
              ? `\n\n${toMarkdownTable(res.linhas)}`
              : `\n\n_Nenhum pedido concluído encontrado para ${res.filtroDias} no período (${res.descricaoPeriodo})._`;
            say("t1", `${intro}${md}`);
            return;
          }
          case "consulta_dinamica": {
            const relevant = searchSchemaIndex(target.id, pergunta, 4);
            if (!relevant.length) {
              say(
                "t1",
                "Não encontrei tabelas relacionadas a essa pergunta no Índice Semântico desta empresa. Peça ao administrador para clicar em **Reindexar catálogo** em Administração."
              );
              return;
            }
            const schemaCtx = formatSchemaContext(relevant);
            const sqlPrompt = `Voce gera UMA UNICA consulta SQL Server (T-SQL) somente leitura.
Retorne APENAS a instrucao SELECT (sem explicacoes, sem markdown, sem ponto e virgula).
Use sempre TOP 20 e somente colunas existentes abaixo:

${schemaCtx}`;
            const rawSql = await callLocal(sqlPrompt, pergunta, 180);
            const cleanedSql = rawSql
              .replace(/```sql|```/gi, "")
              .replace(/;[\s\S]*$/, "")
              .trim();
            try {
              const rows = await readOnlyQuery(target, cleanedSql, {}, 30, { strictAllowlist: true });
              const md = toMarkdownTable(rows);
              const intro = await narrar(
                `Consulta em ${relevant.map((t) => t.name).join(", ")}`,
                `Retornou ${rows.length} registro(s). Amostra: ${JSON.stringify(rows.slice(0, 3)).slice(0, 300)}`,
                `Encontrei **${rows.length}** registro(s) nas tabelas consultadas:`
              );
              say("t1", `${intro}\n\n${md}`);
            } catch (err) {
              say(
                "t1",
                `Consultei o Índice Semântico (${relevant.map((t) => `\`${t.name}\``).join(", ")}), mas não consegui executar uma consulta segura automaticamente para essa pergunta (${err instanceof Error ? err.message : "erro"}). Tente detalhar o nome do produto, período ou código.`
              );
            }
            return;
          }
          case "contas_receber": {
            const rows = await contasReceberResumo(target);
            const md = toMarkdownTable(rows);
            const totVal = rows.reduce((s, r) => s + Number(r.total), 0);
            const totTit = rows.reduce((s, r) => s + Number(r.titulos), 0);
            const resumo =
              `TOTAL GERAL: ${totTit} títulos, ${brl(totVal)}\n` +
              rows.map((r) => `${r.situacao}: ${r.titulos} títulos, ${brl(Number(r.total))}`).join("\n");
            const intro = await narrar("Contas a receber", resumo, "**Resumo de contas a receber:**");
            say("t1", `${intro}\n\n${md}`);
            return;
          }
          case "contas_pagar": {
            const rows = await contasPagarResumo(target);
            const md = toMarkdownTable(rows);
            const totVal = rows.reduce((s, r) => s + Number(r.total), 0);
            const totTit = rows.reduce((s, r) => s + Number(r.titulos), 0);
            const resumo =
              `TOTAL GERAL: ${totTit} títulos, ${brl(totVal)}\n` +
              rows.map((r) => `${r.situacao}: ${r.titulos} títulos, ${brl(Number(r.total))}`).join("\n");
            const intro = await narrar("Contas a pagar", resumo, "**Resumo de contas a pagar:**");
            say("t1", `${intro}\n\n${md}`);
            return;
          }
          default: {
            const reply = await callLocal(
              "Voce e a Lia, assistente executiva somente leitura do Enterprise ERP (Soft Line Sistemas). Responda em portugues do Brasil de forma curta e util. Diga que pode consultar DRE, propostas, relatorio de clientes, vendas, estoque, caixa, contas a receber e contas a pagar.",
              pergunta,
              180
            );
            say("t1", reply || "Posso consultar DRE, relatório de clientes, vendas, caixa, contas a receber e a pagar.");
          }
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const isDbErr = /Failed to connect|ETIMEDOUT|ELOGIN|ENOTFOUND|ECONNREFUSED.*(1433|6973)|RequestError|ConnectionError/i.test(msg);
        say(
          "t1",
          isDbErr
            ? `Não consegui conectar ao banco SQL Server: ${msg}\n\nVerifique se o servidor de banco está ligado, acessível na rede/VPN e se host, porta e credenciais estão corretos em **Administração**.`
            : `Não consegui obter resposta do servidor local (${aiCfg.model}): ${msg}`
        );
      }
    },
  });

  return createUIMessageStreamResponse({ stream });
}

function securityBlockedResponse(message: string) {
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: "text-start", id: "sec" });
      writer.write({ type: "text-delta", id: "sec", delta: message });
      writer.write({ type: "text-end", id: "sec" });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

function offlineResponse(target: DbTarget, messages: UIMessage[]) {
  const last = [...messages].reverse().find((m) => m.role === "user");
  const pergunta = (last?.parts ?? []).map((p) => (p.type === "text" ? p.text : "")).join(" ");

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const say = (id: string, text: string) => {
        writer.write({ type: "text-start", id });
        writer.write({ type: "text-delta", id, delta: text });
        writer.write({ type: "text-end", id });
      };
      try {
        const r = await answerOffline(target, pergunta);
        if (r.kind === "dre") {
          const toolCallId = "off-dre";
          writer.write({ type: "tool-input-available", toolCallId, toolName: "dre", input: {} });
          writer.write({ type: "tool-output-available", toolCallId, output: await getDRE(target) });
          say("t1", r.text);
        } else if (r.kind === "clientes") {
          const toolCallId = "off-clientes";
          writer.write({ type: "tool-input-available", toolCallId, toolName: "relatorio_clientes", input: {} });
          writer.write({ type: "tool-output-available", toolCallId, output: r.rows });
          say("t1", r.text);
        } else if (r.kind === "movimentacao") {
          say("t1", r.text);
        } else if (r.kind === "sql") {
          const toolCallId = "off-sql";
          writer.write({ type: "tool-input-available", toolCallId, toolName: "consultar", input: { sql: r.sql } });
          writer.write({ type: "tool-output-available", toolCallId, output: { linhas: r.rows } });
          say("t1", `${r.text}\n\n${toMarkdownTable(r.rows)}`);
        } else {
          say("t1", r.text);
        }
      } catch (e) {
        say("t1", `Não consegui consultar o banco: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
  });
  return createUIMessageStreamResponse({ stream });
}
