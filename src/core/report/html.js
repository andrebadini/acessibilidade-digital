import { recordedLabelComparisons } from './plain-language-guidance.js';
import { consumerBasisForOccurrence, CONSUMER_ACCESSIBILITY_FIXED_BASIS } from '../legal/consumer-basis.js';
import { SECTION508_REVISED_CROSSWALK } from '../normative/section508.js';
import { createAuditModel } from './audit-model.js';
import { REPORT_CSS, REPORT_CSS_CSP_HASH } from './report.css.js';
import { LEGACY_REPORT_CSS, LEGACY_REPORT_CSS_CSP_HASH } from './legacy-report.css.js';
import { REPORT_SCRIPT, REPORT_SCRIPT_CSP_HASH } from './report.js.js';
import { REPORT_VIEW_SCRIPT, REPORT_VIEW_SCRIPT_CSP_HASH } from './report-view-script.js';
import { EVIDENCE_FICHE_TREATMENT_V1, EVIDENCE_TREATMENTS_V1 } from './evidence-treatment.js';
import { IMPACT_LABELS, impactText } from './impact-labels.js';
import {
  EVIDENCE_HIGHLIGHT_CLIPPED_LEGEND, EVIDENCE_HIGHLIGHT_UNMARKED_LEGEND, evidenceCaptureSize, evidenceHighlight,
  evidenceHighlightLegend, evidenceHighlightShapes, evidenceRasterMatchesCapture,
} from './evidence-highlight.js';
import { decodePngDataUrl } from '../evidence/png.js';
import { ANNOTATION_MAP_PRINTABLE_ASPECT_RATIO, annotationCode, annotationMapReadRules } from '../evidence/annotation-map-artifact.js';
import { createExportDeliveryIdentityV1 } from '../../export/export-formats.js';
import { READER_MAP_TITLE } from './reader-map-presentation.js';
import { keyboardMapCountsText, keyboardMapPresentation, KEYBOARD_MAP_INTRO, KEYBOARD_MAP_TAB_HELP } from './keyboard-map-presentation.js';
import { projectEvidenceProvenance, evidenceProvenanceRows } from './evidence-provenance.js';
import {
  EVIDENCE_CROP_PAGE_ORIGIN_ARIA, EVIDENCE_CROP_REGION_LEGEND, elementCropSource, evidenceMediaParts, integralCropSource,
} from './evidence-crop.js';
import { marksCropSvg, reviewMarksRecords } from './review-marks-presentation.js';
import { GUIDED_REVIEW_TREATMENT_V1 } from './evidence-treatment.js';
import {
  TAB_READING_INTRO, TAB_READING_QUESTION, TAB_READING_SECTION_TITLE, TAB_READING_SHOULD_SAY_LABEL, tabReadingShouldSayQuote,
} from './tab-reading-text.js';
import { projectTabReading } from './tab-reading-plan.js';
import { buildLeanReportTree, createLeanImageRegistry, leanTreeToHtml, LEAN_REPORT_TITLE } from './lean-report.js';

const OUTCOME = Object.freeze({
  passed: { label: 'Atendido no escopo observado', icon: '✓' },
  failed: { label: 'Não atendido neste teste', icon: '✕' },
  cantTell: { label: 'Requer revisão humana', icon: '?' },
  untested: { label: 'Não testado', icon: '!' },
  inapplicable: { label: 'Não aplicável', icon: '—' },
});

const CLASSIFICATION = Object.freeze({
  requirement: 'Requisito ABNT',
  recommendation: 'Recomendação ABNT',
  'best-practice': 'Boa prática suplementar',
  editorial: 'Alerta editorial',
});

const IMPACT = IMPACT_LABELS;

const PAGE_STATUS = Object.freeze({
  complete: 'Completa', partial: 'Parcial', failed: 'Falhou', cancelled: 'Cancelada',
});

const ANNOTATION_MAP_LIMITATION_LABELS = Object.freeze({
  'observed-dom-ax-order-not-literal-assistive-technology': 'ordem DOM/AX observada; não representa fala literal nem ordem de foco',
  'non-atomic-source-geometry': 'captura e geometria são lidas em passos separados; a diferença é medida e o mapa não marca quando passa da tolerância',
  'top-document-open-shadow-only': 'somente o documento superior e Shadow DOM aberto foram compostos',
  'rasterization-browser-dependent': 'a rasterização pode variar conforme navegador e sistema operacional',
  'source-capture-may-contain-personal-data': 'a captura original pode conter dados pessoais visíveis',
  'frame-content-omitted': 'conteúdo de frames foi omitido',
  'closed-shadow-root-omitted': 'conteúdo de Shadow DOM fechado foi omitido',
  'container-replaced-by-annotated-descendant': 'contêineres com elementos internos anotados foram substituídos por esses elementos',
  'node-limit-reached': 'o limite de elementos anotados foi atingido',
  'legend-limit-reached': 'o limite de legenda ou segmentos foi atingido',
  'unresolved-marker-overlap': 'uma ou mais sobreposições de marcadores permaneceram',
  'non-uniform-pixel-scale': 'as escalas horizontal e vertical da captura não são uniformes',
  'ancestor-clipped-elements-omitted': 'elementos escondidos por uma área com rolagem própria foram omitidos',
  'source-layout-changed': 'a página mudou de tamanho enquanto era verificada; para não marcar o lugar errado, o mapa não foi desenhado',
});

const REPORT_NO_ABNT_ITEM_LABEL = 'Sem item ABNT associado';
const OUTCOME_PRIORITY = Object.freeze({ failed: 0, cantTell: 1, passed: 2, untested: 3, inapplicable: 4 });
const IMPACT_PRIORITY = Object.freeze({ critical: 0, serious: 1, moderate: 2, minor: 3 });





export function renderHtmlReport(input, options = {}) {
  const model = createAuditModel(input);
  if (options?.reportView !== undefined) return renderReportViewDocument(model, options.reportView, options);
  const itemById = new Map(model.itemResults.map(item => [item.id, item]));
  const pageById = new Map(model.pages.map(page => [page.pageId, page]));
  const ruleById = new Map(model.ruleResults.map(rule => [rule.ruleId, rule]));
  const artifactById = new Map(model.evidence.map(artifact => [artifact.evidenceId, artifact]));
  const reviewByOccurrence = new Map(model.manualReview.map(entry => [entry.occurrenceId, entry]));
  const decisionByOccurrence = new Map(model.reviewDecisions.map(decision => [decision.occurrenceId, decision]));
  const imageRegistry = createImageRegistry(model.evidence);
  // O recorte do elemento sem miniatura própria reaproveita a captura integral que já está no documento
  // (mesma `<image>` do registro, janela no `viewBox`): nenhum byte duplicado por elemento.
  const imageCrops = buildIntegralCrops(model.evidence, imageRegistry.byEvidenceId);
  const orderedOccurrences = prioritizeOccurrences(model.occurrences, model.pages, decisionByOccurrence);
  const shownOccurrences = orderedOccurrences.slice(0, REPORT_OCCURRENCE_DETAIL_LIMIT);
  const csp = [
    "default-src 'none'", "img-src data:", `style-src '${LEGACY_REPORT_CSS_CSP_HASH}'`, `script-src '${REPORT_SCRIPT_CSP_HASH}'`,
    "connect-src 'none'", "object-src 'none'", "frame-src 'none'", "font-src 'none'", "media-src 'none'",
    "worker-src 'none'", "base-uri 'none'", "form-action 'none'",
  ].join('; ');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>Relatório de auditoria — Audita Acessibilidade</title>
<style>${LEGACY_REPORT_CSS}</style>
</head>
<body>
${imageDefinitions(imageRegistry.definitions)}
<a class="skip-link" href="#conteudo">Ir para o conteúdo principal</a>
${header()}
<main id="conteudo">
<h1>Relatório de auditoria de acessibilidade</h1>
<p class="lead">Resultados técnicos, evidências e pendências de revisão do escopo observado. Este relatório não declara conformidade integral, não gera indicador numérico e não substitui avaliação humana.</p>
${sectionNavigation()}
${scopeSection(model)}
${executiveSummary(model, decisionByOccurrence)}
${filterSection(model, shownOccurrences)}
${occurrenceSection(shownOccurrences, { itemById, pageById, ruleById, artifactById, reviewByOccurrence, decisionByOccurrence, imageByEvidenceId: imageRegistry.byEvidenceId, crops: imageCrops }, orderedOccurrences.length)}
${announcementMaps(model, imageRegistry.byEvidenceId)}
${keyboardMaps(model, imageRegistry.byEvidenceId)}
${humanReviewSection(model, itemById, decisionByOccurrence, shownOccurrences)}
${widgetInventory(model)}
${itemMatrix(model)}
${evidenceAnnex(model, imageRegistry.byEvidenceId, imageCrops)}
${methodologySection(model)}
</main>
<footer class="report-footer"><p>Audita Acessibilidade — relatório local da auditoria ${escapeHtml(model.auditId)}.</p><p>Gerado em ${escapeHtml(model.timestamps.generatedAt)} (${escapeHtml(model.timezone)}).</p></footer>
<script>${REPORT_SCRIPT}</script>
</body>
</html>`;
}

function renderReportViewDocument(model, view, options = {}) {
  if (!view || view.version !== 1 || view.auditId !== model.auditId ||
    view.modelHash !== model.integrity.canonicalModelHash || !Object.isFrozen(view) ||
    !Array.isArray(view.matrix) || view.matrix.length !== 146) {
    throw new TypeError('ReportViewV1 inválida para exportação.');
  }
  // A identidade da entrega continua validada (um valor malformado ainda recusa a exportação), mas não é
  // impressa: ela é registro técnico, e o registro técnico completo é o JSON.
  if (options.deliveryIdentity !== undefined) createExportDeliveryIdentityV1(options.deliveryIdentity);
  const forPrint = options.forPrint === true;
  const csp = [
    "default-src 'none'", "img-src data:", `style-src '${REPORT_CSS_CSP_HASH}'`,
    ...(forPrint ? [] : [`script-src '${REPORT_VIEW_SCRIPT_CSP_HASH}'`]),
    "connect-src 'none'", "object-src 'none'", "frame-src 'none'", "font-src 'none'", "media-src 'none'",
    "worker-src 'none'", "base-uri 'none'", "form-action 'none'",
  ].join('; ');
  // Cada PNG entra UMA vez num `<defs>`; recortes e miniaturas o usam por `<use>`.
  const images = createLeanImageRegistry();
  const tree = buildLeanReportTree(view, { mode: forPrint ? 'print' : 'html', images });
  const body = leanTreeToHtml([tree.header, tree.navigation, ...tree.sections].filter(Boolean));
  const definitions = images.tree();
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>${escapeHtml(LEAN_REPORT_TITLE)} — Audita Acessibilidade</title><style>${REPORT_CSS}</style></head>`
    + `<body class="report-view-document${forPrint ? ' report-print' : ''}">${definitions ? leanTreeToHtml(definitions) : ''}`
    + `${forPrint ? '' : '<a class="skip-link" href="#conteudo">Ir para o conteúdo</a>'}<main id="conteudo" class="report">${body}</main>`
    + `<footer class="report-footer"><p>Audita Acessibilidade — relatório gerado localmente, sem envio de dados.</p></footer>`
    + `${forPrint ? '' : `<script>${REPORT_VIEW_SCRIPT}</script>`}</body></html>`;
}

/**
 * Tabela de respostas da leitura por Tab na seção de revisão humana do relatório entregue, e o texto
 * único da constatação deste tema.
 *
 * O recorte usa a mesma imagem guardada dos mapas, recortada por `viewBox` — nunca um pixel novo — e cada
 * PNG entra no documento uma vez (`<defs>` + `<use>`), como na tela da revisão: uma sequência de Tab de
 * uma página grande repete os mesmos trechos de captura em dezenas de linhas.
 *
 * A constatação é UM texto só, com todos os pontos nomeados. É a exceção deliberada à regra de uma
 * citação por elemento, válida apenas para este tema: a pergunta é a mesma em todas as paradas de Tab e
 * repetir o item normativo a cada parada inflaria a citação sem acrescentar informação. Quem lê a
 * citação continua vendo a fundamentação uma vez, no quadro de constatações.
 */
function reportTabReadingHtml(tab, model) {
  const rows = (tab?.rows ?? []).filter(row => row.answer);
  const finding = typeof tab?.findingText === 'string' ? tab.findingText : '';
  if (rows.length === 0 && !finding) return '';
  const artifacts = [];
  const crops = new Map();
  for (const row of rows) {
    const source = elementCropSource({ evidence: model.evidence, pageId: row.pageId, nodeId: row.nodeId });
    if (!source) continue;
    crops.set(row.occurrenceId, source);
    artifacts.push({ ...source.artifact, evidenceId: source.sourceEvidenceId });
  }
  const registry = createImageRegistry(artifacts);
  const progress = tab?.progress ?? { total: rows.length, answered: rows.length };
  const answers = rows.map(row => {
    const source = crops.get(row.occurrenceId);
    const image = source ? registry.byEvidenceId.get(source.sourceEvidenceId) : null;
    // Mesmas peças da tela da revisão: legenda e contorno saem de `evidenceMediaParts`, para o texto
    // alternativo e a legenda desta tabela não divergirem do cartão que a pessoa viu ao responder.
    const parts = source ? evidenceMediaParts(source.artifact, GUIDED_REVIEW_TREATMENT_V1, source.view) : null;
    const partsWithImage = parts && image ? { ...parts, image: { width: image.width, height: image.height } } : null;
    const media = partsWithImage
      ? `<svg class="evidence-media evidence-media--marked" data-evidence-treatment="${escapeHtml(GUIDED_REVIEW_TREATMENT_V1.tone)}" role="img" aria-label="${escapeHtml(`${EVIDENCE_CROP_PAGE_ORIGIN_ARIA} ${partsWithImage.legend}`)}" viewBox="${escapeHtml(`${partsWithImage.view.x} ${partsWithImage.view.y} ${partsWithImage.view.width} ${partsWithImage.view.height}`)}" width="${partsWithImage.display.width}" height="${partsWithImage.display.height}" preserveAspectRatio="xMidYMid meet" focusable="false"><use href="#${image.id}" width="${partsWithImage.image.width}" height="${partsWithImage.image.height}"></use>${evidenceShapesMarkup(partsWithImage.shapes)}</svg><figcaption>${escapeHtml(`${partsWithImage.legend} ${EVIDENCE_CROP_REGION_LEGEND}`)}</figcaption>`
      : '<p>A auditoria não guardou imagem deste elemento.</p>';
    // A frase inteira da resposta vem do plano (`Sua resposta: Não — o que o leitor de tela fala não
    // corresponde a este elemento.`), com quem respondeu e quando em tipo menor ao lado: é a mesma frase
    // que a caixa colorida da verificação guiada mostra, e o arquivo entregue não repete o rótulo
    // técnico que ela veio substituir.
    const decision = [escapeHtml(row.answerLabel ?? row.answer), row.evaluator ? escapeHtml(row.evaluator) : '', row.decidedAtLabel ? escapeHtml(row.decidedAtLabel) : '']
      .filter(Boolean).join(' · ');
    return `<tr data-tab-reading-row="${escapeHtml(row.occurrenceId)}" data-tab-reading-answer="${escapeHtml(row.answer)}"><td><figure class="marks-crop">${media}</figure></td><td>${escapeHtml(`Tab ${row.number} · ${row.kind ?? 'elemento'}`)}</td><td>${escapeHtml(row.name ? `“${row.name}”` : 'Sem nome acessível')}<br>${escapeHtml(row.kind ?? 'elemento')}</td><td>${escapeHtml(row.announcement ?? 'Prévia não disponível')}</td><td><p>${escapeHtml(TAB_READING_QUESTION)}</p><p>${decision}</p>${tabReadingShouldSayQuote(row.note) ? `<p><strong>${escapeHtml(TAB_READING_SHOULD_SAY_LABEL)}:</strong> ${escapeHtml(tabReadingShouldSayQuote(row.note))}.</p>` : ''}</td></tr>`;
  }).join('');
  const table = rows.length === 0 ? '<p>Nenhuma resposta foi registrada na leitura por Tab desta auditoria.</p>'
    : `<div class="matrix-scroll" role="region" aria-label="Respostas registradas na leitura por Tab" tabindex="0"><table><caption>Leitura por Tab: ${escapeHtml(`${progress.answered} de ${progress.total} pontos conferidos`)}</caption><thead><tr><th scope="col">Imagem do elemento</th><th scope="col">Ordem / elemento</th><th scope="col">Nome e função</th><th scope="col">Anúncio estimado</th><th scope="col">Pergunta e resposta</th></tr></thead><tbody>${answers}</tbody></table></div>`;
  return `<section data-report-tab-reading><h3>${escapeHtml(TAB_READING_SECTION_TITLE)}</h3><p>${escapeHtml(TAB_READING_INTRO)}</p><p>${escapeHtml(`${progress.answered} de ${progress.total} conferidos`)}</p>${imageDefinitions(registry.definitions)}${table}`
    + (finding ? `<p data-report-tab-reading-finding><strong>Constatação deste tema (um único texto, com todos os pontos):</strong> ${escapeHtml(finding)}</p>` : '')
    + `</section>`;
}

/** Recortes das áreas marcadas na revisão: a imagem guardada recortada por `viewBox`, sem pixel novo. */
function marksCropsHtml(record) {
  if (!record?.crops?.length) return '';
  return `<div class="marks-crops" data-review-marks>${record.crops.map(crop =>
    `<figure>${marksCropSvg(crop, escapeHtml)}<figcaption>${escapeHtml(crop.caption)}</figcaption></figure>`).join('')}</div>`;
}

function header() {
  return '<header class="report-header"><div class="report-header__inner"><p class="product-name">Audita Acessibilidade</p><p class="product-description">Auditoria independente de acessibilidade</p></div></header>';
}

function sectionNavigation() {
  return `<nav class="section-nav" aria-label="Seções do relatório"><strong>Navegue pelo relatório</strong><ul>
<li><a href="#ocorrencias">Ocorrências</a></li><li><a href="#revisao">Revisão humana</a></li><li><a href="#mapas">Mapa de leitura da página</a></li><li><a href="#mapa-teclado">Mapa do teclado</a></li><li><a href="#matriz">Matriz ABNT</a></li><li><a href="#anexos">Evidências</a></li><li><a href="#metodologia">Metodologia</a></li>
</ul></nav>`;
}

function scopeSection(model) {
  return `<section id="escopo" aria-labelledby="escopo-titulo"><h2 id="escopo-titulo">Identidade, escopo e estado da auditoria</h2>
<p class="independence-notice"><strong>Independência:</strong> ferramenta independente, sem vínculo institucional; o resultado não equivale a certificação nem a laudo oficial.</p>
<p class="notice"><strong>Integridade temporal:</strong> os horários usam o relógio local do dispositivo e não constituem carimbo de tempo certificado.</p>
<div class="scope-grid">
<article class="scope-card"><h3>Registro</h3><dl class="meta"><dt>Auditoria</dt><dd><code>${escapeHtml(model.auditId)}</code></dd><dt>Status da sessão</dt><dd>${pageStatus(model.session.status)}</dd><dt>Modo solicitado</dt><dd>${model.requestedScope.mode === 'batch' ? 'Lista explícita de páginas' : 'Página única'}</dd></dl></article>
<article class="scope-card"><h3>Período observado</h3><dl class="meta"><dt>Início</dt><dd>${escapeHtml(model.timestamps.startedAt)}</dd><dt>Observada até</dt><dd>${escapeHtml(model.timestamps.endedAt)}</dd><dt>Fuso</dt><dd>${escapeHtml(model.timezone)}</dd></dl></article>
<article class="scope-card"><h3>Cobertura declarada</h3><p>${escapeHtml(model.scope.description)}</p><p><strong>${model.pages.length}</strong> ${model.pages.length === 1 ? 'página registrada' : 'páginas registradas'}.</p></article>
</div>
<div class="page-grid">${model.pages.map((page, index) => pageCard(page, index)).join('')}</div></section>`;
}

function pageCard(page, index) {
  const finalUrl = page.finalUrlObserved
    ? `<code>${escapeHtml(page.finalUrl)}</code>`
    : 'Não observada — a URL solicitada abaixo não foi tratada como URL final.';
  return `<article class="page-card" data-page-summary="${escapeHtml(page.pageId)}"><h3>Página ${index + 1}</h3><p class="page-status">${pageStatus(page.status)}</p><dl class="meta"><dt>Identificador</dt><dd><code>${escapeHtml(page.pageId)}</code></dd><dt>URL solicitada</dt><dd><code>${escapeHtml(page.requestedUrl)}</code></dd><dt>URL final</dt><dd>${finalUrl}</dd><dt>Observada até</dt><dd>${escapeHtml(page.timestamps.endedAt)}</dd></dl></article>`;
}

function executiveSummary(model, decisionByOccurrence) {
  const displayOutcome = occurrence => effectiveOccurrenceOutcome(occurrence, decisionByOccurrence.get(occurrence.occurrenceId));
  const failed = model.occurrences.filter(occurrence => displayOutcome(occurrence) === 'failed' && ['requirement', 'recommendation'].includes(occurrence.classification)).length;
  const review = model.occurrences.filter(occurrence => displayOutcome(occurrence) === 'cantTell').length;
  const supplemental = model.occurrences.filter(occurrence => ['editorial', 'best-practice'].includes(occurrence.classification)).length;
  const constrainedPages = model.pages.filter(page => page.status !== 'complete').length;
  const materialEntries = materialLimitationEntries(model);
  return `<section id="resumo" aria-labelledby="resumo-titulo"><h2 id="resumo-titulo">Sumário executivo</h2>
<p class="section-intro">O sumário conta ocorrências e estados observados; não constitui índice de conformidade ou certificação.</p>
<div class="summary-grid">
${summaryCard('Ocorrências', model.occurrences.length, 'Registros técnicos e editoriais', 'neutral')}
${summaryCard('Não atendidas', failed, 'Desconformidades ABNT conclusivas', 'failed')}
${summaryCard('Revisão humana', review, 'Resultados ainda inconclusivos', 'review')}
${summaryCard('Informativas', supplemental, 'Boa prática ou alerta editorial', 'neutral')}
${summaryCard('Páginas com ressalva', constrainedPages, `De ${model.pages.length} páginas registradas`, constrainedPages ? 'review' : 'neutral')}
</div>
${materialEntries.length ? `<p class="coverage-notice"><strong>Limitações materiais registradas:</strong> ${escapeHtml(materialEntries.length)}. Consulte a metodologia antes de concluir a análise.</p>` : ''}
</section>`;
}

function summaryCard(label, value, description, tone) {
  return `<article class="summary-card summary-card--${tone}"><h3>${escapeHtml(label)}</h3><strong>${escapeHtml(value)}</strong><span>${escapeHtml(description)}</span></article>`;
}

function filterSection(model, occurrences) {
  const engines = unique(occurrences.map(occurrence => occurrence.source.engine));
  const pages = model.pages.map(page => ({ value: page.pageId, label: page.pageId }));
  const items = unique(occurrences.map(occurrence => occurrence.nbrItemRef).filter(Boolean)).map(id => ({ value: id, label: id }));
  return `<section id="acoes" aria-labelledby="acoes-titulo"><h2 id="acoes-titulo">Ações e filtros</h2>
<p class="section-intro">Combine os filtros para localizar ocorrências. A ordem de prioridade do relatório permanece estável.</p>
<form id="report-filters" class="filters-shell" aria-describedby="filters-help filter-status">
<div class="filters-grid">
${selectFilter('filter-impact', 'Impacto', [['', 'Todos'], ...Object.entries(IMPACT).map(([value, label]) => [value, label])])}
${selectFilter('filter-wcag', 'Nível WCAG', [['', 'Todos'], ['A', 'A'], ['AA', 'AA'], ['AAA', 'AAA']])}
${selectFilter('filter-outcome', 'Resultado do motor', [['', 'Todos'], ...Object.entries(OUTCOME).map(([value, entry]) => [value, entry.label])])}
${selectFilter('filter-classification', 'Classificação', [['', 'Todas'], ...Object.entries(CLASSIFICATION).map(([value, label]) => [value, label])])}
${selectFilter('filter-page', 'Página', [['', 'Todas'], ...pages.map(page => [page.value, page.label])])}
${selectFilter('filter-engine', 'Motor', [['', 'Todos'], ...engines.map(value => [value, value])])}
${selectFilter('filter-abnt', 'Item ABNT', [['', 'Todos'], ['__none__', REPORT_NO_ABNT_ITEM_LABEL], ...items.map(item => [item.value, item.label])])}
</div>
<div class="filter-actions"><button type="button" data-clear-filters disabled>Limpar filtros</button><button type="button" id="expand-details" disabled>Expandir detalhes</button><button type="button" id="collapse-details" disabled>Recolher detalhes</button></div>
<p id="filters-help" class="filters-noscript">Os filtros precisam de JavaScript. Sem JavaScript, todas as ocorrências e todos os detalhes permanecem abertos e legíveis.</p>
<p id="filter-status" class="filter-status" role="status" aria-live="polite" aria-atomic="true">${occurrences.length} de ${occurrences.length} ocorrências exibidas.</p>
</form>
<div id="filter-empty" class="empty-state" hidden><h3>Nenhuma ocorrência corresponde aos filtros</h3><p>Limpe os filtros para retornar ao conjunto completo.</p><button type="button" data-clear-filters disabled>Limpar filtros</button></div>
</section>`;
}

function selectFilter(id, label, options) {
  return `<div class="filter-field"><label for="${id}">${escapeHtml(label)}</label><select id="${id}" name="${id}" disabled>${options.map(([value, text]) => `<option value="${escapeHtml(value)}">${escapeHtml(text)}</option>`).join('')}</select></div>`;
}

// Teto de detalhamento do HTML/PDF (1.1.53). Uma vitrine com 1.500 produtos gerava 22 mil ocorrências e
// um HTML de 100 MB que nem o navegador nem a impressão em PDF conseguiam abrir. O modelo, o JSON-LD/EARL e
// o CSV continuam com todas as ocorrências; o HTML detalha as primeiras, na ordem de prioridade (falhas
// antes de revisões), e diz quantas ficaram de fora e onde encontrá-las.
export const REPORT_OCCURRENCE_DETAIL_LIMIT = 1_000;
export const REPORT_REVIEW_DETAIL_LIMIT = 500;

function omittedNote(omitted, singular, plural) {
  return `<p class="coverage-notice" data-report-omitted="${omitted}"><strong>${escapeHtml(omitted.toLocaleString('pt-BR'))} ${escapeHtml(omitted === 1 ? singular : plural)} não ${omitted === 1 ? 'é detalhada' : 'são detalhadas'} neste relatório</strong> para mantê-lo utilizável. A lista completa, com seletor, trecho e evidência de cada ocorrência, está nas exportações JSON-LD/EARL e CSV desta mesma auditoria.</p>`;
}

function occurrenceSection(occurrences, context, total = occurrences.length) {
  const content = occurrences.length
    ? occurrences.map((occurrence, index) => occurrenceCard(occurrence, index, context)).join('')
    : '<p>Nenhuma ocorrência foi registrada no escopo observado.</p>';
  const omitted = total - occurrences.length;
  return `<section id="ocorrencias" class="major-section" aria-labelledby="ocorrencias-titulo"><h2 id="ocorrencias-titulo">Ocorrências priorizadas</h2>
<p class="section-intro">Falhas técnicas aparecem antes de revisões humanas; impacto, página e ordem original resolvem os demais empates.</p>${omitted > 0 ? omittedNote(omitted, 'ocorrência', 'ocorrências') : ''}<div class="occurrence-list">${content}</div></section>`;
}

function labelComparisonsHtml(itemId, evidence) {
  return recordedLabelComparisons(itemId, evidence)
    .map(row => `<p data-report-label-comparison="${escapeHtml(row.evidenceId)}">${escapeHtml(row.text)}</p>`).join('');
}

function occurrenceCard(occurrence, index, context) {
  const item = occurrence.nbrItemRef ? context.itemById.get(occurrence.nbrItemRef) : null;
  const page = context.pageById.get(occurrence.pageId);
  const rule = context.ruleById.get(occurrence.source.ruleId);
  const review = context.reviewByOccurrence.get(occurrence.occurrenceId);
  const decision = context.decisionByOccurrence.get(occurrence.occurrenceId);
  const consolidated = effectiveOccurrenceOutcome(occurrence, decision);
  const wcagLevels = item ? unique(item.wcag.filter(reference => occurrence.testedWcagRefs.includes(reference.id))
    .map(reference => reference.level)).join(' ') : '';
  const title = occurrenceTitle(occurrence, item, rule);
  const abntToken = occurrence.nbrItemRef ?? '__none__';
  const decisionLabel = decision ? reviewAnswerLabel(decision.answer) : review ? 'Pendente' : 'Não se aplica';
  const selector = occurrence.target?.selector;
  const frame = occurrence.target?.framePath?.length ? occurrence.target.framePath.join(' › ') : 'Documento principal';
  const evidence = occurrence.evidenceRefs.map(id => context.artifactById.get(id)).filter(Boolean);
  const accessibilityArtifact = evidence.find(artifact => artifact.accessibility);
  const preview = occurrence.accessiblePreview || accessibilityArtifact?.accessibility?.announcementPreview;
  const nameSource = accessibilityArtifact?.accessibility?.nameSource;
  const remediation = coreRemediationForOccurrence(rule, occurrence);
  const anchor = `ocorrencia-${index + 1}`;

  return `<article id="${anchor}" class="occurrence-card" data-occurrence-card data-occurrence-id="${escapeHtml(occurrence.occurrenceId)}" data-impact="${escapeHtml(occurrence.impact)}" data-wcag-levels="${escapeHtml(wcagLevels)}" data-outcome="${escapeHtml(occurrence.outcome)}" data-display-outcome="${escapeHtml(consolidated)}" data-classification="${escapeHtml(occurrence.classification)}" data-page="${escapeHtml(occurrence.pageId)}" data-engine="${escapeHtml(occurrence.source.engine)}" data-abnt-item="${escapeHtml(abntToken)}" aria-labelledby="${anchor}-titulo">
<div class="occurrence-heading"><h3 id="${anchor}-titulo">${escapeHtml(title)}</h3>${statusMarkup(consolidated)}</div>
<div class="chip-row">${impactMarkup(occurrence.impact, consolidated === 'cantTell', occurrence.classification === 'passed' || consolidated === 'passed')}${classificationMarkup(occurrence.classification)}</div>
<p><strong>Página:</strong> ${escapeHtml(occurrence.pageId)} — ${pageStatus(page.status)}. <strong>Observada até:</strong> ${escapeHtml(page.timestamps.endedAt)}.</p>
<div class="decision-strip"><p>Resultado do motor: ${escapeHtml(outcomeLabel(occurrence.outcome))}</p><p>Decisão humana: ${escapeHtml(decisionLabel)}</p><p>Estado consolidado: ${escapeHtml(outcomeLabel(consolidated))}</p></div>
<div class="observed"><h4>O que foi observado</h4><p>${escapeHtml(occurrence.justification || rule?.summary || 'O motor registrou esta ocorrência sem descrição adicional.')}</p>${labelComparisonsHtml(item?.id, evidence)}</div>
${remediation ? `<div class="remediation"><h4>Como corrigir</h4><p>${escapeHtml(remediation)}</p></div>` : ''}
<div class="confirm"><h4>Como confirmar</h4><p>${escapeHtml(review?.question || confirmationInstruction(occurrence, item))}</p></div>
${normativeMapping(occurrence, item)}
<details open data-collapsible><summary>Detalhes técnicos e evidências</summary>
<section aria-labelledby="${anchor}-anuncio"><h4 id="${anchor}-anuncio">Prévia de anúncio</h4><p>${escapeHtml(preview || 'Prévia não disponível para este alvo.')}</p><p><strong>Origem do nome:</strong> ${escapeHtml(nameSource || 'não registrada')}.</p><p>Prévia calculada a partir dos dados observados; não é transcrição literal de VoiceOver, NVDA, JAWS ou outro leitor de tela.</p></section>
${occurrenceEvidence(occurrence, context.artifactById, context.imageByEvidenceId, consolidated, index, context.crops ?? null)}
<section aria-labelledby="${anchor}-alvo"><h4 id="${anchor}-alvo">Alvo e trecho de código</h4><dl class="meta"><dt>Seletor</dt><dd>${selector ? `<code>${escapeHtml(selector)}</code>` : 'Alvo elementar não localizado'}</dd><dt>Frame</dt><dd>${escapeHtml(frame)}</dd><dt>Evidências</dt><dd>${occurrence.evidenceRefs.length ? occurrence.evidenceRefs.map(id => `<a href="#evidencia-${escapeHtml(evidenceIndex(context.artifactById, id) + 1)}"><code>${escapeHtml(id)}</code></a>`).join(' ') : 'Sem evidência anexada'}</dd></dl>${evidence.map(artifact => artifact.snippet ? `<pre><code>${escapeHtml(artifact.snippet)}</code></pre>` : '').join('')}</section>
${legalAnalysis(occurrence, item, anchor, consolidated, decision)}
<section aria-labelledby="${anchor}-proveniencia"><h4 id="${anchor}-proveniencia">Proveniência técnica</h4><dl class="meta"><dt>Motor</dt><dd>${escapeHtml(occurrence.source.engine)}</dd><dt>Regra</dt><dd><code>${escapeHtml(occurrence.source.ruleId)}</code></dd><dt>Versão</dt><dd>${escapeHtml(occurrence.source.version)}</dd><dt>Modo</dt><dd>${modeLabel(occurrence.mode)}</dd><dt>Confiança</dt><dd>${confidenceLabel(occurrence.confidence)}</dd><dt>Frame</dt><dd>${escapeHtml(frame)}</dd></dl></section>
<p><strong>ID da ocorrência:</strong> <code>${escapeHtml(occurrence.occurrenceId)}</code></p>
</details></article>`;
}

function coreRemediationForOccurrence(rule, occurrence) {
  if (rule?.source?.engine !== 'audita-core' || !Array.isArray(rule.targets)) return null;
  const occurrenceNode = occurrence.nodeId === null ? null : String(occurrence.nodeId);
  for (const target of rule.targets) {
    if (!target || typeof target !== 'object' || Array.isArray(target) || typeof target.message !== 'string') continue;
    const targetNode = target.nodeId === 'document' ? null : String(target.nodeId);
    if (targetNode === occurrenceNode) return target.message;
  }
  return null;
}

function occurrenceTitle(occurrence, item, rule) {
  if (item) return item.title;
  if (occurrence.classification === 'editorial') return rule?.summary || 'Alerta editorial identificado';
  if (occurrence.classification === 'best-practice') return rule?.summary || 'Boa prática suplementar identificada';
  return rule?.summary || 'Ocorrência suplementar';
}

function normativeMapping(occurrence, item) {
  if (!item) return `<div class="normative-map"><h4>Mapeamento normativo</h4><p><strong>ABNT NBR 17225:</strong> ${REPORT_NO_ABNT_ITEM_LABEL}.</p></div>`;
  const levelById = new Map(item.wcag.map(reference => [reference.id, reference.level]));
  const format = references => references.length
    ? references.map(reference => `${reference}${levelById.has(reference) ? ` (nível ${levelById.get(reference)})` : ''}`).join(', ')
    : 'Nenhum critério registrado';
  const foreign = occurrence.foreignBenchmarkRefs.length
    ? `${occurrence.foreignBenchmarkRefs.map(reference => `${reference.criterionId} (${reference.level})`).join(', ')}. ${SECTION508_REVISED_CROSSWALK.qualification}`
    : 'Nenhuma correspondência: somente critérios efetivamente testados podem gerar esta referência.';
  return `<div class="normative-map"><h4>Mapeamento normativo</h4><p><strong>ABNT NBR 17225:2025:</strong> item ${escapeHtml(item.id)} — ${escapeHtml(item.title)} (${escapeHtml(CLASSIFICATION[item.classification])}).</p><dl class="meta"><dt>Contexto integral do item ABNT</dt><dd>${escapeHtml(format(occurrence.itemWcagRefs))}</dd><dt>Critérios mapeados pela fonte</dt><dd>${escapeHtml(format(occurrence.sourceWcagRefs))}</dd><dt>Critérios efetivamente testados</dt><dd>${escapeHtml(format(occurrence.testedWcagRefs))}</dd><dt>${escapeHtml(SECTION508_REVISED_CROSSWALK.label)}</dt><dd>${escapeHtml(foreign)}</dd></dl></div>`;
}

function legalAnalysis(occurrence, item, anchor, displayOutcome, decision) {
  // Only a requirement can carry the short nonconformity reference. An unmet recommendation is an
  // improvement the page should make, not a breach of the mandatory minimum, and the rest of the
  // product already refuses to convert it: the panel and the report view both gate on
  // classification === 'requirement', and the didactic text states that an unmet recommendation
  // neither demonstrates a breach of the minimum nor determines a fine.
  if (displayOutcome !== 'failed' || !item || item.classification !== 'requirement') return '';
  const automaticBasis = consumerBasisForOccurrence(occurrence);
  // Um desfecho revisado só carrega a referência quando a decisão humana está completa. A versão
  // anterior aceitava `cantTell` + "não conforme" sem exigir nota, autor e data, enquanto
  // `consumer-basis.js` e `panel-detail.js` exigem os três — o mesmo veredito humano produzia a
  // frase legal neste renderizador e nenhuma no painel. A revisão independente mediu a divergência;
  // ela não encontrou fluxo de produto que alcance este ramo hoje (a aba de exportação sempre passa
  // `reportView`, que usa o renderizador do relatório), mas um portão de redação jurídica não pode
  // depender de o caminho ser improvável — os três sítios passam a exigir o mesmo.
  const reviewedFailure = occurrence.outcome === 'cantTell' && decision?.answer === 'não conforme' &&
    typeof decision.evaluator === 'string' && decision.evaluator.length > 0 &&
    typeof decision.decidedAt === 'string' && decision.decidedAt.length > 0 &&
    typeof decision.note === 'string' && decision.note.length > 0;
  if ((!automaticBasis && !reviewedFailure) || (automaticBasis && occurrence.legalAnalysis?.basisRef !== automaticBasis.id)) return '';
  return `<section class="legal-analysis" aria-labelledby="${anchor}-juridico"><h4 id="${anchor}-juridico">Referência normativa</h4><p>Inconformidade ao item ${escapeHtml(item.id)} da ABNT NBR 17225:2025</p></section>`;
}

function occurrenceEvidence(occurrence, artifactById, imageByEvidenceId, outcome, occurrenceIndex, crops = null) {
  const artifacts = occurrence.evidenceRefs.map(id => artifactById.get(id)).filter(Boolean);
  // O elemento sem miniatura própria (a captura por elemento não é mais feita quando o alvo está dentro da
  // captura integral) entra por aqui com o recorte da integral: sem isso a ocorrência cairia no aviso de
  // "alvo elementar não localizado", que é falso — o alvo está localizado e desenhado.
  const artifact = artifacts.find(value => value.kind === 'element' &&
    (imageByEvidenceId.has(value.evidenceId) || crops?.has(value.evidenceId)))
    || artifacts.find(value => value.kind === 'full-page' && imageByEvidenceId.has(value.evidenceId));
  if (!artifact) return '<section><h4>Evidência visual</h4><p>Captura marcada indisponível; consulte as limitações e os demais registros da ocorrência.</p></section>';
  const image = imageByEvidenceId.get(artifact.evidenceId);
  const tone = outcome === 'failed' ? 'failed' : outcome === 'passed' ? 'passed' : 'review';
  const annexNumber = evidenceIndex(artifactById, artifact.evidenceId) + 1;
  const annex = `#evidencia-${annexNumber}`;
  if (artifact.kind === 'full-page') {
    const pageLegend = 'Captura integral usada como contexto; o alvo do elemento não foi localizado nesta ocorrência.';
    return `<section aria-labelledby="evidencia-ocorrencia-${occurrenceIndex + 1}"><h4 id="evidencia-ocorrencia-${occurrenceIndex + 1}">Evidência visual</h4><p class="evidence-scope-banner"><strong>Alvo elementar não localizado; evidência registrada no nível da página.</strong> A captura fornece contexto e não indica que cada pixel represente a desconformidade.</p><figure class="occurrence-evidence page-level-evidence page-level-evidence--${tone}">${renderEvidenceImage(image, pageLegend)}<figcaption>${escapeHtml(pageLegend)} <a href="${annex}">Ver Anexo de evidências, item ${annexNumber}</a>.</figcaption></figure></section>`;
  }
  const treatment = EVIDENCE_TREATMENTS_V1[tone];
  if (!image) {
    const legend = `Recorte do elemento ${artifact.nodeId || 'auditado'} na captura integral.`;
    const crop = cropMediaMarkup(crops?.get(artifact.evidenceId), treatment, legend);
    if (!crop) return '<section><h4>Evidência visual</h4><p>Captura marcada indisponível; consulte as limitações e os demais registros da ocorrência.</p></section>';
    return `<section aria-labelledby="evidencia-ocorrencia-${occurrenceIndex + 1}"><h4 id="evidencia-ocorrencia-${occurrenceIndex + 1}">Evidência visual</h4><figure class="occurrence-evidence">${crop.markup}<figcaption>${escapeHtml(`${crop.parts.legend} ${EVIDENCE_CROP_REGION_LEGEND}`)} <a href="${annex}">Ver Anexo de evidências, item ${annexNumber}</a>, com o recorte.</figcaption></figure></section>`;
  }
  const highlight = evidenceHighlight(artifact);
  const caption = treatment && highlight ? evidenceHighlightLegend(treatment, highlight) : EVIDENCE_HIGHLIGHT_UNMARKED_LEGEND;
  return `<section aria-labelledby="evidencia-ocorrencia-${occurrenceIndex + 1}"><h4 id="evidencia-ocorrencia-${occurrenceIndex + 1}">Evidência visual</h4><figure class="occurrence-evidence">${renderMarkedEvidenceImage(image, artifact, `Captura do elemento ${artifact.nodeId || 'auditado'}.`, tone)}<figcaption>${escapeHtml(caption)} A marcação é derivada para localização; <a href="${annex}">ver Anexo de evidências, item ${annexNumber}</a>, com o PNG original.</figcaption></figure></section>`;
}

function announcementMaps(model, imageByEvidenceId) {
  const maps = model.evidence.filter(artifact => artifact.kind === 'announcement-map');
  return `<section id="mapas" class="major-section" aria-labelledby="mapas-titulo"><h2 id="mapas-titulo">${escapeHtml(READER_MAP_TITLE)}</h2>
<p class="section-intro">Evidência derivada para relacionar as caixas aos elementos e às prévias calculadas. Ordem observada DOM/AX não é ordem de foco, e a prévia não é transcrição literal de tecnologia assistiva.</p><div class="map-list">${model.pages.map((page, index) => {
    const artifact = maps.find(value => value.pageId === page.pageId);
    if (!artifact) return `<article id="mapa-${index + 1}" class="map-card" data-announcement-map-page="${escapeHtml(page.pageId)}" data-map-status="absent"><h3>Página ${index + 1} — ${escapeHtml(page.pageId)}</h3><div class="map-unavailable"><p><strong>Mapa indisponível nesta auditoria.</strong></p><p>Nenhum artefato derivado validado foi registrado; a captura original permanece separada no anexo quando disponível.</p></div></article>`;
    const coverage = `${artifact.counts.annotated} de ${artifact.counts.eligible} elementos elegíveis anotados; ${artifact.counts.omittedFrame} contextos de frame, ${artifact.counts.omittedNoRect} elementos sem geometria, ${artifact.counts.omittedClipped ?? 0} escondidos por rolagem interna, ${artifact.counts.omittedLimit} por limite e ${artifact.counts.unresolvedOverlap} sobreposições não resolvidas.`;
    const printableAspectRatio = String(ANNOTATION_MAP_PRINTABLE_ASPECT_RATIO).replace('.', ',');
    const limits = `${groupedInteger(artifact.limits.maxNodes)} nós; ${groupedInteger(artifact.limits.maxSourcePixels)} pixels de origem; dimensão ${groupedInteger(artifact.limits.maxDimension)}; ${groupedInteger(artifact.limits.maxCanvasPixels)} pixels por segmento; ${groupedInteger(artifact.limits.maxSegments)} segmentos; ${groupedInteger(artifact.limits.maxDerivedBytes)} bytes derivados; ${groupedInteger(artifact.limits.maxLegendCodePoints)} pontos de código de legenda; proporção raster imprimível até ${printableAspectRatio}:1 (regra do algoritmo).`;
    const limitations = artifact.limitations.length
      ? artifact.limitations.map(code => `${code} — ${ANNOTATION_MAP_LIMITATION_LABELS[code]}`).join('; ')
      : 'nenhuma limitação adicional';
    const stateText = artifact.status === 'empty'
      ? '<strong>Nenhum elemento elegível foi encontrado.</strong> O estado vazio foi registrado explicitamente; não significa conformidade da página.'
      : artifact.status === 'partial'
        ? '<strong>Mapa gerado com cobertura parcial.</strong> Consulte as omissões e limitações antes de usar a correlação.'
        : '<strong>Mapa gerado.</strong> A correlação visual e a legenda semântica estão disponíveis abaixo.';
    const caption = `Página ${index + 1} (${page.pageId}); cobertura: ${coverage} Algoritmo ${artifact.derivation.algorithm} ${artifact.derivation.version}; limites: ${limits} limitações: ${limitations}.`;
    // A apresentação nova (códigos ao lado da imagem) vive no ReportView; aqui ficam os metadados
    // técnicos do artefato, dizendo o que está realmente desenhado na imagem guardada.
    const badgeMap = annotationMapReadRules(artifact.derivation.version).badge === true;
    const codeOf = number => badgeMap ? annotationCode(number) : String(number);
    const figures = artifact.segments.map(segment => {
      const image = imageByEvidenceId.get(segment.segmentId);
      const markers = artifact.derivation.geometry.annotations.filter(annotation => annotation.segmentIndex === segment.index).map(annotation => annotation.number);
      // Na 1.3.0 o que está desenhado sobre o elemento é o código L1, L2…; antes disso era o número.
      const markerText = markers.length === 1
        ? `com ${badgeMap ? 'o código' : 'marcador'} ${codeOf(markers[0])}`
        : markers.length > 1
          ? `com ${badgeMap ? 'os códigos' : 'marcadores'} ${markers.map(codeOf).join(', ')}`
          : 'sem marcadores neste recorte';
      const roleText = segment.role === 'legend-continuation' ? 'continuação da legenda' : markerText;
      const accessibleName = `Segmento ${segment.index} de ${segment.count} do mapa, ${roleText}`;
      return `<figure class="announcement-map-segment" data-map-segment="${escapeHtml(segment.segmentId)}">${image ? renderEvidenceImage(image, accessibleName) : '<p><strong>PNG do segmento indisponível.</strong> Os metadados e a legenda semântica foram preservados.</p>'}<figcaption>${escapeHtml(caption)} Segmento ${segment.index} de ${segment.count}: ${escapeHtml(roleText)}; hash do segmento <code>${escapeHtml(segment.contentHash)}</code>.</figcaption></figure>`;
    }).join('');
    const legend = artifact.legend.length ? `<h4 id="mapa-${index + 1}-legenda">Legenda semântica completa</h4><ol class="announcement-map-legend" aria-labelledby="mapa-${index + 1}-legenda">${artifact.legend.map(entry => `<li><span class="legend-selector">Elemento <code>${escapeHtml(entry.selectorSummary)}</code></span><span>Prévia calculada: <bdi>${escapeAuditedText(entry.announcementPreview)}</bdi></span><span>Origem do nome: ${escapeHtml(entry.nameSource)}; marcador no segmento ${entry.segmentIndex}.</span></li>`).join('')}</ol>` : '';
    return `<article id="mapa-${index + 1}" class="map-card" data-announcement-map-page="${escapeHtml(page.pageId)}" data-map-status="${escapeHtml(artifact.status)}"><h3>Página ${index + 1} — ${escapeHtml(page.pageId)}</h3><p class="map-state map-state--${escapeHtml(artifact.status)}">${stateText}</p><dl class="meta map-meta"><dt>Cobertura</dt><dd>${escapeHtml(coverage)}</dd><dt>Algoritmo</dt><dd><code>${escapeHtml(artifact.derivation.algorithm)}</code> ${escapeHtml(artifact.derivation.version)}</dd><dt>Captura original</dt><dd><code>${escapeHtml(artifact.fullPageEvidenceId)}</code></dd><dt>Limites</dt><dd>${escapeHtml(limits)}</dd><dt>Limitações</dt><dd>${escapeHtml(limitations)}</dd></dl><div class="announcement-map-segments">${figures}</div>${legend}</article>`;
  }).join('')}</div></section>`;
}

function keyboardMaps(model, imageByEvidenceId) {
  const maps = model.evidence.filter(artifact => artifact.kind === 'keyboard-map');
  const entries = (list, kind, heading, describe) => list.length
    ? `<h4>${escapeHtml(heading)}</h4><ol class="keyboard-map-${kind}s">${list.map(entry => `<li value="${entry.number}" data-keyboard-map-${kind}="${entry.number}"><bdi>${escapeAuditedText(describe(entry))}</bdi><p>${escapeHtml(entry.location)}</p></li>`).join('')}</ol>`
    : '';
  return `<section id="mapa-teclado" class="major-section" aria-labelledby="mapa-teclado-titulo"><h2 id="mapa-teclado-titulo">Mapa do teclado</h2>
<p class="section-intro">${escapeHtml(KEYBOARD_MAP_INTRO)}</p><p>${escapeHtml(KEYBOARD_MAP_TAB_HELP)}</p><div class="map-list">${keyboardMapPresentation(model.pages, maps).map((map, index) => {
    if (map.status === 'absent') return `<article id="mapa-teclado-${index + 1}" class="map-card keyboard-map-card" data-keyboard-map-page="${escapeHtml(map.pageId)}" data-map-status="absent"><h3>${escapeHtml(map.title)}</h3><div class="map-unavailable"><p><strong>Mapa do teclado indisponível nesta auditoria.</strong></p><p>${escapeHtml(map.summary)}</p></div></article>`;
    const figures = map.segments.map(segment => {
      const image = imageByEvidenceId.get(segment.id);
      return `<figure class="announcement-map-segment keyboard-map-segment" data-keyboard-map-segment="${escapeHtml(segment.id)}">${image ? renderEvidenceImage(image, segment.caption) : '<p><strong>PNG do trecho indisponível.</strong> A lista numerada foi preservada.</p>'}<figcaption>${escapeHtml(segment.caption)}</figcaption></figure>`;
    }).join('');
    const counts = map.counts ? `<p class="keyboard-map-counts">${escapeHtml(keyboardMapCountsText(map.counts))}</p>` : '';
    const metadata = `<details data-keyboard-map-provenance><summary>Consultar origem e limites do mapa do teclado</summary><dl class="meta map-meta">${map.provenance.map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd><code>${escapeHtml(value)}</code></dd>`).join('')}</dl></details>`;
    return `<article id="mapa-teclado-${index + 1}" class="map-card keyboard-map-card" data-keyboard-map-page="${escapeHtml(map.pageId)}" data-map-status="${escapeHtml(map.status)}"><h3>${escapeHtml(map.title)}</h3><p class="map-state map-state--${escapeHtml(map.status)}">${escapeHtml(map.summary)}</p>${counts}${map.coverage ? `<p>${escapeHtml(map.coverage)}</p>` : ''}${map.limitations.length ? `<ul>${map.limitations.map(value => `<li>${escapeHtml(value)}</li>`).join('')}</ul>` : ''}<div class="announcement-map-segments">${figures}</div>${entries(map.stops, 'stop', 'Onde o Tab para, na ordem', entry => `${entry.name} — ${entry.kind}`)}${entries(map.suspects, 'suspect', 'Itens que parecem clicáveis e o Tab não alcança', entry => `${entry.name} — ${entry.reason}`)}${metadata}</article>`;
  }).join('')}</div></section>`;
}

function humanReviewSection(model, itemById, decisionByOccurrence, orderedOccurrences) {
  const pending = model.manualReview.filter(entry => entry.status === 'unanswered').length;
  const completed = model.manualReview.filter(entry => entry.status === 'answered').length;
  const reviewSummary = `${pending} ${pending === 1 ? 'pendente' : 'pendentes'}; ${completed} ${completed === 1 ? 'concluída' : 'concluídas'}.`;
  const occurrenceById = new Map(model.occurrences.map(value => [value.occurrenceId, value]));
  const anchorByOccurrence = new Map(orderedOccurrences.map((value, index) => [value.occurrenceId, `ocorrencia-${index + 1}`]));
  const reviewEntries = model.manualReview.slice(0, REPORT_REVIEW_DETAIL_LIMIT);
  const omittedReviews = model.manualReview.length - reviewEntries.length;
  const marksByDecision = new Map(reviewMarksRecords(model).map(record => [record.decisionId, record]));
  // A leitura por Tab entra na revisão humana do relatório completo com a mesma tabela e a mesma
  // constatação do documento entregue: as duas superfícies descrevem as mesmas respostas registradas.
  const tabReading = reportTabReadingHtml(projectTabReading(model), model);
  const cards = reviewEntries.map((entry, index) => {
    const item = itemById.get(entry.itemId);
    const occurrence = occurrenceById.get(entry.occurrenceId);
    const decision = decisionByOccurrence.get(entry.occurrenceId);
    return `<article class="review-card" data-review-state="${escapeHtml(entry.status)}" aria-labelledby="revisao-${index + 1}"><h3 id="revisao-${index + 1}">${escapeHtml(item?.title || entry.itemId)}</h3><p><strong>Item:</strong> ${escapeHtml(entry.itemId)} (${escapeHtml(item ? CLASSIFICATION[item.classification] : 'sem classificação')}).</p><p><strong>Resultado original do motor:</strong> ${escapeHtml(outcomeLabel(occurrence?.outcome || 'cantTell'))}.</p><p><strong>Pergunta:</strong> ${escapeHtml(entry.question)}</p><p><strong>Justificativa:</strong> ${escapeHtml(entry.reason)}</p><p><strong>Decisão humana:</strong> ${escapeHtml(decision ? reviewAnswerLabel(decision.answer) : 'Pendente')}.</p>${decision ? `<p><strong>Avaliador e instante:</strong> ${escapeHtml(decision.evaluator)}, ${escapeHtml(decision.decidedAt)}.</p>${decision.revisions?.length ? `<p><strong>Respostas anteriores substituídas:</strong> ${escapeHtml(decision.revisions.map(revision => `${reviewAnswerLabel(revision.answer)} (${revision.evaluator}, ${revision.decidedAt})`).join('; '))}.</p>` : ''}<p class="human-review-note"><strong>Nota registrada:</strong> ${escapeHtml(decision.note || 'Nenhuma nota registrada.')}</p>${marksByDecision.get(decision.decisionId)?.text ? `<p><strong>Apontamento no mapa do teclado:</strong> ${escapeHtml(marksByDecision.get(decision.decisionId).text)}</p>${marksCropsHtml(marksByDecision.get(decision.decisionId))}` : ''}` : ''}<p><a href="#${escapeHtml(anchorByOccurrence.get(entry.occurrenceId) ?? 'ocorrencias')}">Ir para a ocorrência relacionada</a></p></article>`;
  }).join('');
  return `<section id="revisao" class="major-section" aria-labelledby="revisao-titulo"><h2 id="revisao-titulo">Revisão humana</h2><p>${escapeHtml(reviewSummary)} Respostas pendentes nunca são tratadas como conformidade. Resultado do motor e decisão humana permanecem separados.</p>${tabReading}${omittedReviews > 0 ? omittedNote(omittedReviews, 'revisão humana', 'revisões humanas') : ''}<div class="review-list">${cards || '<p>Nenhuma revisão humana foi registrada para este escopo.</p>'}</div></section>`;
}

function widgetInventory(model) {
  const inventory = model.accessibilityWidgets;
  const pageIds = model.pages.map(page => page.pageId).join(', ');
  const coverage = inventory.coverage === 'complete' ? 'Cobertura local completa' : inventory.coverage === 'partial' ? 'Cobertura local parcial' : 'Inventário não registrado';
  const names = { vlibras: 'VLibras', 'hand-talk': 'Hand Talk' };
  const signalLabels = { 'dom-signature': 'assinatura no DOM', 'script-signature': 'assinatura de script', 'global-signature': 'assinatura global' };
  return `<section id="inventario" class="major-section" aria-labelledby="inventario-titulo"><h2 id="inventario-titulo">Inventário de recursos de acessibilidade</h2><p class="section-intro">Inventário informativo; presença ou ausência de widget não aprova nem reprova item normativo e não altera contagens.</p><p class="coverage-notice"><strong>Cobertura:</strong> ${escapeHtml(coverage)}.</p><div class="widget-grid">${inventory.widgets.map(widget => {
    const state = widget.status === 'present' ? 'Assinatura detectada' : widget.status === 'absent' ? 'Assinatura não detectada com cobertura completa' : 'Não foi possível determinar';
    const signals = widget.signals.length ? widget.signals.map(signal => signalLabels[signal]).join(', ') : 'nenhum sinal seguro registrado';
    return `<article class="widget-card" data-widget-state="${escapeHtml(widget.status)}"><h3>${escapeHtml(names[widget.id] || widget.id)}</h3><p class="widget-state">${escapeHtml(state)}</p><dl class="meta"><dt>Escopo de detecção</dt><dd>Agregado da sessão; não localizado por página.</dd><dt>Páginas incluídas</dt><dd>${escapeHtml(pageIds)}</dd><dt>Cobertura</dt><dd>${escapeHtml(coverage)}</dd><dt>Sinais seguros</dt><dd>${escapeHtml(signals)}</dd></dl></article>`;
  }).join('')}</div></section>`;
}

function itemMatrix(model) {
  return `<section id="matriz" class="major-section" aria-labelledby="matriz-titulo"><h2 id="matriz-titulo">Matriz completa dos 146 itens</h2><p>A matriz registra todos os itens sem transformar ausência de falha em conformidade integral.</p><div class="matrix-scroll" role="region" aria-label="Matriz completa dos 146 itens ABNT; use rolagem horizontal quando necessário" tabindex="0"><table><thead><tr><th scope="col">Item</th><th scope="col">Título</th><th scope="col">Classificação</th><th scope="col">Resultado</th><th scope="col">Modo</th><th scope="col">WCAG 2.2</th></tr></thead><tbody>${model.itemResults.map(item => `<tr data-report-item="${escapeHtml(item.id)}"><th scope="row">${escapeHtml(item.id)}</th><td>${escapeHtml(item.title)}</td><td>${escapeHtml(CLASSIFICATION[item.classification])}</td><td>${statusMarkup(item.outcome)}</td><td>${modeLabel(item.evaluation)}</td><td>${item.wcag.length ? item.wcag.map(reference => `${escapeHtml(reference.id)} (${escapeHtml(reference.level)})`).join(', ') : 'Sem critério vinculado'}</td></tr>`).join('')}</tbody></table></div></section>`;
}

function evidenceAnnex(model, imageByEvidenceId, crops = null) {
  return `<section id="anexos" class="major-section" aria-labelledby="anexos-titulo"><h2 id="anexos-titulo">Anexo de evidências</h2><p>Capturas originais e artefatos derivados são identificados separadamente. Cada PNG validado é incorporado uma única vez e reutilizado por referência.</p>${model.pages.map((page, pageIndex) => {
    const artifacts = model.evidence.filter(artifact => artifact.pageId === page.pageId);
    const original = artifacts.filter(artifact => !['announcement-map', 'keyboard-map'].includes(artifact.kind));
    const derived = artifacts.filter(artifact => ['announcement-map', 'keyboard-map'].includes(artifact.kind));
    return `<section class="evidence-group" aria-labelledby="anexos-pagina-${pageIndex + 1}"><h3 id="anexos-pagina-${pageIndex + 1}">Página ${pageIndex + 1} — ${escapeHtml(page.pageId)}</h3><h4>Evidências originais</h4><div class="evidence-list">${original.map(artifact => evidenceCard(artifact, model.evidence, imageByEvidenceId, model.pages, crops)).join('') || '<p>Nenhuma evidência original registrada.</p>'}</div><h4>Evidências derivadas</h4><div class="evidence-list">${derived.map(artifact => evidenceCard(artifact, model.evidence, imageByEvidenceId, model.pages, crops)).join('') || '<p>Nenhuma evidência derivada registrada.</p>'}</div></section>`;
  }).join('')}</section>`;
}

const EVIDENCE_POSITIONS = new WeakMap();
function evidencePosition(allEvidence, evidenceId) {
  let positions = EVIDENCE_POSITIONS.get(allEvidence);
  if (!positions) {
    positions = new Map();
    allEvidence.forEach((value, index) => { if (!positions.has(value.evidenceId)) positions.set(value.evidenceId, index); });
    if (Object.isFrozen(allEvidence)) EVIDENCE_POSITIONS.set(allEvidence, positions);
  }
  return positions.get(evidenceId) ?? -1;
}

function evidenceCard(artifact, allEvidence, imageByEvidenceId, pages, crops = null) {
  const index = evidencePosition(allEvidence, artifact.evidenceId);
  const provenance = evidenceProvenanceHtml({ ...artifact, provenance: projectEvidenceProvenance(artifact, pages) });
  if (artifact.kind === 'announcement-map') {
    const coverage = `${artifact.counts.annotated}/${artifact.counts.eligible} elegíveis anotados; ${artifact.segments.length} segmentos.`;
    return `<article id="evidencia-${index + 1}" class="evidence-card evidence-card--derived" aria-labelledby="evidencia-${index + 1}-titulo"><h4 id="evidencia-${index + 1}-titulo">${escapeHtml(artifact.evidenceId)}</h4>${provenance}<dl class="meta"><dt>Tipo</dt><dd>announcement-map</dd><dt>Estado</dt><dd>${escapeHtml(artifact.status)}</dd><dt>Hash derivado</dt><dd><code>${escapeHtml(artifact.hash)}</code></dd><dt>Algoritmo</dt><dd><code>${escapeHtml(artifact.derivation.algorithm)}</code> ${escapeHtml(artifact.derivation.version)}</dd><dt>Origem pristine</dt><dd><code>${escapeHtml(artifact.fullPageEvidenceId)}</code> — <code>${escapeHtml(artifact.derivation.sourceHash)}</code></dd><dt>Cobertura</dt><dd>${escapeHtml(coverage)}</dd></dl><p class="evidence-relation">Artefato derivado localmente; os PNGs segmentados, a legenda completa, os limites e as limitações estão na seção <a href="#mapas">Mapa de leitura da página</a>. A captura original permanece separada.</p></article>`;
  }
  const image = imageByEvidenceId.get(artifact.evidenceId);
  const relation = artifact.fullPageEvidenceId ? `Deriva ou localiza conteúdo da captura integral ${artifact.fullPageEvidenceId}.` : artifact.kind === 'full-page' ? 'Captura integral original do estado observado.' : 'Evidência elementar original, quando disponível.';
  return `<article id="evidencia-${index + 1}" class="evidence-card" aria-labelledby="evidencia-${index + 1}-titulo"><h4 id="evidencia-${index + 1}-titulo">Item ${index + 1} — ${escapeHtml(artifact.evidenceId)}</h4>${provenance}<dl class="meta"><dt>ID da evidência</dt><dd><code>${escapeHtml(artifact.evidenceId)}</code></dd><dt>Tipo</dt><dd>${escapeHtml(artifact.kind)}</dd>${artifact.selector?.css ? `<dt>Seletor</dt><dd><code>${escapeHtml(artifact.selector.css)}</code></dd>` : ''}${artifact.backendNodeId ? `<dt>Backend node</dt><dd>${escapeHtml(artifact.backendNodeId)}</dd>` : ''}</dl><p class="evidence-relation">${escapeHtml(relation)}</p>${artifact.snippet ? `<details open data-collapsible><summary>Trecho HTML sanitizado</summary><pre><code>${escapeHtml(artifact.snippet)}</code></pre></details>` : ''}${accessibility(artifact.accessibility)}${evidenceFicheMedia(artifact, image, crops?.get(artifact.evidenceId) ?? null, allEvidence)}</article>`;
}

/**
 * A imagem da ficha do anexo, na ordem do produto: miniatura própria, recorte da captura integral
 * (elemento sem miniatura, 1.1.62) ou a frase que diz onde ver a imagem do artefato derivado.
 */
function evidenceFicheMedia(artifact, image, crop, allEvidence) {
  if (image) {
    const caption = artifact.kind === 'full-page' ? 'PNG original da captura integral do estado observado.'
      : artifact.kind === 'announcement-map' ? 'PNG derivado do mapa visual; consulte relação, algoritmo e limites registrados.'
        : `PNG original da captura do elemento ${escapeHtml(artifact.nodeId || '')}.`;
    return `<figure>${renderEvidenceImage(image, evidenceAlt(artifact))}<figcaption>${caption}</figcaption></figure>`;
  }
  const markup = cropMediaMarkup(crop, EVIDENCE_FICHE_TREATMENT_V1, evidenceAlt(artifact));
  if (markup) {
    // O elemento sem miniatura própria mostra o recorte e aponta a captura de onde ele saiu.
    const sourceNumber = evidencePosition(allEvidence, artifact.fullPageEvidenceId);
    const source = sourceNumber < 0
      ? ` A imagem original é a captura integral ${escapeHtml(artifact.fullPageEvidenceId ?? 'não registrada')}.`
      : ` A imagem original é a captura integral <a href="#evidencia-${sourceNumber + 1}">${escapeHtml(artifact.fullPageEvidenceId)}</a>.`;
    return `<figure>${markup.markup}<figcaption>${escapeHtml(`${markup.parts.legend} ${EVIDENCE_CROP_REGION_LEGEND}`)}${source}</figcaption></figure>`;
  }
  if (artifact.kind === 'keyboard-map') {
    return '<p class="evidence-relation">As imagens deste mapa estão na seção <a href="#mapa-teclado">Mapa do teclado</a>.</p>';
  }
  return '<p><strong>Imagem não incluída:</strong> PNG ausente, inválido ou fora dos limites; o registro textual e a limitação permanecem visíveis.</p>';
}

function evidenceProvenanceHtml(evidence) {
  return evidenceProvenanceRows(evidence).map(([label, value]) =>
    `<p><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</p>`).join('');
}

function methodologySection(model) {
  const viewport = model.environment.viewport;
  const viewportText = viewport.width === null ? 'não disponível' : `${viewport.width} × ${viewport.height} CSS px; escala ${viewport.deviceScaleFactor}`;
  const sources = unique(model.occurrences.map(occurrence => `${occurrence.source.engine} — ${occurrence.source.version}`));
  const materialEntries = materialLimitationEntries(model);
  const notes = model.normative?.editorialNotes || [];
  const normativeSources = model.normative?.sources || [];
  const sourceLedger = normativeSources.map(source => {
    const locator = source.localCopy
      ? 'cópia local de referência'
      : `<code>${escapeHtml(source.url)}</code>`;
    return `<li><strong>${escapeHtml(source.title)}</strong> — versão ${escapeHtml(source.version)}; identificador <code>${escapeHtml(source.id)}</code>; ${locator}.</li>`;
  }).join('');
  return `<section id="metodologia" class="major-section" aria-labelledby="metodologia-titulo"><h2 id="metodologia-titulo">Metodologia e proveniência</h2><div class="method-grid">
<article class="method-card"><h3>Método e ambiente</h3><p>${escapeHtml(model.methodology.name)}. Aprovação automática exige aplicabilidade e expectativas integralmente observadas; itens contextuais permanecem inconclusivos.</p><dl class="meta"><dt>Extensão</dt><dd>${escapeHtml(model.versions.extension)}</dd><dt>Regras</dt><dd>${escapeHtml(model.versions.rules)}</dd><dt>Navegador</dt><dd>${escapeHtml(model.versions.browser)}</dd><dt>Viewport</dt><dd>${escapeHtml(viewportText)}</dd><dt>Regras próprias</dt><dd>${escapeHtml(model.methodology.coreRuleCount)}</dd><dt>Regras suplementares</dt><dd>${escapeHtml(model.methodology.supplementalRuleCount)}</dd><dt>Itens normativos</dt><dd>${escapeHtml(model.methodology.itemCount)}</dd></dl></article>
<article class="method-card"><h3>Proveniência dos motores</h3><ul class="compact-list">${sources.map(source => `<li>${escapeHtml(source)}</li>`).join('') || '<li>Nenhuma ocorrência de motor registrada.</li>'}</ul><p>axe-core, quando habilitado por gate técnico, é suplementar e não aprova item ABNT por si só.</p></article>
<article class="method-card"><h3>Limitações e diagnósticos</h3><ul class="compact-list">${materialEntries.map(value => `<li>${escapeHtml(value)}</li>`).join('') || '<li>Nenhuma limitação adicional registrada.</li>'}</ul><p>A ausência de falha automática não comprova conformidade integral.</p></article>
<article class="method-card"><h3>Fundamentação e fontes</h3><p>Ledger normativo congelado e reproduzível:</p><ul class="compact-list">${sourceLedger}</ul><p><strong>${escapeHtml(CONSUMER_ACCESSIBILITY_FIXED_BASIS.label)}:</strong> ${escapeHtml(CONSUMER_ACCESSIBILITY_FIXED_BASIS.sentencePrefix)}. ${escapeHtml(CONSUMER_ACCESSIBILITY_FIXED_BASIS.qualification)}</p></article>
<article class="method-card"><h3>Notas normativas</h3><p>Informação impressa e normalização adotada permanecem separadas; o relatório não atribui à ABNT errata não localizada.</p><ul class="compact-list">${notes.map(note => `<li><strong>${escapeHtml(note.itemId)}:</strong> impresso “${escapeHtml(note.printed)}”; normalização “${escapeHtml(note.normalized)}”. ${escapeHtml(note.rationale)}</li>`).join('') || '<li>Nenhuma nota editorial registrada.</li>'}</ul></article>
</div></section>`;
}

function materialLimitationEntries(model) {
  const diagnostics = [];
  const diagnosticKeys = new Set();
  const diagnosticMessages = new Set();
  for (const entry of model.session.diagnostics) {
    const key = `${entry.code}\u0000${entry.message}`;
    if (diagnosticKeys.has(key)) continue;
    diagnosticKeys.add(key);
    diagnosticMessages.add(entry.message);
    diagnostics.push(`${entry.code}: ${entry.message}`);
  }
  const limitations = [...new Set(model.limitations)]
    .filter(value => !diagnosticMessages.has(value));
  return [...limitations, ...diagnostics];
}

function prioritizeOccurrences(occurrences, pages, decisionByOccurrence) {
  const pageIndex = new Map(pages.map((page, index) => [page.pageId, index]));
  return occurrences.map((occurrence, index) => ({ occurrence, index })).sort((left, right) =>
    (OUTCOME_PRIORITY[effectiveOccurrenceOutcome(left.occurrence, decisionByOccurrence.get(left.occurrence.occurrenceId))] ?? 99)
      - (OUTCOME_PRIORITY[effectiveOccurrenceOutcome(right.occurrence, decisionByOccurrence.get(right.occurrence.occurrenceId))] ?? 99)
    || (IMPACT_PRIORITY[left.occurrence.impact] ?? 99) - (IMPACT_PRIORITY[right.occurrence.impact] ?? 99)
    || (pageIndex.get(left.occurrence.pageId) ?? 99) - (pageIndex.get(right.occurrence.pageId) ?? 99)
    || left.index - right.index).map(entry => entry.occurrence);
}

function effectiveOccurrenceOutcome(occurrence, decision) {
  if (occurrence.outcome === 'failed' || decision?.answer === 'não conforme') return 'failed';
  if (decision?.answer === 'conforme') return 'passed';
  if (decision?.answer === 'não se aplica') return 'inapplicable';
  if (decision?.answer === 'não foi possível determinar') return 'cantTell';
  return occurrence.outcome;
}

function confirmationInstruction(occurrence, item) {
  if (item?.humanReason) return item.humanReason;
  if (!item) return 'Repita a verificação no estado e viewport registrados e confirme a condição descrita pelo motor suplementar.';
  if (occurrence.outcome === 'failed') return `Repita a verificação no estado e viewport registrados e compare o alvo com o item ${item?.id || 'ABNT indicado'}.`;
  return 'Confirme o comportamento no fluxo completo e registre a decisão sem alterar o resultado original do motor.';
}

function statusMarkup(outcome) {
  const status = OUTCOME[outcome] || OUTCOME.untested;
  return `<span class="status status--${escapeHtml(outcome)}"><span aria-hidden="true">${status.icon}</span><span>${status.label}</span></span>`;
}

function impactMarkup(impact, pendingConfirmation = false, positive = false) {
  const text = impactText(impact, pendingConfirmation, { positive }) ?? (positive || !impact ? 'Impacto não aplicável' : `Impacto ${impact}`);
  return `<span class="chip"><span aria-hidden="true">◆</span><span>${escapeHtml(text)}</span></span>`;
}

function classificationMarkup(classification) {
  return `<span class="chip chip--${escapeHtml(classification)}"><span>${escapeHtml(CLASSIFICATION[classification] || classification)}</span></span>`;
}

function outcomeLabel(outcome) {
  return (OUTCOME[outcome] || OUTCOME.untested).label;
}

function pageStatus(status) {
  return PAGE_STATUS[status] || escapeHtml(status);
}

function reviewAnswerLabel(answer) {
  return ({ conforme: 'Conforme', 'não conforme': 'Não conforme', 'não foi possível determinar': 'Não foi possível determinar', 'não se aplica': 'Não se aplica' })[answer] || 'Pendente';
}

function modeLabel(mode) {
  return ({ automated: 'Automatizado', assisted: 'Assistido', manual: 'Manual' })[mode] || 'Não informado';
}

function confidenceLabel(confidence) {
  return ({ high: 'Alta', medium: 'Média', low: 'Baixa' })[confidence] || 'Não informada';
}

const EVIDENCE_INDEXES = new WeakMap();
function evidenceIndex(artifactById, evidenceId) {
  let positions = EVIDENCE_INDEXES.get(artifactById);
  if (!positions || positions.size !== artifactById.size) {
    positions = new Map();
    let index = 0;
    for (const key of artifactById.keys()) positions.set(key, index++);
    EVIDENCE_INDEXES.set(artifactById, positions);
  }
  return positions.get(evidenceId) ?? -1;
}

function accessibility(value) {
  if (!value || typeof value !== 'object') return '';
  const displayedValue = 'não coletado por privacidade';
  return `<section aria-label="Propriedades de acessibilidade"><h4>Nome, função e prévia</h4><dl class="meta"><dt>Nome acessível</dt><dd>${escapeHtml(value.name || 'não disponível')}</dd><dt>Origem do nome</dt><dd>${escapeHtml(value.nameSource || 'não disponível')}</dd><dt>Descrição acessível</dt><dd>${escapeHtml(value.description || 'não disponível')}</dd><dt>Origem da descrição</dt><dd>${escapeHtml(value.descriptionSource || 'não disponível')}</dd><dt>Função</dt><dd>${escapeHtml(value.role || 'não disponível')}</dd><dt>Valor</dt><dd>${escapeHtml(displayedValue)}</dd><dt>Estados</dt><dd>${escapeHtml((value.states || []).join(', ') || 'não disponíveis')}</dd><dt>Texto visível</dt><dd>${escapeHtml(value.visibleText || 'não disponível')}</dd><dt>Prévia de anúncio</dt><dd>${escapeHtml(value.announcementPreview || 'não disponível')}</dd></dl><p><strong>Variação esperada:</strong> esta prévia não é transcrição literal de tecnologia assistiva e pode variar conforme o navegador, a API da plataforma, o leitor, o modo e as preferências.</p></section>`;
}

function evidenceAlt(artifact) {
  if (artifact.kind === 'full-page') return 'Captura integral original da página auditada';
  if (artifact.kind === 'announcement-map') return 'Mapa de leitura da página: imagem derivada, com as caixas dos elementos marcados';
  if (artifact.kind === 'keyboard-map') return 'Mapa do teclado derivado da captura integral: caixas azuis numeradas onde o Tab para e caixas laranja tracejadas de itens que o Tab não alcança';
  return `Captura original do elemento auditado ${artifact.nodeId || ''}`;
}

function createImageRegistry(artifacts) {
  const definitions = [];
  const byEvidenceId = new Map();
  const byDataUrl = new Map();
  const register = (key, dataUrl, artifact) => {
    const raster = pngMetadata(dataUrl);
    if (!raster) return;
    let image = byDataUrl.get(dataUrl);
    if (!image) {
      // O quadro declarado manda quando o raster é o esperado (`width/height × pixelScale`): a captura
      // de elemento em 2× ocupa a mesma caixa de antes e o pixel a mais vira nitidez, não tamanho.
      // Sem essa conferência vale o tamanho do próprio PNG — auditorias anteriores à 1.1.57 e os
      // segmentos do mapa, que não declaram quadro.
      const declared = evidenceRasterMatchesCapture(artifact, raster) ? evidenceCaptureSize(artifact) : null;
      image = Object.freeze({
        id: `evidence-image-${definitions.length}`, dataUrl,
        width: declared?.width ?? raster.width, height: declared?.height ?? raster.height,
      });
      definitions.push(image);
      byDataUrl.set(dataUrl, image);
    }
    byEvidenceId.set(key, image);
  };
  for (const artifact of artifacts) {
    register(artifact.evidenceId, artifact.dataUrl, artifact);
    for (const segment of ['announcement-map', 'keyboard-map'].includes(artifact.kind) ? artifact.segments : []) {
      register(segment.segmentId, segment.dataUrl, segment);
    }
  }
  return { definitions, byEvidenceId };
}

/**
 * Recortes da captura integral das evidências de elemento que não têm miniatura própria (1.1.62).
 *
 * Cada recorte reaproveita a imagem da captura integral que já está no documento: o desenho referencia a
 * mesma `<image>` do registro por `<use>`, com a janela no `viewBox`. Nenhum pixel novo e nenhum byte
 * duplicado — a captura integral entra uma vez, e os N recortes apontam para ela.
 *
 * `imageByEvidenceId` é o registro de imagens do caminho que está montando o relatório; `targetImageSize`
 * é a caixa em que aquele registro desenha a captura (o PNG em pixels de dispositivo quando a tela tem
 * escala, ou os px CSS declarados), para que a posição em px CSS do artefato caia no lugar certo.
 */
function buildIntegralCrops(artifacts, imageByEvidenceId) {
  const crops = new Map();
  const artifactById = new Map(artifacts.map(artifact => [artifact?.evidenceId, artifact]));
  for (const artifact of artifacts) {
    if (artifact?.kind !== 'element' || typeof artifact?.dataUrl === 'string') continue;
    const source = artifactById.get(artifact.fullPageEvidenceId);
    const image = imageByEvidenceId.get(artifact.fullPageEvidenceId);
    if (!source || !image) continue;
    const crop = integralCropSource({
      evidence: [source], pageId: artifact.pageId, elementEvidence: artifact,
      targetImageSize: { width: image.width, height: image.height },
    });
    if (crop) crops.set(artifact.evidenceId, { ...crop, image });
  }
  return crops;
}


/**
 * O recorte desenhado: `viewBox` na janela do recorte, `<use>` da imagem compartilhada e as formas do
 * contorno, as mesmas do resto do produto (`evidenceMediaParts`). Devolve `null` quando o tratamento não
 * se aplica, e quem chama decide o que dizer no lugar.
 */
function cropMediaMarkup(crop, treatment, accessibleName) {
  const parts = crop && treatment ? evidenceMediaParts(crop.artifact, treatment, crop.view) : null;
  if (!parts) return null;
  const aria = `${accessibleName} ${parts.legend}`;
  return { parts, markup: `<svg class="evidence-media evidence-media--marked" data-evidence-treatment="${escapeHtml(treatment.tone)}" data-evidence-crop-source="${escapeHtml(crop.sourceEvidenceId)}" role="img" aria-label="${escapeHtml(aria)}" viewBox="${parts.view.x} ${parts.view.y} ${parts.view.width} ${parts.view.height}" width="${parts.display.width}" height="${parts.display.height}" preserveAspectRatio="xMidYMid meet" focusable="false"><use href="#${crop.image.id}" width="${parts.image.width}" height="${parts.image.height}"></use>${evidenceShapesMarkup(parts.shapes)}</svg>` };
}

function imageDefinitions(definitions) {
  if (definitions.length === 0) return '';
  return `<svg class="evidence-definitions" aria-hidden="true" width="0" height="0" focusable="false"><defs>${definitions.map(image => `<image id="${image.id}" href="${escapeHtml(image.dataUrl)}" width="${image.width}" height="${image.height}" preserveAspectRatio="xMidYMid meet"></image>`).join('')}</defs></svg>`;
}

function renderEvidenceImage(image, accessibleName) {
  return `<svg class="evidence-media" role="img" aria-label="${escapeHtml(accessibleName)}" viewBox="0 0 ${image.width} ${image.height}" width="${image.width}" height="${image.height}" preserveAspectRatio="xMidYMid meet" focusable="false"><use href="#${image.id}" width="${image.width}" height="${image.height}"></use></svg>`;
}

function renderMarkedEvidenceImage(image, artifact, accessibleName, tone) {
  const highlight = evidenceHighlight(artifact);
  // Sem quadro confiável (nem `metadata.width/height`, nem `metadata.clip`) não há como posicionar a
  // caixa sem misturar sistemas de escala: a captura é apresentada sem marcação, e não com uma caixa
  // possivelmente errada.
  if (!highlight) return renderEvidenceImage(image, accessibleName);
  const treatment = EVIDENCE_TREATMENTS_V1[tone];
  const aria = `${accessibleName}${treatment ? ` ${treatment.aria}` : ''}${highlight.clipped ? ` ${EVIDENCE_HIGHLIGHT_CLIPPED_LEGEND}` : ''}`;
  return `<svg class="evidence-media evidence-media--marked" role="img" aria-label="${escapeHtml(aria)}" viewBox="0 0 ${highlight.width} ${highlight.height}" width="${highlight.width}" height="${highlight.height}" preserveAspectRatio="xMidYMid meet" focusable="false"><use href="#${image.id}" width="${highlight.width}" height="${highlight.height}"></use>${evidenceShapesMarkup(evidenceHighlightShapes(highlight, tone))}</svg>`;
}

function evidenceShapesMarkup(shapes) {
  return shapes.map(shape => {
    const attributes = Object.entries(shape.attributes)
      .map(([name, value]) => ` ${name}="${escapeHtml(value)}"`).join('');
    return `<${shape.kind}${attributes}></${shape.kind}>`;
  }).join('');
}

function unique(values) {
  return [...new Set(values)];
}

function pngMetadata(value) {
  try {
    const { width, height } = decodePngDataUrl(value);
    return { width, height };
  } catch {
    return false;
  }
}

function groupedInteger(value) {
  return String(value).replace(/\B(?=(?:\d{3})+(?!\d))/gu, '.');
}

function escapeAuditedText(value) {
  const visible = String(value ?? '').replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, character => `⟦U+${character.codePointAt(0).toString(16).toUpperCase()}⟧`);
  return escapeHtml(visible);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/gu, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
