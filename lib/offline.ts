import { readOnlyQuery, type DbTarget } from "./db";
import { getRelatorioClientes, type ClienteRelatorio } from "./clientes";
import { getMovimentacaoCliente, type MovimentacaoCliente } from "./movimentacao";
import { analisarVendas } from "./analytics";
import { formatVendaDetalheMarkdown, getVendaPorPedidoOuNumero } from "./vendas-detalhe";
import { consultarPropostas, formatPropostasMarkdown } from "./propostas";
import { consultarEstoque, formatEstoqueMarkdown } from "./estoque";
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
} from "./modules-erp";
import {
  auditarCadastroFiscal,
  buscarRejeicaoSefaz,
  diagnosticarFiscalVenda,
  formatRejeicoesMarkdown,
} from "./fiscal";

// Modo "sem IA": interpreta a pergunta por palavras-chave e executa consultas
// pré-definidas e somente leitura. Usado quando não há AI_API_KEY configurada.

export type OfflineResult =
  | { kind: "dre"; text: string }
  | { kind: "clientes"; text: string; rows: ClienteRelatorio[] }
  | { kind: "movimentacao"; text: string; data: MovimentacaoCliente }
  | { kind: "text"; text: string }
  | { kind: "sql"; text: string; sql: string; rows: Record<string, unknown>[] };

const MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MES_NOME = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const MONEY = new Set(["total", "valor", "entradas", "saidas", "saldo", "ticket_medio", "total_vencido", "total_locado"]);

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function parsePeriodo(q: string) {
  const ano = q.match(/\b(20\d{2})\b/)?.[1];
  const mesNome = MESES.findIndex((m) => new RegExp(`\\b${m}\\b`).test(q));
  const mesNum = q.match(/\b(0?[1-9]|1[0-2])\s*\/\s*20\d{2}\b/)?.[1];
  return {
    ano: ano ? Number(ano) : new Date().getFullYear(),
    mes: mesNome >= 0 ? mesNome + 1 : mesNum ? Number(mesNum) : null,
  };
}

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function cell(col: string, v: unknown): string {
  if (v === null || v === undefined) return "–";
  if (col === "mes" && typeof v === "number") return MES_NOME[v - 1] ?? String(v);
  if (typeof v === "number") return MONEY.has(col) ? brl(v) : v.toLocaleString("pt-BR");
  if (v instanceof Date) return v.toLocaleDateString("pt-BR");
  return String(v).replace(/\|/g, "/").replace(/\s+/g, " ").slice(0, 70);
}

export function toMarkdownTable(rows: Record<string, unknown>[]): string {
  if (!rows.length) return "_Nenhum registro encontrado para esse filtro._";
  const cols = Object.keys(rows[0]);
  const head = `| ${cols.map((c) => c.replace(/_/g, " ")).join(" | ")} |\n| ${cols
    .map((c) => (typeof rows[0][c] === "number" ? "---:" : "---"))
    .join(" | ")} |`;
  const body = rows.map((r) => `| ${cols.map((c) => cell(c, r[c])).join(" | ")} |`).join("\n");
  return `${head}\n${body}`;
}

const AJUDA = `Estou no **modo consulta direta** (sem chave de IA configurada). Respondo perguntas comuns direto do banco, somente leitura. Experimente:

- **Relatório de clientes** — "relatório de clientes com última compra e endereço de entrega" · "clientes sem compra"
- **DRE** — "mostre o DRE"
- **Vendas** — "vendas por mês em 2026" · "vendas de novembro de 2026"
- **Maiores clientes** — "maiores clientes em 2026"
- **Produtos** — "produtos mais vendidos"
- **Caixa** — "entradas e saídas do caixa em dezembro de 2026"
- **Contas a receber / a pagar** — "contas a receber" · "contas a pagar"

Para perguntas livres, configure uma chave de IA (\`AI_API_KEY\`).`;

export async function answerOffline(target: DbTarget, pergunta: string): Promise<OfflineResult> {
  const q = norm(pergunta);
  const { ano, mes } = parsePeriodo(q);
  const periodo = mes ? `${MES_NOME[mes - 1]}/${ano}` : String(ano);
  const params = mes ? { ano, mes } : { ano };

  const run = async (text: string, sql: string, p: Record<string, unknown>): Promise<OfflineResult> => {
    const rows = await readOnlyQuery(target, sql, p);
    return { kind: "sql", text, sql, rows };
  };

  if (/\bdre\b|demonstrativo|resultado do exercicio/.test(q)) {
    return { kind: "dre", text: "Aqui está o **DRE** consolidado, mês a mês:" };
  }

  if (/auditoria\s+fiscal|pre[- ]?emiss|clientes?\s+sem\s+(?:uf|ie)|produtos?\s+sem\s+ncm/.test(q)) {
    return { kind: "text", text: await auditarCadastroFiscal(target) };
  }

  if (/rejei|\bcfop\b|\bcst\b|\bcsosn\b|\bdifal\b|\bcest\b|\bncm\b|\bgtin\b|\bean\b|nao contribuinte|inscricao estadual|duplicid|denegad|carta de corre|\bcc-?e\b|inutiliz|contingenc|devoluc.*(?:nota|nf)|certificado.*(?:vencid|expirad|invalid)|\b(204|209|210|225|228|233|234|280|290|302|501|508|510|521|528|539|590|591|600|610|611|694|703|725|728|778|794|806|866|869|882)\b/.test(q)) {
    const vendaNumMatch = q.match(/(?:venda|pedido|nf(?:-?e)?)\D{0,10}(\d{3,8})/);
    if (vendaNumMatch && /diagnost|analis|verific|confer|item|venda\s+\d|pedido\s+\d/.test(q)) {
      return { kind: "text", text: await diagnosticarFiscalVenda(target, Number(vendaNumMatch[1])) };
    }
    return { kind: "text", text: formatRejeicoesMarkdown(buscarRejeicaoSefaz(pergunta)) };
  }

  if (/estoque/.test(q) && /negativ|zerad|sem\s+estoque|abaixo\s+do\s+(?:estoque\s+)?minim|estoque\s+minim|faltando/.test(q)) {
    const modo = /negativ/.test(q)
      ? "negativo"
      : /minim/.test(q)
        ? "abaixo_minimo"
        : "zerado";
    const res = await consultarEstoque(target, { modo, limite: 5000 });
    return { kind: "text", text: formatEstoqueMarkdown(res) };
  }

  if (/kardex/.test(q)) {
    const termo = pergunta
      .replace(/.*kardex/i, "")
      .replace(/^[\s:,-]*(?:do|da|de|o|a|produto|cod(?:pro)?|c[óo]digo)[\s:,-]*/i, "")
      .replace(/^(?:do|da|de|o|a|produto|cod(?:pro)?|c[óo]digo)[\s:,-]*/i, "")
      .replace(/[?!.]+$/g, "")
      .trim();
    if (termo) {
      const res = await getKardexProduto(target, termo);
      return { kind: "text", text: formatKardexMarkdown(res) };
    }
  }

  if (/curva\s*abc|\babc\b/.test(q)) {
    const rows = await getCurvaABCProdutos(target, ano);
    return { kind: "text", text: formatCurvaABCMarkdown(ano, rows) };
  }

  if (/inadimpl|atrasad|vencid.*cliente|cliente.*vencid/.test(q)) {
    const rows = await getInadimplenciaClientes(target, 50);
    return { kind: "text", text: formatInadimplenciaMarkdown(rows) };
  }

  if (/comiss[aoe]/.test(q)) {
    const rows = await getComissoesResumo(target, 30);
    return { kind: "text", text: formatComissoesMarkdown(rows) };
  }

  if (/contrato/.test(q)) {
    const rows = await getContratosResumo(target, 30);
    return { kind: "text", text: formatContratosMarkdown(rows) };
  }

  if (/compra/.test(q) && !/ultima compra|sem compra/.test(q)) {
    const rows = await getComprasRecentes(target, 30);
    return { kind: "text", text: formatComprasMarkdown(rows) };
  }

  if (/propost|orcament/.test(q)) {
    const isUltima = /\b(ultima|ultimo|mais recente)\b/.test(q);
    const somenteAbertas = /\b(aberta|abertas|aberto|abertos|pendente|pendentes|pendencia)\b/.test(q);
    const numMatch = q.match(/(?:proposta|pedido|n[º°o]?)\D{0,10}(\d+)/);
    const res = await consultarPropostas(target, {
      somenteAbertas: numMatch ? false : somenteAbertas,
      pedido: numMatch ? Number(numMatch[1]) : undefined,
      limite: isUltima || numMatch ? 1 : 10,
    });
    const titulo = numMatch
      ? "Proposta"
      : isUltima
        ? somenteAbertas
          ? "Última proposta em aberto"
          : "Última proposta registrada"
        : somenteAbertas
          ? "Propostas em aberto"
          : "Propostas mais recentes";
    return { kind: "text", text: formatPropostasMarkdown(res.propostas, res.itens, titulo) };
  }

  // Busca específica por número de pedido ou número de venda (ex.: "pedido 2243 empresa 1")
  const leadingNum = q.match(/^\s*#?(\d{3,8})\b/);
  const pedMatch = q.match(/(?:pedido|numped|n[º°o]?\s*ped(?:ido)?)\D{0,15}(\d+)/i);
  const venMatch =
    !pedMatch && !leadingNum
      ? q.match(/(?:venda|nota\s*fiscal|n[º°o]?\s*venda)\s*(?:n[º°o]?|num(?:ero)?)?\s*[:#]?\s*(\d+)/i)
      : null;
  if (pedMatch || venMatch || leadingNum) {
    const empMatch = q.match(/empresa\D{0,8}(\d+)/i);
    const codEmp = empMatch ? Number(empMatch[1]) : undefined;
    const targetNum = Number(pedMatch?.[1] ?? leadingNum?.[1] ?? venMatch?.[1]);
    const vendas = await getVendaPorPedidoOuNumero(target, {
      numPed: pedMatch || leadingNum ? targetNum : undefined,
      numero: venMatch ? targetNum : undefined,
      codEmp,
    });
    if (vendas.length) {
      return { kind: "text", text: formatVendaDetalheMarkdown(vendas) };
    }
    if (pedMatch || leadingNum) {
      const prop = await consultarPropostas(target, { pedido: targetNum, codEmp, limite: 1 });
      if (prop.propostas.length) {
        return {
          kind: "text",
          text: formatPropostasMarkdown(prop.propostas, prop.itens, "Detalhes da Proposta / Pedido"),
        };
      }
    }
    return {
      kind: "text",
      text: `Não encontrei nenhuma venda nem proposta/pedido para o ${venMatch ? `número de venda **${targetNum}**` : `pedido **${targetNum}**`}${codEmp !== undefined ? ` na empresa **${codEmp}**` : ""}.`,
    };
  }

  // Movimentação completa de um cliente específico (ex.: "toda a movimentação do cliente italo")
  const movMatch = q.match(/movimenta[cç][aã]o(?:\s+d[oa])?(?:\s+cliente)?\s+([a-z0-9\s]{2,40})/i);
  if (movMatch) {
    const termo = movMatch[1].replace(/\b(toda|todo|do|da|de|cliente|o|a)\b/g, " ").replace(/\s+/g, " ").trim();
    if (termo) {
      const data = await getMovimentacaoCliente(target, termo);
      return {
        kind: "movimentacao",
        text: data.cliente
          ? formatMovimentacaoMarkdown(data)
          : `Não encontrei nenhum cliente correspondente a **"${termo}"**.`,
        data,
      };
    }
  }

  if (
    /codcli|endereco de entrega|ultima compra|sem compra|carteira de cliente/.test(q) ||
    (/cliente/.test(q) && /(relatorio|telefone|entrega|lista|cadastro|todos)/.test(q))
  ) {
    const somenteSemCompra = /sem compra|nunca comprar|1990/.test(q);
    const rows = await getRelatorioClientes(target, { somenteSemCompra, limite: 2000 });
    return {
      kind: "clientes",
      text: somenteSemCompra
        ? `Encontrei **${rows.length.toLocaleString("pt-BR")} clientes sem compra registrada** (data definida como \`01/01/1990\`). Você pode filtrar e exportar em CSV diretamente abaixo:`
        : `Aqui está o **Relatório de Clientes** (**${rows.length.toLocaleString("pt-BR")} registros**) com código, nome, endereço de entrega, data da última compra (\`01/01/1990\` quando sem compra) e telefone:`,
      rows,
    };
  }

  if (/cliente/.test(q) && /(maior|top|melhor|ranking|faturamento|compr)/.test(q)) {
    return run(
      `**Maiores clientes por faturamento** — ${periodo}:`,
      `SELECT TOP 10 c.Cliente AS cliente, COUNT(*) AS pedidos, SUM(v.Total) AS total
       FROM Venda v JOIN CLIENTEs c ON c.CodCli = v.Codcli
       WHERE v.Status = 'VENDA' AND YEAR(v.Data) = @ano ${mes ? "AND MONTH(v.Data) = @mes" : ""}
       GROUP BY c.CodCli, c.Cliente ORDER BY total DESC`,
      params
    );
  }

  if (/produto|item|mercadoria/.test(q) && /(vendid|vend|maior|top|ranking)/.test(q)) {
    return run(
      `**Produtos mais vendidos** — ${periodo}:`,
      `SELECT TOP 10 p.Produto AS produto, SUM(i.Qtd) AS quantidade, SUM(i.Qtd * i.Preco) AS total
       FROM Venda1 i JOIN Venda v ON v.Numero = i.Numero JOIN Produto p ON p.CodPro = i.Codpro
       WHERE v.Status = 'VENDA' AND YEAR(v.Data) = @ano ${mes ? "AND MONTH(v.Data) = @mes" : ""}
       GROUP BY p.CodPro, p.Produto ORDER BY total DESC`,
      params
    );
  }

  if (/caixa|entrada|saida|fluxo|saldo|financeiro/.test(q)) {
    return run(
      `**Movimento do caixa** (por data de pagamento) — ${periodo}:`,
      `SELECT MONTH(Pagamento) AS mes, SUM(Credito) AS entradas, SUM(Debito) AS saidas, SUM(Credito) - SUM(Debito) AS saldo
       FROM Caixa WHERE Pagamento IS NOT NULL AND YEAR(Pagamento) = @ano ${mes ? "AND MONTH(Pagamento) = @mes" : ""}
       GROUP BY MONTH(Pagamento) ORDER BY mes`,
      params
    );
  }

  if (/(receber|inadimpl|recebimento)/.test(q)) {
    return run(
      "**Contas a receber** — títulos da tabela Receber por vencimento (a regra de baixa/status depende do ERP; valide antes de usar como inadimplência):",
      `SELECT CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END AS situacao,
              COUNT(*) AS titulos, SUM(Valor) AS total
       FROM Receber GROUP BY CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END`,
      {}
    );
  }

  if (/(pagar|fornecedor|despesa)/.test(q)) {
    return run(
      "**Contas a pagar** — títulos da tabela pagar por vencimento (a regra de baixa/status depende do ERP):",
      `SELECT CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END AS situacao,
              COUNT(*) AS titulos, SUM(Valor) AS total
       FROM pagar GROUP BY CASE WHEN Vencimento < CAST(GETDATE() AS date) THEN 'Vencidos' ELSE 'A vencer' END`,
      {}
    );
  }

  if (/venda|faturamento|receita|vendeu/.test(q)) {
    const dias: number[] = [];
    if (/sabado/.test(q)) dias.push(0);
    if (/domingo/.test(q)) dias.push(1);
    if (/segunda/.test(q)) dias.push(2);
    if (/terca/.test(q)) dias.push(3);
    if (/quarta/.test(q)) dias.push(4);
    if (/quinta/.test(q)) dias.push(5);
    if (/sexta/.test(q)) dias.push(6);
    const mMeses = q.match(/ultimos?\s+(\d+)\s+mes/);
    const mDias = q.match(/ultimos?\s+(\d+)\s+dia/);
    if (dias.length || mMeses || mDias) {
      const res = await analisarVendas(target, {
        ultimosMeses: mMeses ? Number(mMeses[1]) : undefined,
        ultimosDias: mDias ? Number(mDias[1]) : undefined,
        ano: mMeses || mDias ? undefined : ano,
        mes: mMeses || mDias ? undefined : mes ?? undefined,
        diasSemana: dias.length ? dias : undefined,
        agruparPor: "data",
      });
      return {
        kind: "text",
        text:
          `Resultado para **${res.filtroDias}** (${res.descricaoPeriodo}): **${brl(res.resumo.faturamento)}** em **${res.resumo.pedidos}** pedido(s).` +
          (res.linhas.length ? `\n\n${toMarkdownTable(res.linhas)}` : "\n\n_Nenhum pedido concluído encontrado nesse filtro._"),
      };
    }

    return run(
      `**Vendas** (pedidos com status VENDA) — ${periodo}:`,
      `SELECT MONTH(Data) AS mes, COUNT(*) AS pedidos, SUM(Total) AS total, AVG(Total) AS ticket_medio
       FROM Venda WHERE Status = 'VENDA' AND YEAR(Data) = @ano ${mes ? "AND MONTH(Data) = @mes" : ""}
       GROUP BY MONTH(Data) ORDER BY mes`,
      params
    );
  }

  return { kind: "text", text: AJUDA };
}

export function formatMovimentacaoMarkdown(m: MovimentacaoCliente): string {
  if (!m.cliente) return "Cliente não encontrado.";
  const c = m.cliente;
  const r = m.resumo;
  const loc = [c.cidade, c.estado].filter(Boolean).join("/") || "Não informado";
  const parts: string[] = [
    `### Movimentação de **${c.nome}** (\`#${c.codcli}\`)`,
    `**Localização:** ${loc} · **Telefone:** ${c.telefone}`,
    "",
    `| Indicador | Qtd | Total |`,
    `| --- | ---: | ---: |`,
    `| Vendas concluídas | ${r.qtd_vendas.toLocaleString("pt-BR")} | ${brl(r.total_vendas)} |`,
    `| Títulos em Receber | ${r.qtd_titulos.toLocaleString("pt-BR")} | ${brl(r.total_receber)} |`,
    `| Lançamentos no Caixa (entradas) | ${r.qtd_caixa.toLocaleString("pt-BR")} | ${brl(r.total_caixa_entradas)} |`,
  ];

  if (m.vendas.length) {
    parts.push(
      "",
      "**Últimos pedidos / movimentações de venda:**",
      toMarkdownTable(
        m.vendas.slice(0, 10).map((v) => ({
          numero: v.numero,
          data: v.data,
          status: v.status,
          total: v.total,
        }))
      )
    );
  }
  if (m.receber.length) {
    parts.push(
      "",
      "**Últimos títulos a receber:**",
      toMarkdownTable(
        m.receber.slice(0, 10).map((t) => ({
          lanc: t.lanc,
          emissao: t.emissao,
          vencimento: t.vencimento,
          status: t.status,
          valor: t.valor,
        }))
      )
    );
  }
  if (m.caixa.length) {
    parts.push(
      "",
      "**Últimos lançamentos no caixa:**",
      toMarkdownTable(
        m.caixa.slice(0, 10).map((k) => ({
          lanc: k.lanc,
          data: k.data,
          entradas: k.entrada,
          saidas: k.saida,
          historico: k.historico,
        }))
      )
    );
  }
  return parts.join("\n");
}
