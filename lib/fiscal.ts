import { readOnlyQuery, type DbTarget } from "./db";
import { listFiscalKb } from "./control-db";

export type RejeicaoSefaz = {
  codigo: string;
  titulo: string;
  categoria: string;
  causa: string;
  permitidos?: string;
  comoCorrigir: string[];
  keywords?: string;
  custom?: boolean;
};

export const REJEICOES_SEFAZ: RejeicaoSefaz[] = [
  // --- CST / CSOSN ---
  {
    codigo: "508",
    titulo: "CST incompatível na operação com Não Contribuinte",
    categoria: "CST/CSOSN",
    causa:
      "O cliente está marcado como **Não Contribuinte** (`indIEDest = 9`), mas o item da NF-e (`[nItem:X]`) está com um **CST de ICMS** usado apenas em operações com contribuinte/ST/diferimento (ex.: `10`, `30`, `50`, `51`, `70`).",
    permitidos: "CSTs aceitos para Não Contribuinte (Regime Normal): **`00`**, **`20`**, **`40`**, **`41`**, **`60`** (e `90` conforme exceções da UF).",
    comoCorrigir: [
      "No **Enterprise ERP**, confira o item indicado em `[nItem:X]` na tela **Saídas e Devoluções Realizadas**.",
      "Se o cliente tiver **IE ativa** na SEFAZ, desmarque **Não contribuinte** no cadastro/venda e preencha a IE.",
      "Se for **Não Contribuinte**, altere o **CST** do item para um permitido (ex.: **`00`** ou **`60`**, conforme orientação da contabilidade).",
      "Para evitar recorrência, ajuste também o CST no cadastro do produto ou na natureza de operação.",
    ],
  },
  {
    codigo: "600",
    titulo: "CSOSN incompatível na operação com Não Contribuinte",
    categoria: "CST/CSOSN",
    causa:
      "Equivalente à rejeição 508 para **Simples Nacional** (`CRT = 1` ou `2`): destinatário **Não Contribuinte**, mas o item usa CSOSN restrito a contribuintes (ex.: `101`, `201`, `202`, `203`).",
    permitidos: "CSOSNs aceitos para Não Contribuinte: **`102`**, **`103`**, **`300`**, **`400`**, **`500`** (ou `900` conforme UF).",
    comoCorrigir: [
      "Confira se o cliente possui **IE ativa** (se sim, desmarque *Não contribuinte*).",
      "Se for Não Contribuinte, troque o **CSOSN** do item — normalmente **`102`** ou **`500`**.",
      "Salve a venda e reenvie a NF-e.",
    ],
  },
  {
    codigo: "590",
    titulo: "Informado CST para emissor do Simples Nacional (CRT = 1)",
    categoria: "CST/CSOSN",
    causa: "A empresa emitente está configurada como **Simples Nacional (`CRT = 1`)**, mas o item foi gravado com **CST** em vez de **CSOSN**.",
    comoCorrigir: [
      "Confirme o **CRT** da empresa no cadastro.",
      "Substitua o CST do item por **CSOSN** (ex.: `102`, `500`, `101`).",
    ],
  },
  {
    codigo: "591",
    titulo: "Informado CSOSN para emissor que não é do Simples Nacional",
    categoria: "CST/CSOSN",
    causa: "A empresa emitente é **Regime Normal (`CRT = 3`)** ou Simples com excesso (`CRT = 2`), mas o item está com **CSOSN**.",
    comoCorrigir: [
      "Confirme o **CRT** da empresa emitente.",
      "Troque o CSOSN do item pelo **CST** equivalente (ex.: `00`, `20`, `40`, `60`).",
    ],
  },
  // --- CFOP ---
  {
    codigo: "521",
    titulo: "Operação Estadual com UF do destinatário diferente da UF do emitente",
    categoria: "CFOP",
    causa: "O **CFOP** inicia com **`5.xxx`** (operação interna), mas a **UF** do cliente é diferente da UF da empresa emitente.",
    permitidos: "Mesma UF → **`5.xxx`** · Outra UF → **`6.xxx`** · Exterior → **`7.xxx`**.",
    comoCorrigir: [
      "Confira a **UF** do cliente e da empresa emitente.",
      "Para venda interestadual, troque **`5.102`** → **`6.102`** (ou **`6.108`** para Não Contribuinte fora do estado).",
      "Revalide alíquota interestadual e DIFAL antes de reenviar.",
    ],
  },
  {
    codigo: "510",
    titulo: "Operação com Exterior e País destinatário é 1058 (Brasil)",
    categoria: "CFOP",
    causa: "CFOP de exportação (**`7.xxx`**) ou importação (**`3.xxx`**) usado para destinatário no Brasil.",
    comoCorrigir: [
      "Se for venda nacional, troque o CFOP para **`5.xxx`** ou **`6.xxx`**.",
      "Se for exportação, ajuste a UF para **`EX`** e o código do país no cadastro do cliente.",
    ],
  },
  {
    codigo: "725",
    titulo: "NFC-e com CFOP inválido",
    categoria: "NFC-e",
    causa: "Foi usado um CFOP não permitido na emissão de **NFC-e** (ex.: interestadual, remessa ou devolução).",
    permitidos: "NFC-e aceita: **`5.101`**, **`5.102`**, **`5.103`**, **`5.104`**, **`5.405`**.",
    comoCorrigir: [
      "Para varejo interno na NFC-e, ajuste para `5.102` ou `5.405`.",
      "Para remessa, devolução ou venda interestadual, emita **NF-e (modelo 55)**.",
    ],
  },
  // --- Inscrição Estadual (IE) & Duplicidade ---
  {
    codigo: "209",
    titulo: "IE do emitente inválida",
    categoria: "Cadastro",
    causa: "A **IE** cadastrada na empresa emitente está incorreta ou com caracteres extras.",
    comoCorrigir: [
      "Consulte a IE ativa no **Sintegra / CCC**.",
      "Corrija a **IE** no cadastro da Empresa (apenas números).",
    ],
  },
  {
    codigo: "210",
    titulo: "IE do destinatário inválida",
    categoria: "Cadastro",
    causa: "A **IE** do cliente não passa na validação de formato/dígito verificador da UF.",
    comoCorrigir: [
      "No emissor da NF-e, clique em **Consultar Cadastro** (ou pesquise no Sintegra/CCC).",
      "Corrija a IE ou, se não possuir IE, deixe vazio e marque **Não contribuinte**.",
    ],
  },
  {
    codigo: "233",
    titulo: "IE do destinatário não cadastrada",
    categoria: "Cadastro",
    causa: "A **IE** do cliente não existe ou está baixada/inativa na SEFAZ.",
    comoCorrigir: [
      "Consulte a situação no **Sintegra / CCC**.",
      "Se baixada, marque o cliente como **Não contribuinte** e revise CST/CSOSN para evitar `508`/`600`.",
    ],
  },
  {
    codigo: "234",
    titulo: "IE do destinatário não vinculada ao CNPJ",
    categoria: "Cadastro",
    causa: "A IE informada pertence a outro CNPJ (matriz × filial trocados ou digitação).",
    comoCorrigir: [
      "Confirme o CNPJ exato da filial e consulte a IE correta no **Sintegra / CCC**.",
      "Atualize no cadastro do cliente, regrave a venda e reenvie.",
    ],
  },
  {
    codigo: "728",
    titulo: "NF-e sem informação da IE do destinatário",
    categoria: "Cadastro",
    causa: "Cliente marcado como **Contribuinte** (`indIEDest = 1`), mas o campo **IE** está em branco.",
    comoCorrigir: [
      "Se for contribuinte, preencha a **IE** no cadastro.",
      "Se não for, marque **Não contribuinte**.",
    ],
  },
  {
    codigo: "794",
    titulo: "Contribuinte Isento em UF que não permite",
    categoria: "Cadastro",
    causa: "Cliente enviado como **Isento (`indIEDest = 2`)** em UF que não aceita isenção (ex.: BA, SP, MG, GO, PE, CE).",
    comoCorrigir: [
      "Se possuir IE ativa, informe como Contribuinte; senão, altere para **Não Contribuinte (`9`)** e revise o CST/CSOSN.",
    ],
  },
  {
    codigo: "302",
    titulo: "Uso Denegado: Irregularidade fiscal do destinatário",
    categoria: "Cadastro",
    causa: "A SEFAZ **denegou** a nota porque a **IE do cliente** está suspensa, cancelada ou cassada.",
    comoCorrigir: [
      "Nota **denegada não pode ser reutilizada, corrigida nem cancelada** (numeração fica queimada).",
      "Avise o cliente para regularizar a situação junto à SEFAZ/contador e emita nova venda após regularização.",
    ],
  },
  {
    codigo: "204",
    titulo: "Duplicidade de NF-e",
    categoria: "Duplicidade",
    causa: "Já existe uma NF-e **autorizada na SEFAZ** com a mesma Chave de Acesso (geralmente por timeout/queda de internet).",
    comoCorrigir: [
      "**NÃO emita nova nota!** Ela já está autorizada.",
      "No emissor do Enterprise ERP, clique em **Consultar / Retorno / Adicionar Protocolo** para sincronizar o status **Autorizada**.",
    ],
  },
  {
    codigo: "539",
    titulo: "Duplicidade de NF-e com diferença na Chave de Acesso",
    categoria: "Duplicidade",
    causa: "Já existe nota autorizada com mesmo **CNPJ + modelo + série + número**, mas mudou data, código numérico ou contingência.",
    comoCorrigir: [
      "Consulte na SEFAZ se a nota autorizada pertence a **esta mesma venda** ou a **outra anterior**.",
      "Se for esta mesma venda: recupere o XML/protocolo sem reenviar.",
      "Se for outra venda: avance o contador da série no ERP para o **próximo número livre** e emita novamente.",
    ],
  },
  // --- Cálculos, Impostos & ST/FCP ---
  {
    codigo: "528",
    titulo: "Valor do ICMS difere do produto BC e Alíquota",
    categoria: "Cálculos",
    causa: "Arredondamento ou alteração manual deixou `vICMS ≠ vBC × pICMS / 100`.",
    comoCorrigir: [
      "Edite o item `[nItem:X]`, clique para recalcular os impostos no Enterprise ERP e confira descontos/redução de BC.",
      "Regrave a venda e reenvie.",
    ],
  },
  {
    codigo: "610",
    titulo: "Total da NF difere do somatório dos valores que compõem o valor total",
    categoria: "Cálculos",
    causa: "Diferença de centavos ou campo não somado (`Produtos + Frete + Seguro + Outras + IPI + ST - Desconto ≠ Total NF`).",
    comoCorrigir: [
      "Confira no rodapé da venda se há **desconto/frete/outras despesas** com arredondamento.",
      "Reabra o item, salve novamente para o ERP recalcular os totais e reenvie.",
    ],
  },
  {
    codigo: "694",
    titulo: "Não informado o grupo de ICMS para a UF de destino (DIFAL)",
    categoria: "ICMS/DIFAL",
    causa: "Venda interestadual (`6.xxx`) para **Não Contribuinte** exige o grupo de **DIFAL**.",
    comoCorrigir: [
      "Confirme se o cliente é Não Contribuinte em outra UF e preencha alíquota interna destino / FCP.",
      "Valide com a contabilidade caso a empresa seja Simples Nacional.",
    ],
  },
  {
    codigo: "806",
    titulo: "Operação com ICMS-ST sem informação do CEST",
    categoria: "ST/FCP",
    causa: "Item com CST/CSOSN de ST (`10`, `30`, `60`, `70`, `201`, `202`, `203`, `500`) sem **CEST** preenchido.",
    comoCorrigir: [
      "Informe o **CEST** (7 dígitos) no cadastro do produto, regrave o item na venda e reenvie.",
    ],
  },
  {
    codigo: "866",
    titulo: "Ausência de troco quando o valor dos pagamentos informados for maior que o total",
    categoria: "NFC-e",
    causa: "Soma das formas de pagamento maior que o Total da NFC-e/NF-e sem informar `vTroco`.",
    comoCorrigir: [
      "Ajuste o valor da forma de pagamento no financeiro da venda ou informe o campo **Troco**.",
    ],
  },
  {
    codigo: "869",
    titulo: "Valor do troco incorreto",
    categoria: "NFC-e",
    causa: "`vTroco` não bate com `(soma pagamentos - total NF)`.",
    comoCorrigir: ["Recalcule o pagamento/troco da venda e reenvie."],
  },
  // --- GTIN / NCM ---
  {
    codigo: "611",
    titulo: "GTIN/EAN inválido",
    categoria: "Cadastro",
    causa: "O código de barras (**GTIN/EAN**) do produto tem dígito verificador ou tamanho incorreto.",
    comoCorrigir: [
      "Corrija o campo **GTIN/EAN** no cadastro do produto ou preencha **`SEM GTIN`** se o produto não tiver código de barras comercial.",
    ],
  },
  {
    codigo: "778",
    titulo: "Informado NCM inexistente",
    categoria: "Cadastro",
    causa: "O **NCM** do produto não existe mais na tabela vigente da Receita Federal/SEFAZ.",
    comoCorrigir: [
      "Atualize o **NCM** (8 dígitos válidos) no cadastro do produto, regrave o item e reenvie.",
    ],
  },
  {
    codigo: "882",
    titulo: "GTIN com prefixo inválido",
    categoria: "Cadastro",
    causa: "O prefixo do código de barras informado não é reconhecido pela tabela GS1.",
    comoCorrigir: [
      "Use o EAN real do fabricante ou informe **`SEM GTIN`** no cadastro do produto.",
    ],
  },
  // --- Certificado Digital / Data / Schema ---
  {
    codigo: "280",
    titulo: "Certificado transmissor inválido ou expirado",
    categoria: "Certificado",
    causa: "O **Certificado Digital (A1/A3)** venceu, foi revogado ou está corrompido.",
    comoCorrigir: [
      "Confira a validade do certificado no emissor do Enterprise ERP (barra inferior **`N. CERTIFICADO`**).",
      "Se vencido, renove e instale o novo arquivo `.pfx` (A1) ou token/cartão (A3).",
    ],
  },
  {
    codigo: "290",
    titulo: "Certificado assinatura inválido / não encontrado",
    categoria: "Certificado",
    causa: "Falha ao ler a cadeia/driver do certificado A1/A3 ou CNPJ do certificado diferente do emitente.",
    comoCorrigir: [
      "Verifique se o leitor A3 está conectado / cadeia ICP-Brasil instalada no Windows.",
      "Confirme se o certificado selecionado pertence ao mesmo CNPJ da empresa emitente.",
    ],
  },
  {
    codigo: "225",
    titulo: "Falha no Schema XML do lote de NF-e",
    categoria: "XML/Schema",
    causa: "Algum campo obrigatório está vazio, com caractere especial inválido (`&`, `<`, `>`, quebra de linha) ou fora do padrão da versão 4.00.",
    comoCorrigir: [
      "Confira caracteres especiais em **Nome do cliente, Endereço, Observações e Descrição do produto**.",
      "Verifique se **CEP, Código Município, NCM, CFOP e Unidade** estão preenchidos corretamente.",
    ],
  },
  {
    codigo: "228",
    titulo: "Data de Emissão muito atrasada",
    categoria: "Data/Hora",
    causa: "A data/hora de emissão da nota está mais de 30 dias atrás (ou muito fora do relógio da SEFAZ).",
    comoCorrigir: [
      "Ajuste a **Data/Hora** da venda para a data atual e confira o relógio/fuso horário do computador/servidor.",
    ],
  },
  {
    codigo: "703",
    titulo: "Data-Hora de Emissão posterior ao horário de recebimento",
    categoria: "Data/Hora",
    causa: "O relógio do computador está adiantado em relação aos servidores da SEFAZ.",
    comoCorrigir: [
      "Sincronize o relógio do Windows (**Configurações → Hora e idioma → Sincronizar agora**) e confirme o fuso horário `(UTC-03:00) Brasília`.",
    ],
  },
  // --- Operações do dia a dia ---
  {
    codigo: "501",
    titulo: "Prazo de cancelamento superior ao previsto na Legislação",
    categoria: "Operações",
    causa: "Tentativa de cancelar **NF-e após 24h** (ou **NFC-e após 30 minutos**) da autorização.",
    comoCorrigir: [
      "Não é mais possível cancelar diretamente pela SEFAZ.",
      "Emita uma **Nota Fiscal de Devolução / Estorno** (referenciando a chave da nota original) com orientação da contabilidade.",
    ],
  },
  {
    codigo: "CC-e",
    titulo: "Carta de Correção Eletrônica (CC-e) — o que pode e o que não pode",
    categoria: "Operações",
    causa: "Dúvida frequente sobre quando usar **CC-e** após autorizar uma NF-e.",
    comoCorrigir: [
      "**PODE corrigir:** CFOP (desde que não mude imposto), transportadora, volume/peso, endereço de entrega, dados adicionais/observações.",
      "**NÃO PODE corrigir:** valor total, impostos/alíquotas, CNPJ/IE do destinatário ou emitente, data de emissão, quantidade ou descrição que mude o produto.",
      "No Enterprise ERP, abra o emissor da NF-e e clique em **CCE Carta de Correção** (máximo 20 correções por nota; a última substitui as anteriores).",
    ],
  },
  {
    codigo: "INUT",
    titulo: "Inutilização de numeração de NF-e / NFC-e",
    categoria: "Operações",
    causa: "Quando houve um salto/quebra de numeração e um número nunca foi autorizado nem denegado.",
    comoCorrigir: [
      "No emissor do Enterprise ERP, clique em **Inutilizar Numeração**, informe **Série, Número Inicial, Número Final e Justificativa** (mín. 15 caracteres).",
      "**Atenção:** só inutilize números que realmente **não** existem na SEFAZ (confira antes para não conflitar com `204`/`539`).",
    ],
  },
  {
    codigo: "CONT",
    titulo: "Emissão em Contingência (SEFAZ fora do ar)",
    categoria: "Operações",
    causa: "Quando o servidor estadual da SEFAZ está instável ou em manutenção.",
    comoCorrigir: [
      "Para **NF-e (55):** ative a contingência **SVC-AN / SVC-RS** na aba **Contingência** do emissor.",
      "Para **NFC-e (65):** emita em **Contingência Offline** e transmita em até 24h assim que a SEFAZ normalizar.",
    ],
  },
  {
    codigo: "DEV",
    titulo: "Devolução de Venda ou Compra (CFOP e Chave Referenciada)",
    categoria: "Operações",
    causa: "Para anular operação após o prazo de cancelamento ou retorno de mercadoria.",
    comoCorrigir: [
      "Informe **Finalidade = 4 (Devolução de Mercadoria)** e referencie a **Chave de Acesso (44 dígitos)** da nota original.",
      "Use CFOP de devolução correspondente (ex.: `1.202` / `2.202` entrada de devolução de venda; `5.202` / `6.202` saída de devolução de compra).",
      "Mantenha os mesmos CST/alíquotas da nota original, salvo orientação diferente da contabilidade.",
    ],
  },
];

function getCustomKb(): RejeicaoSefaz[] {
  try {
    return listFiscalKb(true).map((k) => ({
      codigo: k.codigo || "KB",
      titulo: k.titulo,
      categoria: k.categoria || "Personalizado",
      causa: k.causa,
      permitidos: k.permitidos || undefined,
      comoCorrigir: k.solucao
        .split(/\r?\n/)
        .map((l) => l.replace(/^\d+[.)]\s*/, "").trim())
        .filter(Boolean),
      keywords: k.palavras_chave,
      custom: true,
    }));
  } catch {
    return [];
  }
}

export function buscarRejeicaoSefaz(pergunta: string): RejeicaoSefaz[] {
  const all = [...getCustomKb(), ...REJEICOES_SEFAZ];
  const q = pergunta.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  const codeMatch = q.match(/\b(\d{3})\b/);
  if (codeMatch) {
    const exact = all.filter((r) => r.codigo === codeMatch[1]);
    if (exact.length) return exact;
  }

  const scored = all
    .map((r) => {
      let score = r.custom ? 1 : 0;
      const hay = `${r.codigo} ${r.titulo} ${r.categoria} ${r.causa} ${r.keywords ?? ""}`
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      if (/carta de corre|\bcc-?e\b/.test(q) && /cc-?e/.test(hay)) score += 9;
      if (/inutiliz/.test(q) && /inutiliz/.test(hay)) score += 9;
      if (/contingenc/.test(q) && /contingenc/.test(hay)) score += 9;
      if (/devoluc/.test(q) && /devoluc/.test(hay)) score += 8;
      if (/cancelamento|prazo.*cancel|cancel.*prazo/.test(q) && /cancelamento/.test(hay)) score += 8;
      if (/certificado|vencid.*certif|expirad/.test(q) && /certificado/.test(hay)) score += 7;
      if (/duplicid|nota ja emitida|ja autorizada|chave de acesso/.test(q) && /duplicid/.test(hay)) score += 7;
      if (/inscricao estadual|\bie\b|indiedest|sintegra|ccc/.test(q) && /inscricao estadual|\bie\b/.test(hay)) score += 6;
      if (/denegad/.test(q) && /denegad/.test(hay)) score += 8;
      if (/isento/.test(q) && /isento/.test(hay)) score += 6;
      if (/nao contribuinte/.test(q) && /nao contribuinte/.test(hay)) score += 6;
      if (/gtin|ean|codigo de barra/.test(q) && /gtin|ean/.test(hay)) score += 7;
      if (/troco/.test(q) && /troco/.test(hay)) score += 8;
      if (/schema|xml/.test(q) && /schema|xml/.test(hay)) score += 7;
      if (/relogio|atrasad|adiantad|data.*hora/.test(q) && /data|relogio/.test(hay)) score += 6;
      if (/\bcst\b/.test(q) && /\bcst\b/.test(hay)) score += 4;
      if (/\bcsosn\b/.test(q) && /\bcsosn\b/.test(hay)) score += 4;
      if (/\bcfop\b/.test(q) && /\bcfop\b/.test(hay)) score += 4;
      if (/difal/.test(q) && /difal/.test(hay)) score += 6;
      if (/cest/.test(q) && /cest/.test(hay)) score += 6;
      if (/ncm/.test(q) && /ncm/.test(hay)) score += 6;
      if (/nfce|nfc-e/.test(q) && /nfc-e/.test(hay)) score += 5;
      if (/simples/.test(q) && /simples/.test(hay)) score += 3;
      if (r.keywords) {
        for (const kw of r.keywords.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) {
          if (q.includes(kw)) score += 6;
        }
      }
      return { r, score };
    })
    .filter((x) => x.score > 1)
    .sort((a, b) => b.score - a.score);

  return scored.length
    ? scored.slice(0, 3).map((x) => x.r)
    : all.filter((r) => ["508", "600", "521"].includes(r.codigo));
}

export function formatRejeicoesMarkdown(items: RejeicaoSefaz[]): string {
  const parts = items.map((r) => {
    const badge = r.custom ? " · _Base Soft Line_" : "";
    const lines = [
      `### ${r.codigo === "KB" ? "" : `Rejeição/Guia **${r.codigo}** — `}${r.titulo} (\`${r.categoria}\`)${badge}`,
      `**Causa:** ${r.causa}`,
    ];
    if (r.permitidos) lines.push(`**Códigos permitidos:** ${r.permitidos}`);
    lines.push("**Como resolver no Enterprise ERP:**");
    r.comoCorrigir.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
    return lines.join("\n");
  });
  parts.push(
    "",
    "> _Dicas:_ pergunte **\"Diagnosticar CFOP e CST da venda 2025\"** para checar uma nota real, ou **\"Auditoria fiscal de cadastro\"** para achar produtos sem NCM e clientes sem UF/IE antes de emitir."
  );
  return parts.join("\n\n---\n\n");
}

// Auditoria pré-emissão no SQL Server (clientes e produtos com pendências fiscais)
export async function auditarCadastroFiscal(target: DbTarget): Promise<string> {
  const [prodSemNcm, cliSemUf, cliContribSemIe] = await Promise.all([
    readOnlyQuery<{ CodPro: number; Produto: string | null; NCM2: string | null }>(
      target,
      `SELECT TOP 25 CodPro, Produto, ISNULL(NCM2, '') AS NCM2
       FROM Produto
       WHERE LEN(REPLACE(REPLACE(LTRIM(RTRIM(ISNULL(NCM2, ''))), '.', ''), ' ', '')) <> 8
       ORDER BY CodPro ASC`,
      {},
      25
    ).catch(() => []),
    readOnlyQuery<{ CodCli: number; Cliente: string | null; Estado: string | null }>(
      target,
      `SELECT TOP 25 CodCli, Cliente, ISNULL(Estado, '') AS Estado
       FROM CLIENTEs
       WHERE LEN(LTRIM(RTRIM(ISNULL(Estado, '')))) <> 2
       ORDER BY CodCli ASC`,
      {},
      25
    ).catch(() => []),
    readOnlyQuery<{ CodCli: number; Cliente: string | null; Estado: string | null; IE: string | null }>(
      target,
      `SELECT TOP 25 CodCli, Cliente, ISNULL(Estado, '') AS Estado, ISNULL(IE, '') AS IE
       FROM CLIENTEs
       WHERE ISNULL(NContribuinte, 0) = 0
         AND LEN(LTRIM(RTRIM(ISNULL(IE, '')))) = 0
         AND LEN(LTRIM(RTRIM(ISNULL(CGC, '')))) >= 14
       ORDER BY CodCli ASC`,
      {},
      25
    ).catch(() => []),
  ]);

  const lines = [
    `### Auditoria Fiscal Pré-Emissão`,
    `- **Produtos sem NCM válido (8 dígitos):** ${prodSemNcm.length}${prodSemNcm.length === 25 ? "+" : ""} (evita Rejeição \`778\`)`,
    `- **Clientes sem UF válida (2 letras):** ${cliSemUf.length}${cliSemUf.length === 25 ? "+" : ""} (evita Rejeição \`521\` / \`225\`)`,
    `- **Clientes PJ marcados como Contribuinte sem IE:** ${cliContribSemIe.length}${cliContribSemIe.length === 25 ? "+" : ""} (evita Rejeição \`728\` / \`508\`)`,
  ];

  if (prodSemNcm.length) {
    lines.push(
      "",
      "**Amostra — Produtos sem NCM válido:**",
      "| Código | Produto | NCM atual |",
      "| ---: | --- | --- |",
      ...prodSemNcm.slice(0, 10).map((p) => `| ${p.CodPro} | ${String(p.Produto ?? "").replace(/\|/g, "/").slice(0, 50)} | \`${p.NCM2 || "vazio"}\` |`)
    );
  }
  if (cliContribSemIe.length) {
    lines.push(
      "",
      "**Amostra — Clientes PJ Contribuintes sem IE:**",
      "| CodCli | Cliente | UF |",
      "| ---: | --- | :---: |",
      ...cliContribSemIe.slice(0, 10).map((c) => `| ${c.CodCli} | ${String(c.Cliente ?? "").replace(/\|/g, "/").slice(0, 50)} | \`${c.Estado || "—"}\` |`)
    );
  }
  if (cliSemUf.length) {
    lines.push(
      "",
      "**Amostra — Clientes sem UF válida:**",
      "| CodCli | Cliente | UF atual |",
      "| ---: | --- | :---: |",
      ...cliSemUf.slice(0, 10).map((c) => `| ${c.CodCli} | ${String(c.Cliente ?? "").replace(/\|/g, "/").slice(0, 50)} | \`${c.Estado || "vazio"}\` |`)
    );
  }
  return lines.join("\n");
}

const CST_NAO_CONTRIB_OK = new Set(["00", "20", "40", "41", "60", "90", "000", "020", "040", "041", "060", "090"]);
const CSOSN_NAO_CONTRIB_OK = new Set(["102", "103", "300", "400", "500", "900"]);

export async function diagnosticarFiscalVenda(target: DbTarget, numeroVenda: number): Promise<string> {
  const cab = await readOnlyQuery<{
    Numero: number;
    NumPed: number | null;
    CodEmp: number;
    Empresa: string | null;
    EmpUF: string | null;
    EmpCRT: string | number | null;
    CFOP: string | null;
    NContribuinte: unknown;
    Codcli: number;
    Cliente: string | null;
    CliUF: string | null;
    CliNContrib: unknown;
  }>(
    target,
    `SELECT TOP 1
       v.Numero, v.NumPed, v.CodEmp,
       e.Empresa, LTRIM(RTRIM(ISNULL(e.Estado, ''))) AS EmpUF, e.CRT AS EmpCRT,
       LTRIM(RTRIM(ISNULL(v.CFOP, ''))) AS CFOP, v.NContribuinte,
       v.Codcli, c.Cliente, LTRIM(RTRIM(ISNULL(c.Estado, ''))) AS CliUF,
       c.NContribuinte AS CliNContrib
     FROM Venda v
     LEFT JOIN CLIENTEs c ON c.CodCli = v.Codcli
     LEFT JOIN Empresa e ON e.CodEmp = v.CodEmp
     WHERE v.Numero = @num OR v.NumPed = @num
     ORDER BY CASE WHEN v.Numero = @num THEN 0 ELSE 1 END, v.Numero DESC`,
    { num: numeroVenda }
  );

  if (!cab.length) {
    return `Não encontrei a venda **#${numeroVenda}** neste banco de dados para diagnosticar CFOP/CST.\n\nSe a rejeição aconteceu em outro banco/cliente, informe o **código da rejeição** (ex.: \`508\`, \`600\`, \`521\`, \`204\`, \`539\`) que eu explico a causa e como corrigir.`;
  }

  const v = cab[0];
  const itens = await readOnlyQuery<{
    Item: number;
    Codpro: number;
    Produto: string | null;
    CFOP: string | null;
    Situacao: string | null;
    CSTIPI: string | null;
    CSTPisCofins: string | null;
  }>(
    target,
    `SELECT TOP 100
       i.Item, i.Codpro, p.Produto,
       LTRIM(RTRIM(ISNULL(i.CFOP, ''))) AS CFOP,
       LTRIM(RTRIM(ISNULL(i.Situacao, ''))) AS Situacao,
       LTRIM(RTRIM(ISNULL(i.CSTIPI, ''))) AS CSTIPI,
       LTRIM(RTRIM(ISNULL(i.CSTPisCofins, ''))) AS CSTPisCofins
     FROM Venda1 i
     LEFT JOIN Produto p ON p.CodPro = i.Codpro
     WHERE i.Numero = @num
     ORDER BY i.Item ASC`,
    { num: v.Numero }
  );

  const isNaoContrib =
    Boolean(v.NContribuinte) ||
    String(v.NContribuinte ?? "").toUpperCase() === "S" ||
    Boolean(v.CliNContrib);
  const crt = String(v.EmpCRT ?? "").trim();
  const isSimples = crt === "1";
  const alertas: string[] = [];

  const rowsMd = itens.map((it) => {
    const cfop = it.CFOP || v.CFOP || "—";
    const sit = it.Situacao || "—";
    const flags: string[] = [];

    if (v.EmpUF && v.CliUF && /^[56]\./.test(cfop)) {
      if (v.EmpUF === v.CliUF && cfop.startsWith("6.")) flags.push(`CFOP 6.xxx p/ mesma UF (${v.EmpUF}) — Rej. 521`);
      if (v.EmpUF !== v.CliUF && cfop.startsWith("5.")) flags.push(`CFOP 5.xxx p/ UF diferente (${v.EmpUF}→${v.CliUF}) — Rej. 521`);
    }
    if (isNaoContrib && sit !== "—") {
      if (isSimples && !CSOSN_NAO_CONTRIB_OK.has(sit)) flags.push(`CSOSN ${sit} incompatível c/ Não Contrib. (Rej. 600)`);
      if (!isSimples && sit.length <= 3 && !CST_NAO_CONTRIB_OK.has(sit)) flags.push(`CST ${sit} incompatível c/ Não Contrib. (Rej. 508)`);
    }
    if (flags.length) alertas.push(`- **Item ${it.Item} (\`#${it.Codpro}\`):** ${flags.join(" · ")}`);

    return `| ${it.Item} | ${it.Codpro} | ${String(it.Produto ?? "").replace(/\|/g, "/").slice(0, 42)} | \`${cfop}\` | \`${sit}\` | \`${it.CSTIPI || "—"}\` | \`${it.CSTPisCofins || "—"}\` | ${flags.length ? "⚠️ " + flags.join("; ") : "OK"} |`;
  });

  const lines = [
    `### Diagnóstico Fiscal (CFOP / CST) · Venda **#${v.Numero}**${v.NumPed ? ` (Pedido ${v.NumPed})` : ""}`,
    `**Empresa ${v.CodEmp}:** ${v.Empresa || "—"} (UF: \`${v.EmpUF || "—"}\` · CRT: \`${crt || "—"}\`${isSimples ? " — Simples Nacional" : crt === "3" ? " — Regime Normal" : ""})`,
    `**Cliente:** ${v.Cliente || "—"} (\`#${v.Codcli}\`) · **UF:** \`${v.CliUF || "—"}\` · **Não Contribuinte:** ${isNaoContrib ? "**SIM**" : "NÃO"}`,
    "",
    alertas.length
      ? `**Possíveis causas de rejeição detectadas (${alertas.length}):**\n${alertas.join("\n")}`
      : "**Nenhuma incompatibilidade óbvia de CFOP × UF ou CST/CSOSN × Não Contribuinte detectada nos itens.**",
    "",
    "| Item | Cód. | Produto | CFOP | CST/CSOSN | CST IPI | CST PIS/COFINS | Diagnóstico |",
    "| ---: | ---: | --- | :---: | :---: | :---: | :---: | --- |",
    ...rowsMd,
  ];
  return lines.join("\n");
}
