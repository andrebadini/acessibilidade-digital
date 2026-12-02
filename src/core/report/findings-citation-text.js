import { lowerFirst } from './findings-board.js';
import { LEAN_FINDINGS_SECTION_NUMBER, LEAN_REPORT_TITLE, leanHeaderPageText } from './lean-report.js';

// Texto das constatações de desconformidade (1.2.1), para o botão “Baixar texto das constatações (TXT)”.
//
// Quem fiscaliza cola estes parágrafos em ofício, notificação ou auto. Cada um aponta o cartão do
// relatório de onde saiu (“Conforme item 3.2 do Relatório…”) e segue com o MESMO texto para citação que
// o cartão mostra — a função parte dos dados dos cartões (`projectLeanReport`), não do que está desenhado
// na tela, para o arquivo e o relatório não divergirem. Sem hash e sem IDs internos: o cabeçalho
// identifica o relatório pelos mesmos valores do cabeçalho dele (página avaliada, data, versão).

export const FINDINGS_CITATION_TEXT_TITLE = 'Constatações de desconformidade — texto para citação';
export const FINDINGS_CITATION_TEXT_EMPTY = 'Nenhuma desconformidade com texto para citação nesta auditoria.';
const TOOL_NAME = 'Audita Acessibilidade';

/** Um parágrafo por cartão com texto para citação, cada um com o número do SEU cartão. */
export function findingsCitationParagraphs(data) {
  const findings = Array.isArray(data?.findings) ? data.findings : [];
  const paragraphs = [];
  for (const card of findings) {
    const citation = typeof card?.citation === 'string' ? card.citation.replace(/\s+/gu, ' ').trim() : '';
    // Cartão sem texto para citação (por exemplo, um alerta) é pulado sem renumerar os seguintes: o
    // número é o endereço do cartão no relatório, não a posição no arquivo.
    if (!citation || typeof card.reportItemRef !== 'string' || !card.reportItemRef) continue;
    paragraphs.push({
      reportItemRef: card.reportItemRef,
      itemId: card.itemId,
      text: `Conforme item ${card.reportItemRef} do ${LEAN_REPORT_TITLE} gerado pela ferramenta ${TOOL_NAME}, ${lowerFirst(citation)}`,
    });
  }
  return paragraphs;
}

/**
 * O arquivo inteiro: cabeçalho curto e os parágrafos separados por uma linha em branco. Devolve
 * `{ text: '', count: 0 }` quando nenhum cartão tem texto para citação — o botão fica desabilitado.
 */
export function buildFindingsCitationText(data) {
  const paragraphs = findingsCitationParagraphs(data);
  if (paragraphs.length === 0) return Object.freeze({ text: '', count: 0 });
  const header = data.header ?? {};
  const section = LEAN_FINDINGS_SECTION_NUMBER;
  const lines = [
    FINDINGS_CITATION_TEXT_TITLE,
    `${LEAN_REPORT_TITLE} — ${TOOL_NAME}${header.extensionVersion ? ` ${header.extensionVersion}` : ''}`,
    `Página avaliada: ${leanHeaderPageText(header)}`,
    `Data da auditoria: ${header.completedAtLabel}`,
    `Os itens citados (${section}.1, ${section}.2, …) são os cartões da seção ${section} do relatório (HTML ou PDF) baixado desta mesma auditoria. Quem usa o texto confere e adapta.`,
  ];
  const text = `${lines.join('\n')}\n\n${paragraphs.map(paragraph => paragraph.text).join('\n\n')}\n`;
  return Object.freeze({ text, count: paragraphs.length });
}
