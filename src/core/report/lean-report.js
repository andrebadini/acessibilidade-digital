// Relatório enxuto (1.2.0): UMA montagem para as três saídas — o HTML entregue, o PDF (o mesmo HTML no
// modo de impressão) e o relatório dentro da extensão. A montagem devolve uma árvore neutra
// (`{ tag, attrs, children }`), que vira texto HTML (`leanTreeToHtml`) ou nós do DOM (`leanTreeToDom`).
// Assim as três saídas têm a mesma ordem, os mesmos títulos e as mesmas frases por construção.
//
// Só apresenta o que a ReportViewV1 já afirma: nenhum resultado é recalculado aqui. Hashes, IDs internos,
// motor/regra/versão por ocorrência e passos longos de revisão ficam fora do texto legível; o JSON
// continua sendo o registro técnico completo e o CSV traz a lista completa de ocorrências.

import { NBR17225_ITEMS } from '../normative/nbr17225.js';
import { CONSUMER_ACCESSIBILITY_FIXED_BASIS } from '../legal/consumer-basis.js';
import { accessibilityGuidance, recordedLabelComparisons } from './plain-language-guidance.js';
import { IMPACT_LABELS } from './impact-labels.js';
import { EVIDENCE_TREATMENTS_V1, GUIDED_REVIEW_TREATMENT_V1, EVIDENCE_FICHE_TREATMENT_V1 } from './evidence-treatment.js';
import { evidenceCaptureSize, evidenceHighlight } from './evidence-highlight.js';
import { EVIDENCE_CROP_PAGE_ORIGIN_ARIA, evidenceMediaParts, integralCropSource, elementCropSource } from './evidence-crop.js';
import { TAB_READING_QUESTION, TAB_READING_SECTION_TITLE, tabReadingShouldSayText } from './tab-reading-text.js';
import { decodePngDataUrl } from '../evidence/png.js';
import { ANSWER_LABELS, compareItemIds, describeEvidenceElement, formatLocalInstant } from './lay-review.js';
import { consolidatedCitationParagraph, GENERIC_AUTOMATIC_FINDING, scoreboardSentence } from './findings-board.js';
import { readerMapPresentation } from './reader-map-presentation.js';
import { KEYBOARD_MAP_INTRO, KEYBOARD_MAP_TAB_HELP, keyboardMapCountsText, keyboardMapPresentation } from './keyboard-map-presentation.js';
import { HUMAN_REVIEW_EMPTY } from './human-review-presentation.js';
import { marksCropParts } from './review-marks-presentation.js';
import { listedLimitations, viewportSummary } from './text-policy.js';
import { glyphSvgAttributes } from './glyph-icons.js';

export const LEAN_REPORT_TITLE = 'Relatório de acessibilidade digital';
export const LEAN_REPORT_DISCLAIMER = 'Resultado automático no escopo observado; não é certificação de conformidade.';
export const LEAN_SECTION_TITLES = Object.freeze([
  'Resumo',
  'O que corrigir primeiro',
  'Constatações por item da ABNT',
  'Revisão humana',
  'Mapas de leitura e de teclado',
  'Matriz ABNT NBR 17225',
  'Método e limites',
]);
// Número da seção "Constatações por item da ABNT" (o índice 2 acima, contado a partir de 1). Os cartões
// de "Não conformidades e alertas" são numerados 3.1, 3.2, … a partir dele: é a remissão que o texto
// das constatações (TXT) usa para apontar o cartão no HTML/PDF da mesma auditoria.
export const LEAN_FINDINGS_SECTION_NUMBER = LEAN_SECTION_TITLES.indexOf('Constatações por item da ABNT') + 1;
export const LEAN_SECTION_NAV_LABELS = Object.freeze([
  'Resumo', 'Corrigir primeiro', 'Constatações', 'Revisão humana', 'Mapas', 'Matriz ABNT', 'Método',
]);

// Limites de volume do texto legível. Páginas reais geram milhares de ocorrências; o que passa daqui
// fica no CSV (lista completa) e no JSON (registro técnico).
export const LEAN_EXAMPLES_PER_ITEM = 3;
export const LEAN_PRIORITY_LIMIT = 5;
export const LEAN_REVIEW_ROWS_LIMIT = 200;
export const LEAN_MAP_PROBLEM_LIMIT = 60;
export const LEAN_GALLERY_LIMIT = 200;
const LEAN_LIMITATION_LIMIT = 5;

const SVG_NS = 'http://www.w3.org/2000/svg';
const NO_ITEM = '__none__';
const GROUPS = Object.freeze(['failed', 'alerts', 'humanReview', 'passed']);
const ITEM_BY_ID = new Map(NBR17225_ITEMS.map(item => [item.id, item]));
const IMPACT_ORDER = Object.freeze(['critical', 'serious', 'moderate', 'minor']);
const STATUS_LABELS = Object.freeze({
  pending: 'Pendente', complete: 'Concluída', partial: 'Concluída com limitações', cancelled: 'Cancelada', failed: 'Falhou',
});
const OUTCOME_LABELS = Object.freeze({
  failed: 'Não atendido', passed: 'Atendido', cantTell: 'Sem conclusão', untested: 'Sem conclusão', inapplicable: 'Não aplicável',
});
const CLASSIFICATION_LABELS = Object.freeze({
  requirement: 'Requisito', recommendation: 'Recomendação', 'best-practice': 'Boa prática', editorial: 'Alerta editorial',
});
// Assunto de cada seção da norma, descrito pelos itens que ela contém (não é o título oficial impresso).
const CHAPTER_SUBJECTS = Object.freeze({
  '5.1': 'foco e teclado', '5.2': 'imagens', '5.3': 'títulos', '5.4': 'regiões da página', '5.5': 'listas',
  '5.6': 'tabelas', '5.7': 'links e navegação', '5.8': 'botões e controles', '5.9': 'formulários',
  '5.10': 'apresentação e responsividade', '5.11': 'cores e contraste', '5.12': 'texto e espaçamento',
  '5.13': 'página e código', '5.14': 'áudio e vídeo', '5.15': 'animações', '5.16': 'tempo e interrupções',
});
// Nota do positivo cujo item também tem resultado não positivo em outra verificação.
const ALSO_IN_TEXT = Object.freeze({
  failed: 'há também falha neste item', alerts: 'há também alerta neste item', humanReview: 'há também suspeita a confirmar neste item',
});
const TONE = Object.freeze({
  failed: { icon: '✕', label: 'Não conformidade' },
  alerts: { icon: '!', label: 'Alerta' },
  humanReview: { icon: '?', label: 'A confirmar' },
  passed: { icon: '✓', label: 'Positivo' },
});

// ------------------------------------------------------------------------------------------------
// Árvore neutra
// ------------------------------------------------------------------------------------------------

/** Nó da árvore. Filhos `null`/`false` são ignorados; listas são achatadas; texto vira nó de texto. */
export function h(tag, attrs = {}, ...children) {
  return { tag, attrs: attrs ?? {}, children: flatten(children) };
}

function flatten(values, output = []) {
  for (const value of values) {
    if (value === null || value === undefined || value === false) continue;
    if (Array.isArray(value)) flatten(value, output);
    else output.push(typeof value === 'number' ? String(value) : value);
  }
  return output;
}

const VOID = new Set(['img', 'br', 'meta', 'input']);

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/gu, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

export function leanTreeToHtml(node) {
  if (typeof node === 'string') return escapeHtml(node);
  if (Array.isArray(node)) return node.map(leanTreeToHtml).join('');
  const attrs = Object.entries(node.attrs)
    .filter(([, value]) => value !== null && value !== undefined && value !== false)
    .map(([name, value]) => value === true ? ` ${name}` : ` ${name}="${escapeHtml(value)}"`).join('');
  if (VOID.has(node.tag)) return `<${node.tag}${attrs}>`;
  return `<${node.tag}${attrs}>${node.children.map(leanTreeToHtml).join('')}</${node.tag}>`;
}

export function leanTreeToDom(document, node, svg = false) {
  if (typeof node === 'string') {
    if (typeof document.createTextNode === 'function') return document.createTextNode(node);
    const span = document.createElement('span');
    span.textContent = node;
    return span;
  }
  const inSvg = svg || node.tag === 'svg';
  const element = inSvg ? document.createElementNS(SVG_NS, node.tag) : document.createElement(node.tag);
  for (const [name, value] of Object.entries(node.attrs)) {
    if (value === null || value === undefined || value === false) continue;
    element.setAttribute(name, value === true ? '' : String(value));
  }
  if (node.children.length === 1 && typeof node.children[0] === 'string') {
    element.textContent = node.children[0];
  } else {
    for (const child of node.children) element.append(leanTreeToDom(document, child, inSvg));
  }
  return element;
}

/**
 * Registro de imagens para o HTML entregue: cada PNG entra UMA vez num `<defs>` e os recortes o usam por
 * `<use>`. A tela do relatório usa o registro do documento (`crop-image-registry.js`), com a mesma forma.
 */
export function createLeanImageRegistry() {
  const byKey = new Map();
  const definitions = [];
  return {
    reference(dataUrl, size) {
      const key = `${size.width}x${size.height}\u0000${dataUrl}`;
      if (byKey.has(key)) return byKey.get(key);
      const id = `report-image-${definitions.length + 1}`;
      definitions.push({ id, dataUrl, width: size.width, height: size.height });
      byKey.set(key, id);
      return id;
    },
    count: () => definitions.length,
    tree() {
      if (definitions.length === 0) return null;
      return h('svg', { class: 'evidence-definitions', 'aria-hidden': 'true', width: 0, height: 0, focusable: 'false' },
        h('defs', {}, definitions.map(image => h('image', {
          id: image.id, href: image.dataUrl, width: image.width, height: image.height, preserveAspectRatio: 'xMidYMid meet',
        }))));
    },
  };
}

// ------------------------------------------------------------------------------------------------
// Utilidades de apresentação
// ------------------------------------------------------------------------------------------------

function plural(count, singular, pluralForm) { return `${count} ${count === 1 ? singular : pluralForm}`; }
function groupedInteger(value) { return String(value).replace(/\B(?=(?:\d{3})+(?!\d))/gu, '.'); }

function isSafePng(value) { return typeof value === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/u.test(value); }

function firstSentence(value, max = 220) {
  const text = String(value ?? '').replace(/\s+/gu, ' ').trim();
  if (!text) return '';
  const match = /^(.+?[.!?…])(\s|$)/u.exec(text);
  const sentence = match ? match[1] : text;
  return sentence.length > max ? `${sentence.slice(0, max - 1).trimEnd()}…` : sentence;
}

/** Separa a primeira frase do restante: ["O que acontece.", "O que fazer."]; sem segunda frase, ['', '']. */
function splitLeadSentence(value) {
  const text = String(value ?? '').replace(/\s+/gu, ' ').trim();
  const match = /^(.+?[.!?…])\s+(\S.*)$/u.exec(text);
  return match ? [match[1], match[2]] : ['', ''];
}

function clip(value, max) {
  const text = String(value ?? '').replace(/\s+/gu, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Seletor curto: os dois últimos passos, sem o caminho inteiro desde `html > body`. */
export function shortSelector(css) {
  if (typeof css !== 'string' || !css.trim()) return '';
  const steps = css.split('>').map(step => step.trim()).filter(Boolean);
  const tail = steps.slice(-2).join(' > ');
  return clip(steps.length > 2 ? `… > ${tail}` : tail, 72);
}

function itemAnchor(itemId) { return `item-${String(itemId).replace(/[^0-9A-Za-z]+/gu, '-')}`; }

function wcagIds(criteria) {
  return [...new Set((criteria ?? []).filter(value => typeof value === 'string' && value))]
    .sort((left, right) => compareItemIds(left, right));
}

function impactRank(impact) { const index = IMPACT_ORDER.indexOf(impact); return index < 0 ? 99 : index; }

function occurrenceOutcome(occurrence) {
  const answer = occurrence.decision?.answer;
  if (occurrence.outcome === 'failed' || answer === 'não conforme') return 'failed';
  if (answer === 'conforme') return 'passed';
  if (answer === 'não se aplica') return 'inapplicable';
  if (answer === 'não foi possível determinar') return 'cantTell';
  return occurrence.outcome;
}

/** O mesmo recorte por item que o relatório usa desde a 1.1.61: uma verificação, um item da norma. */
export function itemCheckResult(issue, itemId) {
  const occurrences = issue.occurrences.filter(occurrence => itemId === NO_ITEM ? !occurrence.itemId : occurrence.itemId === itemId);
  const outcomes = occurrences.map(occurrenceOutcome);
  if (issue.occurrences.length === 0) outcomes.push(issue.displayOutcome);
  const outcome = outcomes.includes('failed') ? 'failed' : outcomes.some(value => ['cantTell', 'untested'].includes(value)) ? 'cantTell'
    : outcomes.includes('passed') ? 'passed' : outcomes.length ? 'inapplicable' : 'untested';
  const classifications = [...new Set(occurrences.map(occurrence => occurrence.classification))];
  if (issue.occurrences.length === 0) classifications.push(issue.classification);
  const normative = classifications.includes('requirement');
  const result = ['passed', 'inapplicable'].includes(outcome) ? 'passed' : outcome === 'failed' ? (normative ? 'failed' : 'alerts') : 'humanReview';
  return { outcome, result, occurrences };
}

// ------------------------------------------------------------------------------------------------
// Projeção
// ------------------------------------------------------------------------------------------------

function elementEvidenceFor(occurrence, evidenceById) {
  for (const id of occurrence.evidenceRefs ?? []) {
    const evidence = evidenceById.get(id);
    if (evidence?.kind === 'element') return evidence;
  }
  return null;
}

// Limitações que mudam o que o resultado significa (modo de captura, cópia recarregada, observação
// passiva) vêm primeiro: a lista curta corta o resto, e estas não podem cair no corte.
const PRIORITY_LIMITATION_CODES = Object.freeze([
  'ATTACHED_COPY_RELOADED', 'DYNAMIC_PROBES_OMITTED_PASSIVE', 'PIXEL_CAPTURE_OMITTED', 'FULL_PAGE_CAPTURE_OMITTED',
  'FULL_PAGE_CAPTURE_NOT_ATTEMPTED',
]);

function limitationLines(executive) {
  const clauses = [...(executive.limitationClauses ?? [])];
  const entries = listedLimitations(executive.limitations ?? []).map((value, index) => {
    const match = /^([A-Z][A-Z0-9_]{2,}):\s+(.*)$/su.exec(value);
    const priority = match ? PRIORITY_LIMITATION_CODES.indexOf(match[1]) : -1;
    // A frase inteira (até um teto): algumas limitações declaram um efeito na segunda frase, como o
    // redimensionamento momentâneo da área de captura na observação passiva.
    return { text: clip(match ? match[2] : value, 420), rank: priority < 0 ? 100 + index : priority };
  }).sort((left, right) => left.rank - right.rank);
  const lines = [];
  for (const line of [...clauses, ...entries.map(entry => entry.text)]) {
    // A ressalva única do documento já diz que não é declaração de conformidade.
    if (/não constitui declaração de conformidade/u.test(line)) continue;
    if (!line || lines.some(known => known === line || known.startsWith(line) || line.startsWith(known))) continue;
    lines.push(line);
  }
  return { shown: lines.slice(0, LEAN_LIMITATION_LIMIT), omitted: Math.max(0, lines.length - LEAN_LIMITATION_LIMIT) };
}

/**
 * Projeção pura da ReportViewV1 no relatório enxuto: os números do resumo, as prioridades, um cartão
 * por item da norma e as listas curtas. Exportada para os testes e para medir sem desenhar.
 */
export function projectLeanReport(view) {
  const evidenceById = new Map(view.technicalEvidence.map(evidence => [evidence.evidenceId, evidence]));
  const board = view.findingsBoard ?? null;
  const boardByItem = new Map((board?.groups?.notMet ?? []).map(entry => [entry.itemId, entry]));
  const byItem = new Map();
  for (const group of GROUPS) {
    for (const issue of view.issues[group]) {
      for (const itemId of new Set(issue.abntItemIds.length ? issue.abntItemIds : [NO_ITEM])) {
        const check = itemCheckResult(issue, itemId);
        const key = `${check.result}\u0000${itemId}`;
        if (!byItem.has(key)) byItem.set(key, { itemId, result: check.result, checks: [] });
        byItem.get(key).checks.push({ issue, ...check });
      }
    }
  }
  // A comparação entre texto visível e nome acessível (5.13.7) é registro de elemento, não pergunta
  // geral: quando o checklist a traz, ela vira um cartão de suspeita a confirmar, com os pares gravados.
  const liftedChecklist = new Set();
  for (const card of view.checklist ?? []) {
    if (!card.abntItemIds.includes('5.13.7') || card.occurrences.some(occurrence => occurrence.decision)) continue;
    const refs = new Set(card.occurrences.flatMap(occurrence => occurrence.evidenceRefs ?? []));
    if (!recordedLabelComparisons('5.13.7', view.technicalEvidence.filter(evidence => refs.has(evidence.evidenceId))).length) continue;
    liftedChecklist.add(card.checkKey);
    const key = 'humanReview\u00005.13.7';
    if (!byItem.has(key)) byItem.set(key, { itemId: '5.13.7', result: 'humanReview', checks: [] });
    byItem.get(key).checks.push({ issue: card, ...itemCheckResult(card, '5.13.7'), result: 'humanReview' });
  }
  const cards = [...byItem.values()].map(entry => buildCard(entry, evidenceById, boardByItem));
  const sortCards = (left, right) => (left.itemId === NO_ITEM) - (right.itemId === NO_ITEM) || compareItemIds(left.itemId, right.itemId);
  const findings = cards.filter(card => ['failed', 'alerts'].includes(card.result))
    .sort((left, right) => (left.result === 'failed' ? 0 : 1) - (right.result === 'failed' ? 0 : 1) || sortCards(left, right));
  // Número de cada cartão dentro da seção 3, na ordem em que aparecem (3.1, 3.2, …). Não é o item da
  // ABNT (5.2.1 etc.): é o endereço do cartão neste relatório, igual na tela, no HTML e no PDF.
  for (const [index, card] of findings.entries()) card.reportItemRef = `${LEAN_FINDINGS_SECTION_NUMBER}.${index + 1}`;
  const suspects = cards.filter(card => card.result === 'humanReview').sort(sortCards);
  // Um item pode ter uma verificação atendida e outra com falha (por exemplo, duas regras no mesmo item).
  // O positivo continua na lista — é o que o indicador "Resultados positivos" conta —, mas com a nota de
  // que o item também aparece acima como falha, alerta ou suspeita, para ninguém ler o item como atendido.
  const positives = cards.filter(card => card.result === 'passed').sort(sortCards).map(card => ({
    ...card,
    alsoIn: card.itemId === NO_ITEM ? null
      : findings.find(other => other.itemId === card.itemId)?.result
        ?? (suspects.some(other => other.itemId === card.itemId) ? 'humanReview' : null),
  }));
  const priorities = [...findings].sort((left, right) => (left.result === 'failed' ? 0 : 1) - (right.result === 'failed' ? 0 : 1)
    || impactRank(left.impact) - impactRank(right.impact) || right.elementCount - left.elementCount || sortCards(left, right))
    .slice(0, LEAN_PRIORITY_LIMIT);

  const counts = view.executive.counts;
  const impactCounts = new Map((view.filters?.impact ?? []).map(row => [row.id, row.count]));
  const coverage = view.executive.coverage;
  const tabRows = view.tabReading?.rows ?? [];
  const tabIds = new Set(tabRows.map(row => row.occurrenceId));
  const answeredTab = tabRows.filter(row => row.answer);
  const decisions = (view.reviewHistory ?? []).filter(entry => !tabIds.has(entry.occurrenceId));
  const pendingCards = (view.checklist ?? []).filter(card => !liftedChecklist.has(card.checkKey) &&
    (card.occurrences.length === 0 || card.occurrences.some(occurrence => !occurrence.decision)));
  const pendingChecklist = pendingCards.length;
  const checklistPages = new Map();
  for (const card of (view.checklist ?? []).filter(card => !liftedChecklist.has(card.checkKey))) {
    checklistPages.set(card.pageId, (checklistPages.get(card.pageId) ?? 0) + card.occurrences.length);
  }
  const tabProgress = view.tabReading?.progress ?? { total: tabRows.length, answered: answeredTab.length };
  const matrixRows = [...view.matrix].sort((left, right) => compareItemIds(left.id, right.id));
  const chapters = new Map();
  for (const row of matrixRows) {
    const chapter = row.id.split('.').slice(0, 2).join('.');
    if (!chapters.has(chapter)) chapters.set(chapter, { chapter, subject: CHAPTER_SUBJECTS[chapter] ?? '', failed: 0, passed: 0, inapplicable: 0, pending: 0, total: 0 });
    const target = chapters.get(chapter);
    const key = row.outcome === 'failed' ? 'failed' : row.outcome === 'passed' ? 'passed' : row.outcome === 'inapplicable' ? 'inapplicable' : 'pending';
    target[key] += 1; target.total += 1;
  }
  const methodology = view.methodology;
  return {
    header: {
      url: view.executive.identity.finalUrl,
      pageCount: view.executive.pages.length,
      completedAt: view.executive.identity.completedAt,
      completedAtLabel: formatLocalInstant(view.executive.identity.completedAt, view.timezone ?? 'UTC'),
      extensionVersion: methodology.versions.extension,
      status: view.executive.status,
      statusLabel: STATUS_LABELS[view.executive.status] ?? 'Não informado',
    },
    kpis: [
      ['failed', 'Não conformidades', counts.errors],
      ['alerts', 'Recomendações e alertas', counts.alerts],
      ['humanReview', 'Suspeitas a confirmar', counts.humanReview],
      ['passed', 'Resultados positivos', counts.positive],
    ].map(([group, label, count]) => ({
      group, label, value: count.checkKeys, occurrences: count.occurrences, icon: TONE[group].icon,
      detail: group === 'passed' ? plural(count.checkKeys, 'verificação atendida', 'verificações atendidas')
        : `${plural(count.checkKeys, 'verificação', 'verificações')} · ${plural(count.occurrences, 'ocorrência', 'ocorrências')}`,
    })),
    scoreboard: board?.scoreboard ?? null,
    recommendations: board?.recommendations ?? null,
    impacts: IMPACT_ORDER.map(impact => ({ impact, label: IMPACT_LABELS[impact], count: impactCounts.get(impact) ?? 0 })),
    coverage: coverage?.status === 'available'
      ? `Cobertura automática: ${coverage.percent} — ${coverage.numerator} de ${coverage.denominator} testes do motor próprio chegaram a uma conclusão automática.`
      : 'Cobertura automática: indisponível nesta auditoria.',
    limitations: limitationLines(view.executive),
    priorities,
    findings,
    suspects,
    positives,
    review: {
      decisions: decisions.slice(0, LEAN_REVIEW_ROWS_LIMIT),
      decisionsOmitted: Math.max(0, decisions.length - LEAN_REVIEW_ROWS_LIMIT),
      tabRows: answeredTab.slice(0, LEAN_REVIEW_ROWS_LIMIT),
      tabFinding: typeof view.tabReading?.findingText === 'string' ? view.tabReading.findingText : '',
      answered: decisions.length + answeredTab.length,
      pendingChecklist,
      checklistOccurrences: pageTokens(checklistPages),
      pendingSuspects: suspects.length,
      pendingTab: Math.max(0, (tabProgress.total ?? 0) - (tabProgress.answered ?? 0)),
    },
    matrix: {
      chapters: [...chapters.values()],
      failed: matrixRows.filter(row => row.outcome === 'failed'),
      pending: matrixRows.filter(row => ['cantTell', 'untested'].includes(row.outcome)),
      all: matrixRows,
    },
    method: {
      name: methodology.methodology.name,
      coreRuleCount: methodology.methodology.coreRuleCount,
      supplementalRuleCount: methodology.methodology.supplementalRuleCount,
      itemCount: methodology.methodology.itemCount,
      viewport: viewportSummary(methodology.viewport),
      sources: (methodology.normative?.sources ?? []).map(source => ({ title: source.title, version: source.version, url: source.url ?? null })),
    },
  };
}

// Ocorrências por página, num atributo (não é texto legível): é como a tela e os testes de lote conferem
// que nenhuma página ficou de fora sem o relatório listar cada ocorrência (a lista completa é o CSV).
function pageTokens(counts) {
  return [...counts].sort(([left], [right]) => left.localeCompare(right)).map(([pageId, count]) => `${pageId}:${count}`).join(' ');
}

function buildCard({ itemId, result, checks }, evidenceById, boardByItem) {
  const occurrences = [];
  const seen = new Set();
  const pageCounts = new Map();
  for (const check of checks) {
    for (const occurrence of check.occurrences) {
      if (seen.has(occurrence.occurrenceId)) continue;
      seen.add(occurrence.occurrenceId);
      occurrences.push(occurrence);
      pageCounts.set(check.issue.pageId, (pageCounts.get(check.issue.pageId) ?? 0) + 1);
    }
    if (!pageCounts.has(check.issue.pageId)) pageCounts.set(check.issue.pageId, 0);
  }
  const official = ITEM_BY_ID.get(itemId);
  const title = official?.title ?? checks[0].issue.title;
  const impact = [...checks.map(check => check.issue.impact), ...occurrences.map(occurrence => occurrence.impact)]
    .filter(Boolean).sort((left, right) => impactRank(left) - impactRank(right))[0] ?? null;
  const outcome = result === 'humanReview' ? 'cantTell' : result === 'passed' ? 'passed' : 'failed';
  const guidance = accessibilityGuidance({ itemId, title, outcome });
  // A orientação específica do item vale mais; sem ela, a orientação registrada pela própria regra é
  // mais útil do que a frase genérica ("Revise … no trecho indicado").
  const remediation = checks.map(check => check.issue.remediation).find(value => typeof value === 'string' && value.trim()) ?? null;
  const specificCorrection = !/^(Se a revisão confirmar um problema neste item: )?Revise “/u.test(guidance.correction);
  // Orientação com mais de uma frase segue sempre a forma "o que acontece. O que fazer." (veja
  // `remediation-policy.js`): a primeira frase é a observação e só o restante é a correção. Mostrar a
  // primeira em "Como corrigir" repetia o problema no lugar da solução.
  const [remediationLead, remediationAction] = splitLeadSentence(remediation);
  const remediationFix = remediationAction || remediation;
  const correction = specificCorrection || !remediation ? guidance.correction
    : outcome === 'failed' ? remediationFix : `Se a revisão confirmar o problema: ${remediationFix}`;
  const boardEntry = result === 'failed' ? boardByItem.get(itemId) ?? null : null;
  const boardTexts = [...new Set((boardEntry?.findings ?? []).map(finding => finding.text).filter(Boolean))];
  const justifications = [...new Set(occurrences.map(occurrence => occurrence.justification).filter(value => typeof value === 'string' && value))];
  // A frase genérica do quadro ("a verificação automática registrou falha") não diz o que foi visto:
  // quando ela é tudo o que há, vale a observação da própria regra e, depois, a justificativa.
  const informativeBoardTexts = boardTexts.filter(text => text !== GENERIC_AUTOMATIC_FINDING);
  const foundSource = informativeBoardTexts.length ? informativeBoardTexts
    : remediationAction ? [remediationLead]
      : justifications.length ? justifications : boardTexts;
  const found = foundSource.length
    ? clip(foundSource.slice(0, 2).map(value => firstSentence(value, 200)).join(' '), 320)
    : firstSentence(guidance.observed, 220);
  const elementKeys = new Set();
  const examples = [];
  const exampleEvidence = new Set();
  for (const occurrence of occurrences) {
    const evidence = elementEvidenceFor(occurrence, evidenceById);
    elementKeys.add(evidence ? `${evidence.pageId}|${evidence.nodeId ?? evidence.evidenceId}` : occurrence.occurrenceId);
    if (!evidence || examples.length >= LEAN_EXAMPLES_PER_ITEM || exampleEvidence.has(evidence.evidenceId)) continue;
    exampleEvidence.add(evidence.evidenceId);
    const described = describeEvidenceElement(evidence);
    examples.push({ occurrenceId: occurrence.occurrenceId, evidence, label: described?.label ?? 'elemento', selector: shortSelector(evidence.selector?.css) });
  }
  const findingsForCitation = boardEntry?.findings ?? [];
  const citation = boardEntry && findingsForCitation.length
    ? (findingsForCitation.length === 1 ? findingsForCitation[0].citation
      : consolidatedCitationParagraph({ item: { id: itemId, title: boardEntry.title }, findings: findingsForCitation }))
    : '';
  const comparisons = itemId === '5.13.7'
    ? recordedLabelComparisons(itemId, examples.map(example => example.evidence)) : [];
  return {
    itemId, title, result, impact,
    classification: official?.classification ?? null,
    wcag: wcagIds(checks.flatMap(check => check.issue.wcag)),
    elementCount: elementKeys.size,
    occurrenceCount: occurrences.length,
    found, comparisons,
    affected: firstSentence(guidance.impact, 260),
    fix: firstSentence(correction, 260),
    check: remediation ? firstSentence(remediationFix, 220) : null,
    genericSignal: foundSource.length > 0 && foundSource.every(value => /conclusão dependente de revisão humana/u.test(value)),
    question: official ? (official.classification === 'recommendation'
      ? `A recomendação “${official.title}” está atendida nos elementos indicados?`
      : `O requisito “${official.title}” está atendido nos elementos indicados?`) : `“${title}” está atendido nos elementos indicados?`,
    examples,
    moreElements: Math.max(0, elementKeys.size - examples.length),
    citation,
    checkKeys: checks.map(check => check.issue.checkKey),
    pageOccurrences: pageTokens(pageCounts),
  };
}

// ------------------------------------------------------------------------------------------------
// Imagens
// ------------------------------------------------------------------------------------------------

function mediaFor(evidence, allEvidence, treatment, images, accessibleName) {
  if (!evidence || !images) return null;
  let artifact = null;
  let view = null;
  let origin = 'element';
  if (isSafePng(evidence.dataUrl)) {
    artifact = evidence;
  } else if (evidence.kind === 'element') {
    const crop = integralCropSource({ evidence: allEvidence, elementEvidence: evidence, targetImageSize: null });
    if (crop) { artifact = crop.artifact; view = crop.view; origin = 'page'; }
  }
  if (!artifact) return null;
  const parts = treatment && evidenceHighlight(artifact) ? evidenceMediaParts(artifact, treatment, view) : null;
  if (parts) {
    const id = images.reference(artifact.dataUrl, parts.image);
    return h('svg', {
      class: 'evidence-media evidence-media--marked', 'data-evidence-treatment': treatment.tone,
      ...(origin === 'page' ? { 'data-evidence-crop-source': evidence.fullPageEvidenceId } : {}),
      role: 'img', 'aria-label': `${accessibleName}. ${parts.legend}`,
      viewBox: `${parts.view.x} ${parts.view.y} ${parts.view.width} ${parts.view.height}`,
      width: parts.display.width, height: parts.display.height, preserveAspectRatio: 'xMidYMid meet', focusable: 'false',
    }, h('use', { href: `#${id}`, width: parts.image.width, height: parts.image.height }),
    parts.shapes.map(shape => h(shape.kind, Object.fromEntries(Object.entries(shape.attributes).map(([name, value]) => [name, String(value)])))));
  }
  // O tamanho declarado da captura (quando existe) é o mesmo que os recortes usam: assim a ficha da
  // página inteira e os recortes dela referenciam a MESMA imagem do registro.
  let size;
  try { const png = decodePngDataUrl(artifact.dataUrl); size = evidenceCaptureSize(artifact) ?? { width: png.width, height: png.height }; } catch { return null; }
  const id = images.reference(artifact.dataUrl, size);
  return h('svg', { class: 'evidence-media', role: 'img', 'aria-label': accessibleName, viewBox: `0 0 ${size.width} ${size.height}`,
    width: size.width, height: size.height, preserveAspectRatio: 'xMidYMid meet', focusable: 'false' },
  h('use', { href: `#${id}`, width: size.width, height: size.height }));
}

// ------------------------------------------------------------------------------------------------
// Peças visuais
// ------------------------------------------------------------------------------------------------

// ✕ e ✓ desenhados em SVG (veja `glyph-icons.js`); os demais símbolos continuam texto.
function glyph(symbol) {
  const attributes = glyphSvgAttributes(symbol);
  return attributes ? h('svg', attributes.svg, h('path', attributes.path)) : symbol;
}

function pill(kind, text, extra = {}) { return h('span', { class: `pill pill--${kind}`, ...extra }, text); }

function resultPill(result) {
  const tone = TONE[result];
  return h('span', { class: `pill pill--${result}`, 'data-result-pill': result },
    h('span', { class: 'pill__icon', 'aria-hidden': 'true', 'data-symbol': tone.icon }, glyph(tone.icon)), ` ${tone.label}`);
}

function impactBadge(impact, pending = false) {
  if (!impact) return null;
  return h('span', { class: `impact impact--${impact}`, 'data-impact-badge': impact },
    `${pending ? 'Impacto se confirmado' : 'Impacto'}: ${IMPACT_LABELS[impact] ?? impact}`);
}

function section(index, ...children) {
  const number = index + 1;
  return h('section', { class: 'report-section', id: `report-section-${number}`, 'data-report-section': number, 'aria-labelledby': `report-heading-${number}` },
    h('h2', { id: `report-heading-${number}` }, LEAN_SECTION_TITLES[index]), ...children);
}

function navigation() {
  return h('nav', { class: 'section-nav', 'aria-label': 'Seções do relatório', 'data-report-navigation': '' },
    h('ul', {}, LEAN_SECTION_NAV_LABELS.map((label, index) => h('li', {}, h('a', { href: `#report-section-${index + 1}` }, label)))));
}

function segmentedBar(scoreboard) {
  const parts = [
    ['failed', '✕', 'Não atendidos', scoreboard.notMet],
    ['passed', '✓', 'Atendidos', scoreboard.met],
    ['inapplicable', '—', 'Não aplicáveis', scoreboard.notApplicable],
    ['pending', '?', 'Sem conclusão', scoreboard.pending],
  ];
  const total = Math.max(1, scoreboard.requirements);
  let x = 0;
  const rects = parts.filter(([, , , count]) => count > 0).map(([tone, , , count]) => {
    const width = Math.round((count / total) * 1000 * 10) / 10;
    const rect = h('rect', { class: `bar-segment bar-segment--${tone}`, x, y: 0, width: Math.max(width, 0), height: 28 });
    x = Math.round((x + width) * 10) / 10;
    return rect;
  });
  return h('div', { class: 'requirements', 'data-requirements-bar': '' },
    h('h3', {}, `Requisitos obrigatórios da norma (${scoreboard.requirements})`),
    h('svg', { class: 'segmented-bar', viewBox: '0 0 1000 28', preserveAspectRatio: 'none', role: 'img', 'aria-label': scoreboardSentence(scoreboard), focusable: 'false' }, rects),
    h('ul', { class: 'bar-legend' }, parts.map(([tone, icon, label, count]) => h('li', { class: `bar-legend__item bar-legend__item--${tone}`, 'data-findings-tone': tone },
      h('span', { class: 'bar-legend__key', 'aria-hidden': 'true', 'data-symbol': icon }, glyph(icon)), h('span', { class: 'bar-legend__label' }, label), ' ',
      h('strong', { class: 'bar-legend__value' }, groupedInteger(count))))));
}

function impactChart(impacts) {
  const max = Math.max(1, ...impacts.map(row => row.count));
  return h('div', { class: 'impact-chart', 'data-impact-distribution': '' },
    h('h3', {}, 'Por impacto'),
    h('ul', { class: 'impact-bars' }, impacts.map(row => h('li', { class: `impact-bars__row impact-bars__row--${row.impact}` },
      h('span', { class: 'impact-bars__label' }, row.label),
      h('svg', { class: 'impact-bars__bar', viewBox: '0 0 100 12', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { class: 'impact-bars__track', x: 0, y: 0, width: 100, height: 12 }),
        row.count > 0 ? h('rect', { class: `impact-bars__fill impact-bars__fill--${row.impact}`, x: 0, y: 0, width: Math.max(2, Math.round(100 * row.count / max)), height: 12 }) : null),
      h('strong', { class: 'impact-bars__value' }, groupedInteger(row.count))))),
    h('p', { class: 'chart-note' }, 'Verificações com falha, alerta ou suspeita, pelo impacto para quem usa a página.'));
}

// ------------------------------------------------------------------------------------------------
// Seções
// ------------------------------------------------------------------------------------------------

/** "Página avaliada" do cabeçalho; o texto das constatações (TXT) repete exatamente este valor. */
export function leanHeaderPageText(header) {
  return header.pageCount > 1 ? `${header.url} e mais ${plural(header.pageCount - 1, 'página', 'páginas')}` : header.url;
}

function headerTree(data, mode) {
  const facts = [
    ['Página avaliada', leanHeaderPageText(data.header)],
    ['Data da auditoria', data.header.completedAtLabel],
    ['Versão da extensão que realizou a auditoria', data.header.extensionVersion],
    ['Estado da auditoria', data.header.statusLabel],
  ];
  return h('header', { class: 'report-head', 'data-report-header': '' },
    h('p', { class: 'report-head__brand' }, 'Audita Acessibilidade'),
    mode === 'app' ? h('p', { class: 'report-head__title' }, LEAN_REPORT_TITLE) : h('h1', { class: 'report-head__title' }, LEAN_REPORT_TITLE),
    h('dl', { class: 'report-head__facts' }, facts.map(([label, value]) => h('div', { class: 'fact', 'data-report-fact': label },
      h('dt', {}, label), h('dd', label === 'Estado da auditoria' ? { 'data-report-outcome': data.header.status } : {}, value)))),
    h('p', { class: 'report-head__disclaimer', 'data-report-disclaimer': '' }, LEAN_REPORT_DISCLAIMER));
}

function summaryTree(data) {
  return section(0,
    h('div', { class: 'kpi-grid', 'data-report-metrics': '' }, data.kpis.map(kpi => h('div', { class: `kpi kpi--${kpi.group}`, 'data-report-metric': kpi.group },
      h('span', { class: 'kpi__icon', 'aria-hidden': 'true', 'data-symbol': kpi.icon }, glyph(kpi.icon)),
      h('strong', { class: 'kpi__value' }, groupedInteger(kpi.value)),
      h('span', { class: 'kpi__label' }, kpi.label),
      h('span', { class: 'kpi__detail' }, kpi.detail)))),
    h('div', { class: 'summary-charts' },
      data.scoreboard ? segmentedBar(data.scoreboard) : null,
      impactChart(data.impacts)),
    h('p', { class: 'coverage-line', 'data-report-coverage': '' }, data.coverage),
    h('div', { class: 'limitations', 'data-report-limitations': '' },
      h('h3', {}, 'Limitações'),
      h('ul', {}, data.limitations.shown.length ? data.limitations.shown.map(line => h('li', {}, line)) : h('li', {}, 'Nenhuma limitação registrada.')),
      data.limitations.omitted ? h('p', { class: 'muted' }, `Mais ${plural(data.limitations.omitted, 'limitação registrada', 'limitações registradas')} no arquivo JSON.`) : null));
}

function prioritiesTree(data) {
  if (!data.priorities.length) {
    return section(1, h('p', { 'data-report-priorities-empty': '' }, 'Nenhuma não conformidade ou alerta a corrigir no que foi observado. Confira as suspeitas a confirmar.'));
  }
  return section(1,
    h('ol', { class: 'priority-list', 'data-report-priorities': '' }, data.priorities.map((card, index) => h('li', { class: `priority priority--${card.result}`, 'data-report-priority': card.itemId },
      // O número da prioridade é um elemento de verdade (a lista numerada já o diz ao leitor de tela). Um
      // ::before com contador por cima do cartão impedia o axe de medir o contraste dos textos ao lado.
      h('span', { class: 'priority__rank', 'aria-hidden': 'true' }, String(index + 1)),
      h('div', { class: 'priority__head' },
        h('a', { class: 'priority__title', href: `#${itemAnchor(card.itemId)}` }, card.title),
        h('span', { class: 'pill-row' },
          impactBadge(card.impact),
          card.itemId !== NO_ITEM ? pill('item', `ABNT ${card.itemId}`) : null,
          pill('count', plural(card.elementCount, 'elemento', 'elementos')))),
      h('p', { class: 'priority__fix' }, card.fix)))));
}

function examplesTree(card, view, options, tone) {
  if (!card.examples.length) return h('p', { class: 'muted' }, 'Nenhuma imagem de elemento foi registrada para este item.');
  const treatment = EVIDENCE_TREATMENTS_V1[tone] ?? null;
  const showMedia = options.mode !== 'print' || tone !== 'review';
  return h('div', { class: 'examples', 'data-report-examples': '' },
    h('ul', { class: 'example-list' }, card.examples.map((example, index) => {
      const accessibleName = `Exemplo ${index + 1}: ${example.label}`;
      const media = showMedia ? mediaFor(example.evidence, view.technicalEvidence, treatment, options.images, accessibleName) : null;
      return h('li', { class: 'example', 'data-report-example': example.evidence.kind },
        h('figure', { class: 'example__figure' },
          media ?? h('p', { class: 'example__noimage' }, 'Sem imagem deste elemento.'),
          h('figcaption', {}, h('span', { class: 'example__label' }, example.label),
            example.selector ? h('code', { class: 'example__selector' }, example.selector) : null)),
        options.highlight ? highlightControl(example.occurrenceId, `${card.title}, exemplo ${index + 1} de ${card.examples.length}`) : null);
    })),
    card.moreElements > 0 ? h('p', { class: 'examples__more', 'data-report-omitted': card.moreElements }, `+ ${plural(card.moreElements, 'outro elemento', 'outros elementos')}; lista completa no CSV.`) : null);
}

function highlightControl(occurrenceId, context) {
  return h('div', { class: 'highlight-control', 'data-report-live-action': 'worker-approved', 'data-report-highlight-control': occurrenceId, 'data-report-highlight-context': context },
    h('button', { type: 'button', class: 'button button--quiet', 'data-highlight-action': 'check', 'aria-label': `Verificar possibilidade de destaque — ${context}` }, 'Verificar possibilidade de destaque'));
}

function findingCardTree(card, view, options) {
  const tone = card.result === 'failed' ? 'failed' : 'advisory';
  const rows = [['O que foi encontrado', card.found], ['Quem é afetado', card.affected], ['Como corrigir', card.fix]];
  return h('article', { class: `finding-card finding-card--${card.result}`, id: itemAnchor(card.itemId), 'data-report-item-card': card.itemId, 'data-result': card.result, 'data-page-occurrences': card.pageOccurrences, tabindex: '-1' },
    h('h4', { class: 'finding-card__title' }, card.itemId === NO_ITEM ? card.title : h('span', {}, h('span', { class: 'finding-card__item' }, card.itemId), ` ${card.title}`)),
    h('p', { class: 'pill-row', 'data-report-card-pills': '' },
      card.reportItemRef ? pill('ref', `Item ${card.reportItemRef} do relatório`, { 'data-report-item-ref': card.reportItemRef }) : null,
      resultPill(card.result), impactBadge(card.impact),
      pill('item', card.itemId === NO_ITEM ? 'Sem item ABNT associado' : `ABNT ${card.itemId}`),
      card.wcag.length ? pill('wcag', `WCAG ${card.wcag.join(', ')}`) : null,
      pill('count', plural(card.elementCount, 'elemento', 'elementos'))),
    h('dl', { class: 'finding-card__facts' }, rows.map(([label, value]) => h('div', { class: 'finding-fact' }, h('dt', {}, label), h('dd', {}, value)))),
    card.comparisons.map(row => h('p', { class: 'muted', 'data-report-label-comparison': row.evidenceId }, row.text)),
    examplesTree(card, view, options, tone),
    card.citation ? h('div', { class: 'citation', 'data-findings-citation-block': 'item' },
      h('p', { class: 'citation__title' }, 'Texto para citação'),
      h('p', { class: 'citation__text findings-citation', 'data-findings-citation': '', 'data-findings-citation-scope': 'item' }, card.citation),
      options.mode !== 'print' ? h('button', { type: 'button', class: 'button button--secondary', 'data-findings-copy': '', 'data-copy-text': card.citation }, 'Copiar texto para citação') : null) : null);
}

function suspectCardTree(card, view, options) {
  return h('article', { class: 'suspect-card', id: itemAnchor(card.itemId), 'data-report-item-card': card.itemId, 'data-result': 'humanReview', 'data-page-occurrences': card.pageOccurrences, tabindex: '-1' },
    h('h4', { class: 'suspect-card__title' }, card.itemId === NO_ITEM ? card.title : `${card.itemId} ${card.title}`),
    h('p', { class: 'pill-row' }, resultPill('humanReview'), impactBadge(card.impact, true), pill('count', plural(card.elementCount, 'elemento', 'elementos'))),
    h('p', { class: 'suspect-card__question' }, h('strong', {}, 'Pergunta a responder: '), card.question),
    card.genericSignal && card.check
      ? h('p', { class: 'suspect-card__signal' }, h('strong', {}, 'O que conferir: '), card.check)
      : h('p', { class: 'suspect-card__signal' }, h('strong', {}, 'Sinal observado: '), card.found),
    card.comparisons.map(row => h('p', { class: 'muted', 'data-report-label-comparison': row.evidenceId }, row.text)),
    options.mode === 'print' ? null : examplesTree(card, view, options, 'review'));
}

function findingsTree(data, view, options) {
  return section(2,
    h('p', { class: 'section-lead' }, 'Um cartão por item da norma com falha ou alerta, com até três elementos de exemplo. A lista completa de elementos está no CSV.'),
    options.evidenceOnlyMessage ? h('p', { class: 'notice', 'data-report-live-action': 'evidence-only' }, options.evidenceOnlyMessage) : null,
    h('h3', {}, `Não conformidades e alertas (${data.findings.length})`),
    data.findings.length ? h('div', { class: 'card-stack', 'data-report-findings': '' }, data.findings.map(card => findingCardTree(card, view, options)))
      : h('p', {}, 'Nenhum item com falha ou alerta no que foi observado. Isso não significa conformidade: veja as suspeitas a confirmar.'),
    h('h3', {}, `Suspeitas a confirmar (${data.suspects.length})`),
    data.suspects.length ? h('div', { class: 'card-stack card-stack--compact', 'data-report-suspects': '' }, data.suspects.map(card => suspectCardTree(card, view, options)))
      : h('p', {}, 'Nenhuma suspeita pendente de confirmação.'),
    h('h3', {}, `Resultados positivos (${data.positives.length})`),
    data.positives.length ? h('ul', { class: 'positive-list', 'data-report-positives': '' }, data.positives.map(card => h('li', { 'data-report-item-card': card.itemId, 'data-result': 'passed', 'data-page-occurrences': card.pageOccurrences, ...(card.alsoIn ? { 'data-report-also': card.alsoIn } : {}) },
      h('span', { class: 'positive-list__icon', 'aria-hidden': 'true', 'data-symbol': '✓' }, glyph('✓')), ` ${card.itemId === NO_ITEM ? '' : `${card.itemId} `}${card.title}`,
      card.alsoIn ? h('span', { class: 'positive-list__also' }, ' — ', h('a', { href: `#${itemAnchor(card.itemId)}` }, ALSO_IN_TEXT[card.alsoIn])) : null)))
      : h('p', {}, 'Nenhum resultado positivo registrado.'));
}

function reviewTree(data, view, options) {
  const review = data.review;
  const pending = [
    review.pendingChecklist ? plural(review.pendingChecklist, 'pergunta geral do checklist', 'perguntas gerais do checklist') : null,
    review.pendingSuspects ? plural(review.pendingSuspects, 'suspeita a confirmar', 'suspeitas a confirmar') : null,
    review.pendingTab ? plural(review.pendingTab, 'ponto da leitura por Tab', 'pontos da leitura por Tab') : null,
  ].filter(Boolean);
  const where = options.mode === 'app' ? 'Responda na verificação guiada, logo abaixo.'
    : 'Responda na verificação guiada do relatório dentro da extensão (no painel, “Abrir relatório completo”).';
  const decisionRows = review.decisions.map(entry => ({
    key: entry.occurrenceId,
    item: entry.itemTitle ? `${entry.itemId} ${entry.itemTitle}` : `Item ${entry.itemId}`,
    element: entry.element ?? '—', answer: ANSWER_LABELS[entry.answer] ?? entry.answer, answerKey: entry.answer,
    who: `${entry.evaluator}, ${formatLocalInstant(entry.decidedAt, entry.timezone ?? view.timezone ?? 'UTC')}`,
    note: [entry.note, entry.marksRecord?.text ? `Apontamento no mapa do teclado: ${entry.marksRecord.text}` : null].filter(Boolean).join(' '),
    marks: entry.marksRecord?.crops ?? [],
  }));
  const tabThumb = row => {
    if (!options.images) return null;
    const source = elementCropSource({ evidence: view.technicalEvidence, pageId: row.pageId, nodeId: row.nodeId });
    if (!source) return null;
    const parts = evidenceMediaParts(source.artifact, GUIDED_REVIEW_TREATMENT_V1, source.view);
    if (!parts) return null;
    const id = options.images.reference(source.artifact.dataUrl, parts.image);
    return h('svg', { class: 'evidence-media evidence-media--marked review-thumb', 'data-evidence-treatment': GUIDED_REVIEW_TREATMENT_V1.tone, role: 'img',
      'aria-label': `${EVIDENCE_CROP_PAGE_ORIGIN_ARIA} ${parts.legend}`,
      viewBox: `${parts.view.x} ${parts.view.y} ${parts.view.width} ${parts.view.height}`, width: parts.display.width, height: parts.display.height,
      preserveAspectRatio: 'xMidYMid meet', focusable: 'false' },
    h('use', { href: `#${id}`, width: parts.image.width, height: parts.image.height }),
    parts.shapes.map(shape => h(shape.kind, Object.fromEntries(Object.entries(shape.attributes).map(([name, value]) => [name, String(value)])))));
  };
  const answerCell = row => h('td', {}, h('span', { class: `answer answer--${String(row.answerKey).replace(/\s+/gu, '-')}` }, row.answer),
    row.note ? h('span', { class: 'answer__note' }, row.note) : null);
  const decisionsTable = decisionRows.length ? h('div', { class: 'table-scroll', role: 'region', 'aria-label': 'Respostas registradas na revisão humana', tabindex: '0' },
    h('table', { class: 'review-table', 'data-review-history': '' },
      h('caption', {}, 'Respostas registradas'),
      h('thead', {}, h('tr', {}, ['Item', 'Elemento', 'Resposta', 'Quem e quando'].map(title => h('th', { scope: 'col' }, title)))),
      h('tbody', {}, decisionRows.map(row => h('tr', { 'data-review-record': row.key, 'data-review-answer': row.answerKey },
        h('td', {}, row.item),
        h('td', {}, row.element,
          row.marks.length ? h('div', { class: 'marks-crops', 'data-review-marks': '' }, row.marks.map(crop => {
            const parts = marksCropParts(crop);
            return h('figure', { class: 'review-thumb-figure' }, h('svg', parts.svg, h('image', parts.image), h('rect', parts.rect)), h('figcaption', {}, crop.caption));
          })) : null),
        answerCell(row),
        h('td', {}, row.who)))))) : null;
  const tabTotal = view.tabReading?.progress?.total ?? review.tabRows.length;
  const tabAnswered = view.tabReading?.progress?.answered ?? review.tabRows.length;
  const tabBlock = review.tabRows.length ? h('div', { class: 'tab-reading', 'data-report-tab-reading': '' },
    h('h3', {}, TAB_READING_SECTION_TITLE),
    h('p', { class: 'muted' }, `${tabAnswered} de ${tabTotal} conferidos. Pergunta: ${TAB_READING_QUESTION}`),
    h('div', { class: 'table-scroll', role: 'region', 'aria-label': 'Respostas registradas na leitura por Tab', tabindex: '0' },
      h('table', { class: 'review-table' },
        h('thead', {}, h('tr', {}, ['Parada', 'Elemento', 'Resposta', 'Quem e quando'].map(title => h('th', { scope: 'col' }, title)))),
        h('tbody', {}, review.tabRows.map(row => h('tr', { 'data-report-tab-row': row.occurrenceId, 'data-report-tab-answer': row.answer },
          h('td', {}, `Tab ${row.number}`),
          h('td', {}, h('figure', { class: 'review-thumb-figure' }, tabThumb(row),
            h('figcaption', {}, row.name ? `${row.kind ?? 'elemento'} “${row.name}”` : `${row.kind ?? 'elemento'} sem nome`))),
          answerCell({ answer: row.answerLabel ?? row.answer, answerKey: row.answer, note: tabReadingShouldSayText(row.note) }),
          h('td', {}, [row.evaluator, row.decidedAtLabel].filter(Boolean).join(', '))))))),
    review.tabFinding && review.tabRows.some(row => row.answer === 'não conforme')
      ? h('p', { class: 'tab-finding', 'data-report-tab-reading-finding': '' }, h('strong', {}, 'Constatação da leitura por Tab: '), review.tabFinding) : null) : null;
  return section(3,
    h('p', { class: 'review-status', 'data-review-counts': '', 'data-checklist-occurrences': review.checklistOccurrences },
      h('strong', {}, `Respondido: ${groupedInteger(review.answered)}.`), ' ',
      pending.length ? `Falta responder: ${pending.join(', ')}. ${where}` : 'Nenhuma pergunta pendente.'),
    decisionsTable,
    review.decisionsOmitted ? h('p', { class: 'muted' }, `Mais ${plural(review.decisionsOmitted, 'resposta', 'respostas')} no CSV e no JSON.`) : null,
    tabBlock,
    !decisionsTable && !tabBlock ? h('p', { 'data-review-history-empty': '' }, HUMAN_REVIEW_EMPTY) : null);
}

const ROUTINE_KEYBOARD_LIMITATIONS = /^A ordem da lista é estimada|^A lista cobre o documento principal/u;
function keyboardLimitations(map) {
  return (map.limitations ?? []).filter(line => typeof line === 'string' && !ROUTINE_KEYBOARD_LIMITATIONS.test(line));
}

function mapsTree(data, view, options) {
  const readerMaps = readerMapPresentation(view.executive.pages, view.readerMaps ?? []);
  const keyboardMaps = keyboardMapPresentation(view.executive.pages, view.keyboardMaps ?? []);
  const rawReader = new Map((view.readerMaps ?? []).map(map => [map.pageId, map]));
  const screenOnly = (summary, ...children) => options.mode === 'print' ? null
    : h('details', { class: 'more screen-only', 'data-screen-only': '' }, h('summary', {}, summary), ...children);
  const figures = (map, kind) => map.segments.length ? h('div', { class: `map-grid map-grid--${kind}` }, map.segments.map(segment =>
    h('figure', { class: 'map-figure', 'data-map-segment': segment.id },
      segment.dataUrl ? h('img', { class: 'evidence-media map-figure__image', 'data-map-segment-image': '', src: segment.dataUrl, alt: segment.caption, width: segment.width, height: segment.height })
        : h('p', {}, 'Imagem deste trecho indisponível.'),
      h('figcaption', {}, segment.caption)))) : null;
  const reader = readerMaps.map(map => {
    const raw = rawReader.get(map.pageId);
    const unnamedNumbers = new Set((raw?.legend ?? []).filter(entry => entry.nameSource === 'none').map(entry => entry.number));
    const problems = map.legend.filter(entry => unnamedNumbers.has(entry.number));
    const rawLegend = new Map((raw?.legend ?? []).map(entry => [entry.number, entry]));
    const line = entry => `${entry.code} — ${entry.preview}${rawLegend.get(entry.number)?.selectorSummary ? ` · ${shortSelector(rawLegend.get(entry.number).selectorSummary)}` : ''}`;
    return h('article', { class: 'map-card', 'data-announcement-map-page': map.pageId, 'data-map-status': map.status, 'data-map-format': map.format },
      h('h3', {}, `Mapa de leitura — ${map.title.split(' — ')[0]}`),
      h('p', { class: 'map-card__counts' }, map.status === 'absent' ? map.summary
        : `${plural(map.legend.length, 'elemento marcado', 'elementos marcados')}; ${plural(problems.length, 'sem nome que o leitor de tela possa anunciar', 'sem nome que o leitor de tela possa anunciar')}.`),
      ['empty', 'partial'].includes(map.status) ? h('p', { class: 'muted' }, map.summary) : null,
      map.status === 'absent' || !map.legend.length ? null : h('p', { class: 'muted' }, options.mode === 'print'
        ? 'Cada caixa tem um código (L1, L2…). O texto que um leitor de tela falaria, código por código, está no HTML.'
        : 'Cada caixa tem um código (L1, L2…). O texto que um leitor de tela falaria está na lista completa, abaixo.'),
      figures(map, 'reader'),
      problems.length ? h('div', { class: 'map-problems', 'data-map-problems': 'reader' },
        h('h4', {}, `Elementos sem nome (${problems.length})`),
        h('ul', { class: 'compact-list' }, problems.slice(0, LEAN_MAP_PROBLEM_LIMIT).map(entry => h('li', { 'data-map-problem': entry.number }, line(entry)))),
        problems.length > LEAN_MAP_PROBLEM_LIMIT ? h('p', { class: 'muted' }, `+ ${problems.length - LEAN_MAP_PROBLEM_LIMIT} na lista completa.`) : null) : null,
      map.legend.length ? screenOnly(`Lista completa do mapa de leitura (${map.legend.length})`,
        h('ol', { class: 'compact-list compact-list--numbered reader-map-legend' }, map.legend.map(entry => h('li', { 'data-map-marker': entry.number },
          h('span', { class: 'reader-map-code' }, `${entry.code} `), h('bdi', {}, entry.preview))))) : null);
  });
  const keyboard = keyboardMaps.map(map => h('article', { class: 'map-card keyboard-map-card', 'data-keyboard-map-page': map.pageId, 'data-map-status': map.status },
    h('h3', {}, `Mapa do teclado — ${map.title}`),
    h('p', { class: 'map-card__counts keyboard-map-counts' }, map.counts ? keyboardMapCountsText(map.counts) : map.summary),
    // Quando a limitação abaixo já explica a imagem sem marcações, o resumo diria o mesmo duas vezes.
    map.counts && map.status !== 'complete' && !(map.limitations ?? []).some(line => /mudou de tamanho/u.test(line)) ? h('p', { class: 'muted' }, map.summary) : null,
    // A legenda das cores da imagem e o modo de conferir na página: sem ela, as caixas azuis e laranja
    // da imagem ficam sem explicação no relatório.
    map.segments.length ? h('p', { class: 'muted', 'data-keyboard-map-legend': '' }, `${KEYBOARD_MAP_INTRO} ${KEYBOARD_MAP_TAB_HELP}`) : null,
    // Limites de rotina (ordem estimada, já dita na legenda; documento principal) ficam de fora: só o que
    // muda a leitura desta página entra.
    keyboardLimitations(map).length ? h('ul', { class: 'muted keyboard-map-limitations' }, keyboardLimitations(map).map(line => h('li', {}, line))) : null,
    figures(map, 'keyboard'),
    h('div', { class: 'map-problems', 'data-map-problems': 'keyboard' },
      h('h4', {}, `Itens que parecem clicáveis e o Tab não alcança (${map.suspects.length})`),
      map.suspects.length ? h('ol', { class: 'compact-list keyboard-map-suspects' }, map.suspects.slice(0, LEAN_MAP_PROBLEM_LIMIT).map(entry => h('li', { value: entry.number, 'data-keyboard-map-suspect': entry.number }, `${entry.name} — ${entry.reason}`)))
        : h('p', {}, 'Nenhum encontrado.')),
    map.stops.length ? screenOnly(`Onde o Tab para, na ordem (${map.stops.length})`,
      h('ol', { class: 'compact-list keyboard-map-stops' }, map.stops.map(entry => h('li', { value: entry.number, 'data-keyboard-map-stop': entry.number }, h('bdi', {}, `${entry.name} — ${entry.kind}`))))) : null));
  return section(4, reader, keyboard);
}

function matrixTree(data, options) {
  const matrix = data.matrix;
  const chapterTable = h('div', { class: 'table-scroll', role: 'region', 'aria-label': 'Resumo da matriz por seção da norma', tabindex: '0' },
    h('table', { class: 'matrix-summary', 'data-report-matrix-summary': '' },
      h('caption', {}, 'Resultado dos 146 itens por seção da norma'),
      h('thead', {}, h('tr', {}, ['Seção', 'Assunto', 'Não atendidos', 'Atendidos', 'Não aplicáveis', 'Sem conclusão'].map(title => h('th', { scope: 'col' }, title)))),
      h('tbody', {}, matrix.chapters.map(row => h('tr', {},
        h('th', { scope: 'row' }, row.chapter), h('td', {}, row.subject),
        h('td', { class: row.failed ? 'num num--failed' : 'num num--zero' }, row.failed), h('td', { class: row.passed ? 'num' : 'num num--zero' }, row.passed),
        h('td', { class: row.inapplicable ? 'num' : 'num num--zero' }, row.inapplicable), h('td', { class: row.pending ? 'num' : 'num num--zero' }, row.pending)))),
      h('tbody', {}, h('tr', { class: 'total-row' }, h('th', { scope: 'row', colspan: 2 }, 'Total'),
        ['failed', 'passed', 'inapplicable', 'pending'].map(key => h('td', { class: 'num' }, matrix.chapters.reduce((sum, row) => sum + row[key], 0)))))));
  const failedTable = matrix.failed.length ? h('table', { class: 'matrix-failed', 'data-report-matrix-failed': '' },
    h('caption', {}, `Itens não atendidos (${matrix.failed.length})`),
    h('thead', {}, h('tr', {}, ['Item', 'Título', 'Tipo', 'WCAG'].map(title => h('th', { scope: 'col' }, title)))),
    h('tbody', {}, matrix.failed.map(row => h('tr', {}, h('th', { scope: 'row' }, row.id), h('td', {}, row.title),
      h('td', {}, CLASSIFICATION_LABELS[row.classification] ?? row.classification), h('td', {}, row.wcag.map(ref => ref.id).join(', ')))))) : h('p', {}, 'Nenhum item não atendido.');
  const pendingList = matrix.pending.length ? h('div', { class: 'matrix-pending', 'data-report-matrix-pending': '' },
    h('h3', {}, `Itens sem conclusão (${matrix.pending.length})`),
    h('p', { class: 'muted' }, 'Dependem de revisão humana ou de condições que a verificação automática não observou.'),
    h('ul', { class: 'columns-list' }, matrix.pending.map(row => h('li', {}, h('span', { class: 'columns-list__id' }, row.id), ` ${row.title}`)))) : null;
  const full = options.mode === 'print' ? null : h('details', { class: 'more screen-only', 'data-report-matrix': '', 'data-screen-only': '' },
    h('summary', {}, 'Matriz completa dos 146 itens'),
    h('div', { class: 'table-scroll', role: 'region', 'aria-label': 'Matriz completa dos 146 itens ABNT', tabindex: '0' },
      h('table', {}, h('caption', {}, 'Matriz completa da ABNT NBR 17225'),
        h('thead', {}, h('tr', {}, ['Item', 'Título', 'Tipo', 'Resultado', 'WCAG'].map(title => h('th', { scope: 'col' }, title)))),
        h('tbody', {}, matrix.all.map(row => h('tr', {}, h('th', { scope: 'row' }, row.id), h('td', {}, row.title),
          h('td', {}, CLASSIFICATION_LABELS[row.classification] ?? row.classification), h('td', {}, OUTCOME_LABELS[row.outcome] ?? row.outcome),
          h('td', {}, row.wcag.map(ref => `${ref.id} ${ref.level}`).join(', '))))))));
  return section(5, chapterTable, failedTable, pendingList, full);
}

function methodTree(data) {
  const method = data.method;
  const facts = [
    `Verificação automática da página no estado observado (${groupedInteger(method.coreRuleCount)} regras próprias e ${groupedInteger(method.supplementalRuleCount)} suplementares), relacionada aos ${method.itemCount} itens da ABNT NBR 17225:2025 e à WCAG 2.2, mais as respostas registradas na revisão humana.`,
    method.viewport ? `Área de visualização observada: ${method.viewport}.` : null,
  ].filter(Boolean).join(' ');
  return section(6,
    h('p', {}, facts),
    h('ul', { class: 'method-caveats' },
      h('li', {}, 'A cobertura mede a execução automática; não é nota nem declaração de conformidade.'),
      h('li', {}, 'Anúncios de leitor de tela são estimativas, não transcrições.'),
      h('li', {}, 'A análise automática não dispensa revisão humana, técnica ou jurídica.'),
      h('li', {}, 'O CSV traz todas as ocorrências; o JSON é o registro técnico completo da auditoria.')),
    h('h3', {}, 'Fontes oficiais'),
    h('ul', { class: 'sources' },
      method.sources.map(source => h('li', { 'data-official-source': '' }, `${source.title}${source.title.includes(source.version) || source.version === 'current' ? '' : ` (versão ${source.version})`}${source.url ? ` — ${source.url}` : ''}`)),
      CONSUMER_ACCESSIBILITY_FIXED_BASIS.sources.map(source => h('li', { 'data-official-source': '' }, `${source.publisher} — ${source.title} — ${source.url}`))));
}

/**
 * Monta o relatório inteiro. `mode`: `app` (tela da extensão), `html` (arquivo entregue) ou `print` (o
 * mesmo arquivo para o PDF: o que é secundário não entra; o que é essencial não fica em `<details>`).
 */
export function buildLeanReportTree(view, { mode = 'html', images = null, highlight = false, evidenceOnlyMessage = null, afterSections = null } = {}) {
  const data = projectLeanReport(view);
  const options = { mode, images, highlight, evidenceOnlyMessage };
  return {
    data,
    header: headerTree(data, mode),
    navigation: mode === 'print' ? null : navigation(),
    sections: [
      summaryTree(data),
      prioritiesTree(data),
      findingsTree(data, view, options),
      reviewTree(data, view, options),
      mapsTree(data, view, options),
      matrixTree(data, options),
      methodTree(data),
    ],
    afterSections,
  };
}

/** Rótulo da evidência na galeria da tela: o que é o elemento, sem ID interno. */
export function evidenceGalleryEntry(evidence) {
  const described = evidence.kind === 'element' ? describeEvidenceElement(evidence) : null;
  const label = evidence.kind === 'full-page' ? 'Captura da página inteira' : described?.label ?? 'Elemento';
  return { label, selector: shortSelector(evidence.selector?.css), treatment: EVIDENCE_FICHE_TREATMENT_V1 };
}

export { mediaFor as leanEvidenceMedia, itemAnchor as leanItemAnchor, NO_ITEM as LEAN_NO_ITEM };
