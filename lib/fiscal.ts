import { readOnlyQuery, type DbTarget } from "./db";

export type RejeicaoSefaz = {
  codigo: string;
  titulo: string;
  categoria: "CST/CSOSN" | "CFOP" | "ICMS/DIFAL" | "Cadastro" | "ST/FCP";
  causa: string;
  permitidos?: string;
  comoCorrigir: string[];
};

export const REJEICOES_SEFAZ: RejeicaoSefaz[] = [
  {
    codigo: "508",
    titulo: "CST incompatível na operação com Não Contribuinte",
    categoria: "CST/CSOSN",
    causa:
      "O cliente está marcado como **Não Contribuinte** (`indIEDest = 9`), mas o item da NF-e (`[nItem:X]`) está com um **CST de ICMS** usado apenas em operações com contribuinte/ST/diferimento (ex.: `10`, `30`, `50`, `51`, `70`).",
    permitidos: "CSTs aceitos para Não Contribuinte (Regime Normal): **`00`**, **`20`**, **`40`**, **`41`**, **`60`** (e `90` apenas sem destaque indevido / conforme UF).",
    comoCorrigir: [
      "No **Enterprise ERP**, confira o número do item indicado em `[nItem:X]` na tela **Saídas e Devoluções Realizadas**.",
      "Verifique se o cliente realmente é **Não Contribuinte**: se tiver **Inscrição Estadual ativa** na SEFAZ, desmarque a opção **Não contribuinte** no cadastro/venda e preencha a IE.",
      "Se o cliente **for** Não Contribuinte (ex.: construtora sem IE ou consumidor final), altere o **CST** do item para um código permitido (normalmente **`00`** tributada integralmente ou **`60`** se já retido por ST, conforme orientação da contabilidade).",
      "Para evitar recorrência, ajuste também o **CST/Situação Tributária** no cadastro do produto ou na natureza de operação.",
    ],
  },
  {
    codigo: "600",
    titulo: "CSOSN incompatível na operação com Não Contribuinte",
    categoria: "CST/CSOSN",
    causa:
      "Equivalente à rejeição 508 para empresas do **Simples Nacional** (`CRT = 1` ou `2`): o destinatário é **Não Contribuinte**, mas o item está usando um CSOSN restrito a contribuintes (ex.: `101`, `201`, `202`, `203`).",
    permitidos: "CSOSNs aceitos para Não Contribuinte: **`102`**, **`103`**, **`300`**, **`400`**, **`500`** (ou `900` conforme exceções da UF).",
    comoCorrigir: [
      "Confira se o cliente possui **IE ativa** (se sim, corrija o cadastro/desmarque *Não contribuinte*).",
      "Se for Não Contribuinte, troque o **CSOSN** do item indicado em `[nItem:X]` — geralmente **`102`** (tributada sem permissão de crédito) ou **`500`** (ICMS cobrado anteriormente por ST).",
      "Salve a venda e reenvie a NF-e.",
    ],
  },
  {
    codigo: "521",
    titulo: "Operação Estadual com UF do destinatário diferente da UF do emitente",
    categoria: "CFOP",
    causa:
      "O **CFOP** inicia com **`5.xxx`** (operação interna/dentro do estado), mas o **Estado (UF)** do destinatário é diferente do Estado da empresa emitente.",
    permitidos: "Mesma UF → **`5.xxx`** · Outra UF → **`6.xxx`** · Exterior → **`7.xxx`**.",
    comoCorrigir: [
      "Confira o **Estado (UF)** no cadastro do cliente e na empresa emitente.",
      "Para venda interestadual, troque o CFOP de **`5.102`** → **`6.102`** (ou **`6.108`** se for Não Contribuinte fora do estado), conforme contabilidade.",
      "Revalide alíquota interestadual e DIFAL antes de reenviar.",
    ],
  },
  {
    codigo: "510",
    titulo: "Operação com Exterior e Código País destinatário é 1058 (Brasil) ou não informado",
    categoria: "CFOP",
    causa: "CFOP de exportação (**`7.xxx`**) ou importação (**`3.xxx`**) utilizado para destinatário localizado no Brasil (país `1058`).",
    comoCorrigir: [
      "Se a venda for **nacional**, troque o CFOP para **`5.xxx`** (mesma UF) ou **`6.xxx`** (outra UF).",
      "Se for **exportação**, ajuste a UF para **`EX`** e informe o código do país correto no cadastro do cliente.",
    ],
  },
  {
    codigo: "590",
    titulo: "Informado CST para emissor do Simples Nacional (CRT = 1)",
    categoria: "CST/CSOSN",
    causa: "A empresa emitente está configurada como **Simples Nacional (`CRT = 1`)**, mas o item da nota foi gravado com **CST** (Regime Normal) em vez de **CSOSN**.",
    comoCorrigir: [
      "Confirme o **CRT** correto da empresa em **Parâmetros/Cadastro de Empresa**.",
      "Se a empresa é Simples Nacional, substitua o CST do item por **CSOSN** (ex.: `102`, `500`, `101`).",
    ],
  },
  {
    codigo: "591",
    titulo: "Informado CSOSN para emissor que não é do Simples Nacional",
    categoria: "CST/CSOSN",
    causa: "A empresa emitente é **Regime Normal (`CRT = 3`)** ou Simples com excesso (`CRT = 2`), mas o item está com **CSOSN** em vez de **CST**.",
    comoCorrigir: [
      "Confirme o **CRT** da empresa emitente.",
      "Troque o CSOSN do item pelo **CST** equivalente (ex.: `00`, `20`, `40`, `60`).",
    ],
  },
  {
    codigo: "725",
    titulo: "NFC-e com CFOP inválido",
    categoria: "CFOP",
    causa: "Foi usado um CFOP não permitido na emissão de **NFC-e** (ex.: venda interestadual, remessa ou devolução).",
    permitidos: "NFC-e aceita apenas CFOPs internos de varejo: **`5.101`**, **`5.102`**, **`5.103`**, **`5.104`**, **`5.405`**.",
    comoCorrigir: [
      "Para NFC-e, ajuste o CFOP para um dos permitidos (`5.102` ou `5.405`).",
      "Se for operação de remessa, devolução ou interestadual, emita **NF-e (modelo 55)**.",
    ],
  },
  {
    codigo: "778",
    titulo: "Informado NCM inexistente",
    categoria: "Cadastro",
    causa: "O **NCM** do produto não existe mais na tabela vigente da Receita Federal/SEFAZ ou está incompleto.",
    comoCorrigir: [
      "Atualize o campo **NCM** (8 dígitos válidos) no cadastro do produto.",
      "Regrave o item na venda e reenvie a NF-e.",
    ],
  },
  {
    codigo: "694",
    titulo: "Não informado o grupo de ICMS para a UF de destino (DIFAL)",
    categoria: "ICMS/DIFAL",
    causa: "Venda interestadual (`CFOP 6.xxx`) para **Não Contribuinte** consumidor final exige cálculo do **DIFAL** (Partilha de ICMS).",
    comoCorrigir: [
      "Verifique se o cliente é realmente Não Contribuinte em outra UF.",
      "Use CFOP adequado (ex.: **`6.108`** quando aplicável) e preencha alíquota interna da UF de destino/FCP.",
      "Confirme a regra com a contabilidade caso a empresa seja Simples Nacional.",
    ],
  },
  {
    codigo: "806",
    titulo: "Operação com ICMS-ST sem informação do CEST",
    categoria: "ST/FCP",
    causa: "O item usa CST/CSOSN de Substituição Tributária (`10`, `30`, `60`, `70`, `201`, `202`, `203`, `500`), mas o campo **CEST** está vazio no cadastro do produto.",
    comoCorrigir: [
      "Preencha o código **CEST** correto (7 dígitos) no cadastro do produto.",
      "Regrave o item na venda e reenvie a nota.",
    ],
  },
  // --- Inscrição Estadual (IE) ---
  {
    codigo: "209",
    titulo: "IE do emitente inválida",
    categoria: "Cadastro",
    causa: "A **Inscrição Estadual (IE)** configurada no cadastro da **empresa emitente** está incorreta, com dígito verificador inválido ou com caracteres extras.",
    comoCorrigir: [
      "Consulte a IE ativa da empresa emitente no **Sintegra / CCC (Cadastro Centralizado de Contribuintes)**.",
      "Corrija o campo **IE** no cadastro da **Empresa** no Enterprise ERP (apenas números, sem pontos ou traços).",
      "Salve e reenvie a NF-e.",
    ],
  },
  {
    codigo: "210",
    titulo: "IE do destinatário inválida",
    categoria: "Cadastro",
    causa: "A **Inscrição Estadual (IE)** informada no cadastro do **cliente** não passa na validação de formato/dígito verificador da UF.",
    comoCorrigir: [
      "No emissor da NF-e do Enterprise ERP, clique em **Consultar Cadastro** (ou pesquise no Sintegra/CCC pelo CNPJ do cliente).",
      "Se o cliente **tiver IE**, corrija o número exato no cadastro do cliente.",
      "Se o cliente **não tiver IE**, deixe o campo vazio e marque a opção **Não contribuinte**.",
      "Regrave a venda e reenvie a NF-e.",
    ],
  },
  {
    codigo: "233",
    titulo: "IE do destinatário não cadastrada",
    categoria: "Cadastro",
    causa: "A **IE** do cliente não existe ou não está mais ativa/habilitada na base da SEFAZ da UF de destino.",
    comoCorrigir: [
      "Consulte a situação cadastral do CNPJ/IE no **Sintegra / CCC**.",
      "Se a IE foi **baixada ou inativada**, trate o cliente como **Não Contribuinte** (marque *Não contribuinte* e remova a IE).",
      "Atenção: ao virar Não Contribuinte, confira se o **CST/CSOSN** dos itens é compatível (evita Rejeição `508` / `600`).",
    ],
  },
  {
    codigo: "234",
    titulo: "IE do destinatário não vinculada ao CNPJ",
    categoria: "Cadastro",
    causa: "O número de **Inscrição Estadual** informado pertence a outro CNPJ (erro de digitação ou matriz × filial trocados).",
    comoCorrigir: [
      "Confirme o CNPJ **exato** da filial que está comprando e consulte a IE correspondente no **Sintegra / CCC**.",
      "Atualize a IE correta no cadastro do cliente, regrave a venda e reenvie.",
    ],
  },
  {
    codigo: "728",
    titulo: "NF-e sem informação da IE do destinatário",
    categoria: "Cadastro",
    causa: "O cliente está marcado como **Contribuinte de ICMS** (`indIEDest = 1`), mas o campo **Inscrição Estadual** está em branco.",
    comoCorrigir: [
      "Se o cliente **for contribuinte**, preencha a **IE** no cadastro do cliente.",
      "Se **não for contribuinte**, marque a opção **Não contribuinte** na venda/cadastro.",
    ],
  },
  {
    codigo: "794",
    titulo: "Indicativo de Contribuinte Isento em UF que não permite",
    categoria: "Cadastro",
    causa: "O cliente foi enviado como **Isento (`indIEDest = 2`)**, mas a UF do destinatário não aceita IE Isenta (ex.: AM, BA, CE, GO, MG, MS, MT, PE, RN, SE, SP em diversos casos).",
    comoCorrigir: [
      "Consulte no Sintegra/CCC se o cliente possui **IE ativa** (se sim, preencha a IE como Contribuinte).",
      "Caso contrário, altere para **Não Contribuinte (`indIEDest = 9`)** e confira o CST/CSOSN dos itens.",
    ],
  },
  {
    codigo: "302",
    titulo: "Uso Denegado: Irregularidade fiscal do destinatário",
    categoria: "Cadastro",
    causa: "A SEFAZ **denegou** (não apenas rejeitou) a NF-e porque a **IE do cliente** está suspensa, cancelada, cassada ou com irregularidade fiscal.",
    comoCorrigir: [
      "**Importante:** nota **denegada não pode ser reutilizada, corrigida nem cancelada** — o número fica queimado.",
      "Avise o cliente para regularizar a situação junto à SEFAZ / contador.",
      "Após regularização (ou se aplicável emitir como Não Contribuinte com orientação contábil), emita uma **nova venda/NF-e** com nova numeração.",
    ],
  },
  // --- Duplicidade de NF-e ---
  {
    codigo: "204",
    titulo: "Duplicidade de NF-e",
    categoria: "Cadastro",
    causa: "Já existe uma NF-e **autorizada na SEFAZ** com exatamente a mesma **Chave de Acesso** (mesmo CNPJ, modelo, série, número e dados). Geralmente ocorre após queda de internet/timeout no momento da autorização.",
    comoCorrigir: [
      "**NÃO emita uma nova nota ainda** — a nota já está autorizada na SEFAZ!",
      "No módulo emissor do Enterprise ERP, clique em **Consultar / Retorno / Adicionar Protocolo** (ou baixe o XML/protocolo pelo portal da SEFAZ usando a chave de acesso).",
      "Sincronize o protocolo na venda para mudar o status para **Autorizada** e liberar o DANFE.",
    ],
  },
  {
    codigo: "539",
    titulo: "Duplicidade de NF-e com diferença na Chave de Acesso",
    categoria: "Cadastro",
    causa: "Já existe uma NF-e **autorizada na SEFAZ** com o mesmo **CNPJ + modelo + série + número**, mas algum campo que compõe a chave mudou (ex.: data de emissão, código numérico `cNF` ou tipo de emissão/contingência).",
    comoCorrigir: [
      "Consulte o **número da nota na SEFAZ** (ou na aba *Envios / Retorno* do emissor) para descobrir se essa numeração pertence a **esta mesma venda** ou a **outra venda anterior**.",
      "Se for **esta mesma venda**: recupere o XML autorizado e importe/adicione o protocolo no Enterprise ERP (sem reenviar).",
      "Se for **outra venda** (sequência de numeração desatualizada): ajuste o contador de numeração da série no ERP para o **próximo número livre** e emita novamente.",
      "Nunca delete nem duplique a venda antes de confirmar qual documento está autorizado na SEFAZ.",
    ],
  },
];

export function buscarRejeicaoSefaz(pergunta: string): RejeicaoSefaz[] {
  const q = pergunta.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const codeMatch = q.match(/\b(204|209|210|233|234|302|508|510|521|539|590|591|600|694|725|728|778|794|806)\b/);
  if (codeMatch) {
    return REJEICOES_SEFAZ.filter((r) => r.codigo === codeMatch[1]);
  }
  const scored = REJEICOES_SEFAZ.map((r) => {
    let score = 0;
    const hay = `${r.codigo} ${r.titulo} ${r.categoria} ${r.causa}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (/duplicid|nota ja emitida|ja autorizada|chave de acesso/.test(q) && /duplicid/.test(hay)) score += 7;
    if (/inscricao estadual|\bie\b|indiedest|sintegra|ccc/.test(q) && /inscricao estadual|\bie\b/.test(hay)) score += 6;
    if (/denegad/.test(q) && /denegad/.test(hay)) score += 8;
    if (/isento/.test(q) && /isento/.test(hay)) score += 6;
    if (/nao contribuinte/.test(q) && /nao contribuinte/.test(hay)) score += 6;
    if (/\bcst\b/.test(q) && /\bcst\b/.test(hay)) score += 4;
    if (/\bcsosn\b/.test(q) && /\bcsosn\b/.test(hay)) score += 4;
    if (/\bcfop\b/.test(q) && /\bcfop\b/.test(hay)) score += 4;
    if (/difal/.test(q) && /difal/.test(hay)) score += 5;
    if (/cest/.test(q) && /cest/.test(hay)) score += 5;
    if (/ncm/.test(q) && /ncm/.test(hay)) score += 5;
    if (/nfce|nfc-e/.test(q) && /nfc-e/.test(hay)) score += 5;
    if (/simples/.test(q) && /simples/.test(hay)) score += 3;
    if (/rejei/.test(q) && (r.codigo === "508" || r.codigo === "600" || r.codigo === "521")) score += 2;
    return { r, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.length ? scored.slice(0, 3).map((x) => x.r) : REJEICOES_SEFAZ.filter((r) => ["508", "600", "521"].includes(r.codigo));
}

export function formatRejeicoesMarkdown(items: RejeicaoSefaz[]): string {
  const parts = items.map((r) => {
    const lines = [
      `### Rejeição **${r.codigo}** — ${r.titulo} (\`${r.categoria}\`)`,
      `**Causa:** ${r.causa}`,
    ];
    if (r.permitidos) lines.push(`**Códigos permitidos:** ${r.permitidos}`);
    lines.push("**Como corrigir no Enterprise ERP:**");
    r.comoCorrigir.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
    return lines.join("\n");
  });
  parts.push(
    "",
    "> _Dica:_ para analisar uma venda real do seu banco, pergunte por exemplo: **\"Diagnosticar CFOP e CST da venda 2025\"**."
  );
  return parts.join("\n\n---\n\n");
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
    return `Não encontrei a venda **#${numeroVenda}** neste banco de dados para diagnosticar CFOP/CST.\n\nSe a rejeição aconteceu em outro banco/cliente, informe o **código da rejeição** (ex.: \`508\`, \`600\`, \`521\`) que eu explico a causa e como corrigir.`;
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
