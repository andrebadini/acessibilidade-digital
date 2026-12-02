import { createAuditModel } from '../core/report/audit-model.js';
import { cropImageRegistry } from './crop-image-registry.js';
import { qualifiedConsumerReference } from '../core/legal/consumer-basis.js';
import { NBR17225_ITEMS } from '../core/normative/nbr17225.js';
import { WCAG22_LEVELS } from '../core/normative/wcag22.js';
import { decodePngDataUrl } from '../core/evidence/png.js';
import { EXPORT_FORMATS_V1 } from '../export/export-formats.js';
import { createExportIssue, PDF_GENERATION_FAILURE_CODES } from '../export/export-issues.js';
import { ATTACHED_COPY_RELOADED_MESSAGE } from '../core/report/diagnostic-policy.js';
import { projectEvidenceProvenance } from '../core/report/evidence-provenance.js';
import { projectReviewHistory } from '../core/report/human-review-presentation.js';
import { buildFindingsBoard } from '../core/report/findings-board.js';
import { compareItemIds, formatLocalInstant } from '../core/report/lay-review.js';
import { projectTabReading } from '../core/report/tab-reading-plan.js';
import { buildFindingsCitationText, FINDINGS_CITATION_TEXT_EMPTY } from '../core/report/findings-citation-text.js';
import { buildArtifactBaseName } from '../browser/download-artifacts.js';
import {
  buildLeanReportTree, evidenceGalleryEntry, leanEvidenceMedia, leanTreeToDom, LEAN_GALLERY_LIMIT, LEAN_SECTION_TITLES,
} from '../core/report/lean-report.js';

const GROUPS = Object.freeze(['failed', 'alerts', 'humanReview', 'passed']);
const WCAG_LEVEL_ORDER = Object.freeze(['A', 'AA', 'AAA']);
const NO_ABNT_ITEM = '__none__';
// Mesmo teto do modelo de auditoria (audit-input.js, 1.1.53).
const MAX_GRAPH_NODES = 20_000_000;
const MAX_ARRAY_LENGTH = 2_000_000;
const FALLBACK_CORRECTIONS = Object.freeze({
  failed: 'Revise o elemento e aplique a orientação técnica antes de executar uma nova auditoria.',
  alerts: 'Revise o alerta no contexto da página e, se a barreira for confirmada, aplique a orientação técnica antes de repetir a auditoria.',
  humanReview: 'Realize a verificação humana indicada, registre as condições observadas e conclua se o requisito foi atendido, não atendido ou permaneceu inconclusivo.',
  passed: 'Nenhuma correção é indicada para este resultado positivo no escopo observado.',
});
const GENERIC_EVIDENCE_ONLY_MESSAGE = 'O destaque ao vivo não está disponível neste relatório. Consulte as capturas registradas no momento da auditoria.';
const ATTACHED_COPY_EVIDENCE_ONLY_MESSAGE = 'A página foi avaliada em uma cópia temporária já removida. O destaque ao vivo não está disponível; consulte as capturas e os seletores registrados no momento da auditoria.';

function denied() { throw new TypeError('REPORT_VIEW_DENIED'); }

function hasAttachedCopyReloadedLimitation(limitations) {
  return Array.isArray(limitations) && limitations.includes(ATTACHED_COPY_RELOADED_MESSAGE);
}

export function applyReportSourceControls({ reportSessionState, limitations, returnControl, explanation } = {}) {
  if (!['result', 'view-only'].includes(reportSessionState) || !Array.isArray(limitations) ||
    !returnControl || typeof returnControl !== 'object' || !explanation || typeof explanation !== 'object') denied();
  const temporaryCopyViewOnly = reportSessionState === 'view-only' && hasAttachedCopyReloadedLimitation(limitations);
  returnControl.disabled = reportSessionState !== 'result';
  returnControl.hidden = temporaryCopyViewOnly;
  explanation.hidden = !temporaryCopyViewOnly;
}

function freeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value) || Object.isFrozen(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) freeze(child, seen);
  return Object.freeze(value);
}

function copyData(root) {
  const ancestors = new WeakSet();
  let nodes = 0;
  const copy = value => {
    if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (!value || typeof value !== 'object' || ancestors.has(value) || ++nodes > MAX_GRAPH_NODES) denied();
    let prototype;
    let descriptors;
    try { prototype = Object.getPrototypeOf(value); descriptors = Object.getOwnPropertyDescriptors(value); } catch { denied(); }
    const keys = Reflect.ownKeys(descriptors);
    if (Array.isArray(value)) {
      if (prototype !== Array.prototype) denied();
      const length = descriptors.length?.value;
      if (!Number.isSafeInteger(length) || length < 0 || length > MAX_ARRAY_LENGTH || keys.length !== length + 1) denied();
      ancestors.add(value);
      const output = [];
      for (let index = 0; index < length; index += 1) {
        const descriptor = descriptors[String(index)];
        if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) denied();
        output.push(copy(descriptor.value));
      }
      ancestors.delete(value);
      return output;
    }
    if (![Object.prototype, null].includes(prototype) || keys.some(key => typeof key !== 'string')) denied();
    ancestors.add(value);
    const output = {};
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) denied();
      output[key] = copy(descriptor.value);
    }
    ancestors.delete(value);
    return output;
  };
  return copy(root);
}

function exact(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) denied();
  const own = Object.keys(value);
  if (own.length !== keys.length || own.some(key => !keys.includes(key))) denied();
  return value;
}

function validateSummary(input, auditId) {
  const summary = copyData(input);
  exact(summary, ['version', 'auditId', 'identity', 'coverage', 'counts', 'distributions', 'limitations', 'groups', ...(Object.hasOwn(summary, 'checklist') ? ['checklist'] : [])]);
  if (summary.checklist !== undefined && !Array.isArray(summary.checklist)) denied();
  if (summary.version !== 1 || summary.auditId !== auditId) denied();
  exact(summary.identity, ['finalUrl', 'completedAt', 'status']);
  exact(summary.counts, ['errors', 'alerts', 'humanReview', 'positive']);
  exact(summary.distributions, ['impact', 'wcag', 'abnt']);
  exact(summary.groups, GROUPS);
  if (GROUPS.some(group => !Array.isArray(summary.groups[group])) ||
    Object.values(summary.distributions).some(rows => !Array.isArray(rows))) denied();
  const checkKeys = new Set();
  for (const group of GROUPS) {
    for (const card of summary.groups[group]) {
      if (typeof card?.checkKey !== 'string' || typeof card.pageId !== 'string' || typeof card.engine !== 'string' ||
        typeof card.classification !== 'string' || !Array.isArray(card.occurrenceIds) ||
        !Array.isArray(card.wcag) || !Array.isArray(card.abntItemIds) || checkKeys.has(card.checkKey)) denied();
      checkKeys.add(card.checkKey);
    }
  }
  return freeze(summary);
}

function copyRows(rows) { return rows.map(row => ({ id: row.id, count: row.count })); }

function countOptions(cards, valuesFor) {
  const counts = new Map();
  for (const card of cards) {
    for (const value of valuesFor(card)) {
      if (typeof value !== 'string' || !value) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return [...counts].sort(([left], [right]) => left.localeCompare(right)).map(([id, count]) => ({ id, count }));
}


function wcagLevelsFor(criteria) {
  const levels = new Set((Array.isArray(criteria) ? criteria : [])
    .map(criterion => typeof criterion === 'string' ? WCAG22_LEVELS[criterion] : undefined)
    .filter(level => WCAG_LEVEL_ORDER.includes(level)));
  return WCAG_LEVEL_ORDER.filter(level => levels.has(level));
}




function pageLabel(model, pageId) {
  const index = model.pages.findIndex(page => page.pageId === pageId);
  return index >= 0 ? `Página ${index + 1}` : 'Página do escopo avaliado';
}

function untestedLimitationLabel(model, value) {
  let key;
  try { key = JSON.parse(value); } catch { return 'Verificação não testada em página do escopo avaliado.'; }
  if (!Array.isArray(key) || key.length !== 3 || key.some(part => typeof part !== 'string')) {
    return 'Verificação não testada em página do escopo avaliado.';
  }
  const [pageId, engine, ruleId] = key;
  const rule = model.ruleResults.find(candidate => candidate.source?.engine === engine && candidate.ruleId === ruleId);
  const item = NBR17225_ITEMS.find(candidate => rule?.nbrItems.includes(candidate.id));
  return `Verificação não testada: ${item?.title ?? rule?.summary ?? 'verificação do escopo'} — ${pageLabel(model, pageId)}.`;
}


// Índices por modelo, calculados uma vez. As buscas lineares por ocorrência (ocorrência por id, regra por
// ocorrência, alvo por regra) eram quadráticas: com ~22 mil ocorrências o relatório levava minutos para
// abrir (bateria de páginas hostis, 1.1.53). O resultado é o mesmo: primeira regra e primeiro alvo, na ordem.
const MODEL_INDEXES = new WeakMap();
function modelIndexes(model) {
  let indexes = MODEL_INDEXES.get(model);
  if (indexes) return indexes;
  const occurrenceById = new Map();
  for (const row of model.occurrences) if (!occurrenceById.has(row.occurrenceId)) occurrenceById.set(row.occurrenceId, row);
  const coreRuleById = new Map();
  for (const candidate of model.ruleResults) {
    if (candidate.source?.engine === 'audita-core' && !coreRuleById.has(candidate.ruleId)) coreRuleById.set(candidate.ruleId, candidate);
  }
  indexes = { occurrenceById, coreRuleById, targetMessages: new Map() };
  if (Object.isFrozen(model)) MODEL_INDEXES.set(model, indexes);
  return indexes;
}

function remediationForOccurrence(model, occurrence, indexes = modelIndexes(model)) {
  const rule = indexes.coreRuleById.get(occurrence.source.ruleId);
  if (!rule) return null;
  let messages = indexes.targetMessages.get(rule);
  if (!messages) {
    messages = new Map();
    for (const candidate of rule.targets ?? []) {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate) || typeof candidate.message !== 'string') continue;
      const node = candidate.nodeId === 'document' ? null : String(candidate.nodeId);
      if (!messages.has(node)) messages.set(node, candidate.message);
    }
    indexes.targetMessages.set(rule, messages);
  }
  const occurrenceNode = occurrence.nodeId === null ? null : String(occurrence.nodeId);
  return messages.get(occurrenceNode) ?? null;
}

function plainImpact(group) {
  if (group === 'failed') {
    return 'Esta barreira pode dificultar ou impedir a tarefa para pessoas que dependem deste requisito de acessibilidade.';
  }
  if (group === 'humanReview') {
    return 'Esta verificação depende de análise humana; ainda não há conclusão sobre o atendimento do requisito.';
  }
  if (group === 'alerts') {
    return 'Este alerta merece análise porque pode indicar uma barreira ou uma prática que precisa de correção.';
  }
  return 'Este resultado positivo se limita ao escopo automático que foi efetivamente observado.';
}

function plainCorrection(group, remediation) {
  return typeof remediation === 'string' && remediation ? remediation : FALLBACK_CORRECTIONS[group];
}


export function collectFilterOptions(model, summary) {
  const cards = GROUPS.flatMap(group => summary.groups[group].map(card => ({ ...card, result: group })));
  const wcagCounts = new Map(WCAG_LEVEL_ORDER.map(level => [level, 0]));
  for (const card of cards) {
    for (const level of wcagLevelsFor(card.wcag)) wcagCounts.set(level, wcagCounts.get(level) + 1);
  }
  return freeze({
    impact: copyRows(summary.distributions.impact),
    wcag: WCAG_LEVEL_ORDER.map(id => ({ id, count: wcagCounts.get(id) })),
    result: GROUPS.map(id => ({ id, count: summary.groups[id].length })),
    classification: countOptions(cards, card => [card.classification]),
    page: countOptions(cards, card => [card.pageId]),
    engine: countOptions(cards, card => [card.engine]),
    abnt: countOptions(cards, card => card.abntItemIds.length > 0 ? card.abntItemIds : [NO_ABNT_ITEM]),
  });
}

/**
 * Cláusulas em linguagem simples do título de limitações, para leigos não precisarem ler o código
 * em maiúsculas. A decisão vem do **código do diagnóstico**, nunca da forma exata da frase: a lista
 * pode guardar a forma codificada ou a simples (`listedLimitations`) e a cláusula não pode
 * desaparecer por causa disso. Uma única derivação serve a aba e o relatório entregue — o Minor 5 da
 * revisão da 1.1.20 foi corrigido só na aba e não chegava ao PDF justamente por haver duas lógicas.
 */
export function projectLimitationClauses(model, technicalEvidence) {
  // Só `session.diagnostics`, que é a mesma fonte de `projectExecutive.limitations`: ler também
  // `pages[].diagnostics` permitia uma cláusula na manchete sem entrada correspondente na lista
  // (achado N1 da revisão da 1.1.22). Nos caminhos do produto as duas fontes já são unificadas.
  const codes = new Set();
  for (const entry of model.session?.diagnostics ?? []) if (entry?.code) codes.add(entry.code);
  const clauses = [];
  if (codes.has('PIXEL_CAPTURE_OMITTED')) clauses.push('Modo sem imagens: nenhuma captura raster.');
  else if (codes.has('FULL_PAGE_CAPTURE_OMITTED') &&
    !technicalEvidence.some(evidence => evidence.kind === 'full-page') &&
    technicalEvidence.some(evidence => evidence.kind === 'element')) {
    clauses.push(technicalEvidence.some(evidence => evidence.kind === 'element' && isSafePngDataUrl(evidence.dataUrl))
      ? 'Captura integral omitida: miniaturas de elementos disponíveis.'
      : 'Captura integral omitida: evidências estruturais de elementos registradas, sem miniaturas PNG disponíveis.');
  }
  if (codes.has('DYNAMIC_PROBES_OMITTED_PASSIVE')) {
    clauses.push('Observação passiva: sem testes interativos de teclado, redimensionamento e movimento.');
  }
  return freeze(clauses);
}

export function projectExecutive(model, summary) {
  return freeze({
    identity: { ...summary.identity },
    scope: copyData(model.scope),
    status: model.session.status,
    coverage: copyData(summary.coverage),
    counts: copyData(summary.counts),
    pages: model.pages.map(page => ({
      pageId: page.pageId, status: page.status, attempted: page.attempted,
      finalUrl: page.finalUrl, finalUrlObserved: page.finalUrlObserved,
    })),
    limitations: [...new Set([
      ...model.limitations,
      ...model.session.diagnostics.map(diagnostic => `${diagnostic.code}: ${diagnostic.message}`),
      ...summary.limitations.codes,
      ...summary.limitations.notStartedPageIds.map(id => `Página não iniciada: ${id}.`),
      ...summary.limitations.untestedCheckKeys.map(id => untestedLimitationLabel(model, id)),
    ])],
  });
}

const OFFICIAL_ITEM_BY_ID = new Map(NBR17225_ITEMS.map(item => [item.id, item]));

function projectCard(card, group, model, decisionByOccurrence) {
  const officialItemById = OFFICIAL_ITEM_BY_ID;
  const indexes = modelIndexes(model);
  const occurrences = card.occurrenceIds.map(id => indexes.occurrenceById.get(id)).filter(Boolean)
    .map(occurrence => {
      const decision = decisionByOccurrence.get(occurrence.occurrenceId) ?? null;
      const legalReference = occurrence.classification === 'requirement' ? qualifiedConsumerReference({
        occurrence,
        item: officialItemById.get(occurrence.itemId),
        displayOutcome: card.displayOutcome,
        decision,
        normativeItems: NBR17225_ITEMS,
      }) : null;
      return {
        occurrenceId: occurrence.occurrenceId, itemId: occurrence.itemId, outcome: occurrence.outcome,
        classification: occurrence.classification, impact: occurrence.impact, justification: occurrence.justification,
        evidenceRefs: [...occurrence.evidenceRefs], source: copyData(occurrence.source),
        decision: decision ? copyData(decision) : null,
        legalReference: legalReference ? copyData(legalReference) : null,
        remediation: remediationForOccurrence(model, occurrence, indexes),
      };
    });
  const remediation = occurrences.find(occurrence => occurrence.remediation !== null)?.remediation ?? null;
  return freeze({
    checkKey: card.checkKey, pageId: card.pageId, engine: card.engine, ruleId: card.ruleId,
    title: card.title, originalOutcome: card.originalOutcome, displayOutcome: card.displayOutcome,
    classification: card.classification, impact: card.impact, wcag: [...card.wcag],
    abntItemIds: [...card.abntItemIds], context: card.context, occurrenceIds: [...card.occurrenceIds],
    accessibleName: card.accessibleName, announcement: card.announcement,
    remediation,
    plainLanguage: {
      impact: plainImpact(group),
      observed: [...new Set(occurrences.map(occurrence => occurrence.justification).filter(value => typeof value === 'string' && value))],
      correction: plainCorrection(group, remediation),
    },
    occurrences,
  });
}

export function projectIssues(model, summary) {
  const decisions = new Map(model.reviewDecisions.map(decision => [decision.occurrenceId, decision]));
  return freeze(Object.fromEntries(GROUPS.map(group => [
    group,
    summary.groups[group].map(card => projectCard(card, group, model, decisions))
      .sort((left, right) => left.checkKey.localeCompare(right.checkKey)),
  ])));
}

export function projectTechnicalEvidence(model) {
  return freeze(model.evidence.map(evidence => ({
    ...copyData(evidence), provenance: projectEvidenceProvenance(evidence, model.pages),
  })).sort((left, right) => left.evidenceId.localeCompare(right.evidenceId)));
}

export function projectReaderMaps(model) {
  return freeze(model.evidence.filter(evidence => evidence.kind === 'announcement-map')
    .map(copyData).sort((left, right) => left.evidenceId.localeCompare(right.evidenceId)));
}

export function projectKeyboardMaps(model) {
  return freeze(model.evidence.filter(evidence => evidence.kind === 'keyboard-map')
    .map(copyData).sort((left, right) => left.evidenceId.localeCompare(right.evidenceId)));
}

export function projectMethodology(model) {
  const environmentViewport = model.environment?.viewport ?? {};
  return freeze({
    methodology: copyData(model.methodology), versions: copyData(model.versions),
    normative: copyData(model.normative), integrity: copyData(model.integrity),
    viewport: freeze({
      width: Number.isFinite(environmentViewport.width) ? environmentViewport.width : null,
      height: Number.isFinite(environmentViewport.height) ? environmentViewport.height : null,
      deviceScaleFactor: Number.isFinite(environmentViewport.deviceScaleFactor) ? environmentViewport.deviceScaleFactor : null,
    }),
    caveats: [
      'A cobertura mede a execução automática; não é nota, certificação ou declaração de conformidade.',
      'As prévias de anúncio são estimativas e não transcrições literais de tecnologia assistiva.',
      'A análise automatizada não dispensa revisão humana, técnica ou jurídica.',
    ],
  });
}

export function projectExports(model) {
  const artifact = model.report?.artifact;
  const prepared = artifact?.status === 'pending' || !Array.isArray(artifact?.formats) || artifact.formats.length === 0
    ? [...EXPORT_FORMATS_V1]
    : EXPORT_FORMATS_V1.filter(format => artifact.formats.some(entry => entry?.format === format && entry?.status === 'prepared'));
  const diagnostics = Array.isArray(model.session?.diagnostics) ? model.session.diagnostics : [];
  const unavailable = EXPORT_FORMATS_V1.filter(format => !prepared.includes(format)).map(format => {
    const codes = format === 'csv' ? ['REPORT_CSV_UNAVAILABLE']
      : format === 'pdf' ? PDF_GENERATION_FAILURE_CODES : [];
    const diagnostic = diagnostics.find(entry => codes.includes(entry?.code));
    let reason;
    try { reason = createExportIssue(diagnostic?.code).message; } catch {
      reason = `O formato ${format.toUpperCase()} não está disponível neste relatório.`;
    }
    return freeze({ format, reason });
  });
  return freeze({
    availability: model.report.status === 'pending' ? 'available' : model.report.status,
    formats: [...EXPORT_FORMATS_V1],
    availableFormats: freeze(prepared),
    unavailable: freeze(unavailable),
    limitations: Array.isArray(model.report.artifact?.limitations) ? [...model.report.artifact.limitations] : [],
  });
}

export function projectMatrix(model) {
  return freeze(model.itemResults.map(item => ({
    id: item.id, printedId: item.printedId, title: item.title, classification: item.classification,
    wcag: item.wcag.map(reference => ({ id: reference.id, level: reference.level })),
    evaluation: item.evaluation, ruleIds: [...item.ruleIds], humanReason: item.humanReason,
    outcome: item.outcome,
  })).sort((left, right) => compareItemIds(left.id, right.id)));
}

export function buildReportView({ model: inputModel, summary: inputSummary, modelRevision, modelHash } = {}) {
  try {
    const model = createAuditModel(inputModel);
    const summary = validateSummary(inputSummary, model.auditId);
    if (!Number.isSafeInteger(modelRevision) || modelRevision < 1 ||
      typeof modelHash !== 'string' || !/^[a-f0-9]{64}$/u.test(modelHash) ||
      modelHash !== model.integrity.canonicalModelHash || summary.identity.status !== model.session.status ||
      summary.identity.finalUrl !== model.finalUrl || summary.identity.completedAt !== model.timestamps.endedAt) denied();
    const technicalEvidence = projectTechnicalEvidence(model);
    return freeze({
      version: 1, auditId: model.auditId, modelRevision, modelHash,
      filters: collectFilterOptions(model, summary),
      executive: freeze({ ...projectExecutive(model, summary), limitationClauses: projectLimitationClauses(model, technicalEvidence) }),
      issues: projectIssues(model, summary),
      checklist: (summary.checklist ?? []).map(card => projectCard(card, 'humanReview', model,
        new Map(model.reviewDecisions.map(row => [row.occurrenceId, row])))),
      technicalEvidence,
      readerMaps: projectReaderMaps(model),
      keyboardMaps: projectKeyboardMaps(model),
      methodology: projectMethodology(model),
      exports: projectExports(model),
      matrix: projectMatrix(model),
      reviewHistory: projectReviewHistory(model),
      tabReading: projectTabReading(model),
      findingsBoard: buildFindingsBoard(model),
      timezone: typeof model.timezone === 'string' && model.timezone ? model.timezone : 'UTC',
    });
  } catch (error) {
    if (error instanceof TypeError && error.message === 'REPORT_VIEW_DENIED') throw error;
    denied();
  }
}

function element(document, tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.setAttribute('class', className);
  if (text !== undefined) node.textContent = text;
  return node;
}

function isSafePngDataUrl(value) { return typeof value === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/u.test(value); }

/**
 * Bytes exatos do PNG guardado, para o botão de download. A decodificação é a canônica
 * (`decodePngDataUrl` rejeita base64 não canônico), então o arquivo salvo é idêntico ao registrado na
 * auditoria. Devolve `null` quando não há PNG confiável a baixar.
 */
export function evidenceDownloadTarget(evidence) {
  if (!isSafePngDataUrl(evidence?.dataUrl) || typeof evidence?.evidenceId !== 'string' || !evidence.evidenceId) return null;
  try {
    return { fileName: `${evidence.evidenceId}.png`, bytes: decodePngDataUrl(evidence.dataUrl).bytes };
  } catch {
    return null;
  }
}

function downloadEvidencePng(document, evidence) {
  const target = evidenceDownloadTarget(evidence);
  const urlApi = typeof URL === 'undefined' ? null : URL;
  if (!target || typeof Blob !== 'function' || typeof urlApi?.createObjectURL !== 'function' ||
    typeof document?.createElement !== 'function') return false;
  const url = urlApi.createObjectURL(new Blob([target.bytes], { type: 'image/png' }));
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', target.fileName);
  link.setAttribute('rel', 'noopener');
  document.body?.append?.(link);
  link.click?.();
  link.remove?.();
  // O endereço temporário é liberado depois que o navegador já leu o arquivo; revogar no mesmo instante
  // cancelava o download em parte dos casos.
  if (typeof setTimeout === 'function') setTimeout(() => urlApi.revokeObjectURL?.(url), 30_000);
  else urlApi.revokeObjectURL?.(url);
  return true;
}

/**
 * Nome do arquivo de texto das constatações, no padrão dos demais downloads da auditoria
 * (`audita-<auditoria>-<instante>`), com o sufixo que diz o que ele contém.
 */
export function findingsCitationTextFileName(auditId, now = new Date()) {
  try {
    return `${buildArtifactBaseName(auditId, now.toISOString())}-constatacoes.txt`;
  } catch {
    return 'audita-constatacoes.txt';
  }
}

/**
 * Baixa o texto como arquivo pela própria página do relatório: Blob `text/plain;charset=utf-8` e âncora
 * com `download`, o mesmo caminho do PNG das fichas (conferido no Chrome real pelo E2E
 * `findings-citation-text-mv3`). Não passa pelo pipeline de exportação do worker: o arquivo não é um dos
 * quatro formatos com recibo, e “Baixar todos os formatos” continua como está.
 */
function downloadTextFile(document, fileName, text) {
  const urlApi = typeof URL === 'undefined' ? null : URL;
  if (typeof text !== 'string' || !text || typeof Blob !== 'function' || typeof urlApi?.createObjectURL !== 'function' ||
    typeof document?.createElement !== 'function') return false;
  let url;
  try {
    url = urlApi.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  } catch {
    return false;
  }
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  link.setAttribute('rel', 'noopener');
  document.body?.append?.(link);
  link.click?.();
  link.remove?.();
  if (typeof setTimeout === 'function') setTimeout(() => urlApi.revokeObjectURL?.(url), 30_000);
  else urlApi.revokeObjectURL?.(url);
  return true;
}

/**
 * Opção “Baixar texto das constatações (TXT)”: o texto para citação de cada desconformidade, para colar
 * em ofício, notificação ou auto. Parte dos MESMOS dados dos cartões desenhados nesta montagem
 * (`tree.data`): como a tela é remontada a cada resposta gravada, o botão da tela é sempre o da visão
 * atual e o arquivo reflete o relatório no momento do clique.
 */
function citationTextOption(document, view, data) {
  const { text, count } = buildFindingsCitationText(data);
  const option = element(document, 'div', undefined, 'export-format-option');
  option.setAttribute('data-report-citation-text-option', '');
  const button = element(document, 'button', 'Baixar texto das constatações (TXT)', 'button button--secondary');
  button.setAttribute('type', 'button');
  button.setAttribute('data-report-citation-text-download', '');
  const helpId = 'export-citation-text-help';
  const descriptionNode = element(document, 'small', 'Texto para citação de cada desconformidade, para colar em ofício, notificação ou auto.', 'export-format-description');
  descriptionNode.setAttribute('id', helpId);
  option.append(button, descriptionNode);
  button.setAttribute('aria-describedby', helpId);
  const result = element(document, 'span', '', 'export-format-result');
  result.setAttribute('data-report-citation-text-result', '');
  result.setAttribute('aria-live', 'polite');
  if (count === 0) {
    button.disabled = true;
    button.setAttribute('aria-disabled', 'true');
    const reason = element(document, 'span', FINDINGS_CITATION_TEXT_EMPTY, 'export-format-unavailable');
    reason.setAttribute('data-report-citation-text-unavailable', '');
    reason.setAttribute('id', 'export-citation-text-unavailable');
    option.append(reason);
    button.setAttribute('aria-describedby', `${helpId} export-citation-text-unavailable`);
  } else {
    button.addEventListener('click', () => {
      const started = downloadTextFile(document, findingsCitationTextFileName(view.auditId), text);
      result.textContent = started
        // A âncora só inicia o download: a página não sabe se o arquivo foi gravado (a pessoa pode
        // cancelar o "Salvar como"), então a mensagem não afirma que ele já está na pasta.
        ? `Download do texto iniciado, com ${count === 1 ? '1 constatação' : `${count} constatações`}. Confira a pasta de downloads do navegador.`
        : 'O texto não foi baixado: o navegador não deixou criar o arquivo. Use “Copiar texto para citação” em cada cartão.';
    });
  }
  option.append(result);
  return option;
}

function escapeForRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

/**
 * Cada ID de evidência citado no texto vira link para a ficha daquela evidência. O texto do parágrafo
 * não muda: só ganha âncoras, nos mesmos limites de palavra em que o ID já aparecia.
 */
export function linkEvidenceIds(document, paragraph, evidenceAnchorById) {
  const text = paragraph?.textContent;
  if (!text || !evidenceAnchorById?.size || typeof document?.createDocumentFragment !== 'function') return false;
  const ids = [...evidenceAnchorById.keys()].filter(id => typeof id === 'string' && id).sort((left, right) => right.length - left.length);
  if (!ids.length) return false;
  const pattern = new RegExp(`(${ids.map(escapeForRegExp).join('|')})`, 'gu');
  const parts = text.split(pattern);
  if (parts.length === 1) return false;
  const fragment = document.createDocumentFragment();
  for (const part of parts) {
    const anchor = evidenceAnchorById.get(part);
    if (!anchor || !ids.includes(part)) {
      fragment.append(document.createTextNode(part));
      continue;
    }
    const link = element(document, 'a', part);
    link.setAttribute('href', `#${anchor}`);
    link.setAttribute('data-report-consult-evidence', '');
    link.setAttribute('aria-label', `Ver a ficha da evidência ${part}`);
    fragment.append(link);
  }
  paragraph.replaceChildren?.(fragment);
  return true;
}

// Páginas muito grandes (marketplaces, catálogos) produzem dezenas de milhares de ocorrências. A tela do
// relatório mostra no máximo este número de controles de destaque e de capturas por lista; o conjunto
// completo permanece no modelo e nas exportações JSON e CSV.
export const REPORT_VIEW_ISSUE_DETAIL_LIMIT = 100;

function copyText(text, button) {
  const done = () => { button.textContent = 'Texto copiado'; };
  try {
    const clipboard = globalThis.navigator?.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      clipboard.writeText(text).then(done, () => { button.textContent = 'Selecione o texto e copie'; });
      return;
    }
  } catch { /* cai na orientação manual */ }
  button.textContent = 'Selecione o texto e copie';
}

function captureInstantLabel(evidence, timezone) {
  const received = evidence?.metadata?.captureReceivedAt;
  if (typeof received === 'string' && received) return `${formatLocalInstant(received, timezone)} (relógio do computador)`;
  return 'Não registrada para esta captura; vale a data da auditoria.';
}

/**
 * Ficha de uma captura na galeria da tela: a imagem com o contorno, o que é o elemento, o seletor curto,
 * a data e a hora e o botão de baixar o PNG original. Sem IDs internos e sem impressões digitais: o
 * registro técnico completo é o JSON.
 */
function evidenceFiche(document, evidence, number, view, images) {
  const card = document.createElement('article');
  card.setAttribute('class', 'evidence-fiche');
  card.setAttribute('id', `report-evidence-${number}`);
  card.setAttribute('data-report-evidence', evidence.evidenceId);
  card.setAttribute('data-evidence-fiche', '');
  card.setAttribute('data-evidence-kind', evidence.kind);
  const entry = evidenceGalleryEntry(evidence);
  card.append(element(document, 'h4', `Captura ${number} — ${entry.label}`));
  const media = leanEvidenceMedia(evidence, view.technicalEvidence, entry.treatment, images, `Captura ${number}: ${entry.label}`);
  const figure = element(document, 'figure', undefined, 'evidence-fiche__media');
  if (media) figure.append(leanTreeToDom(document, media));
  else figure.append(element(document, 'p', 'A auditoria não guardou imagem deste elemento.', 'muted'));
  card.append(figure);
  const facts = element(document, 'dl', undefined, 'evidence-fiche__facts');
  for (const [label, value] of [
    ['Elemento', entry.label],
    ...(entry.selector ? [['Seletor', entry.selector]] : []),
    ['Data e hora da captura', captureInstantLabel(evidence, view.timezone ?? 'UTC')],
  ]) {
    const row = element(document, 'div', undefined, 'fact');
    row.append(element(document, 'dt', label), element(document, 'dd', value));
    facts.append(row);
  }
  card.append(facts);
  // Sem arquivo próprio (recorte da captura integral), o arquivo a baixar é o da página inteira de onde
  // o recorte saiu: os bytes guardados, sem contorno.
  const source = evidenceDownloadTarget(evidence) ? evidence
    : view.technicalEvidence.find(candidate => candidate.kind === 'full-page' && candidate.evidenceId === evidence.fullPageEvidenceId &&
      evidenceDownloadTarget(candidate)) ?? null;
  if (source) {
    const button = element(document, 'button', source === evidence ? 'Baixar imagem (PNG)' : 'Baixar a captura da página inteira (PNG)', 'button button--secondary');
    button.setAttribute('type', 'button');
    button.setAttribute('data-evidence-download', source.evidenceId);
    button.addEventListener('click', () => {
      if (!downloadEvidencePng(document, source)) button.disabled = true;
    });
    card.append(button);
  }
  return card;
}

function evidenceGallery(document, view, images) {
  const captures = view.technicalEvidence.filter(evidence => ['element', 'full-page'].includes(evidence.kind));
  const gallery = document.createElement('details');
  gallery.setAttribute('class', 'more evidence-gallery');
  gallery.setAttribute('data-report-annex', '');
  gallery.setAttribute('data-technical-evidence', '');
  gallery.setAttribute('data-screen-only', '');
  gallery.append(element(document, 'summary', `Capturas registradas (${captures.length})`));
  const grid = element(document, 'div', undefined, 'evidence-gallery__grid');
  for (const [index, evidence] of captures.slice(0, LEAN_GALLERY_LIMIT).entries()) {
    grid.append(evidenceFiche(document, evidence, index + 1, view, images));
  }
  gallery.append(grid);
  if (captures.length > LEAN_GALLERY_LIMIT) {
    gallery.append(element(document, 'p', `Mais ${captures.length - LEAN_GALLERY_LIMIT} capturas estão no arquivo JSON.`, 'muted'));
  }
  return gallery;
}

function exportActions(document, view, onExport, data) {
  const actions = element(document, 'section', undefined, 'report-actions');
  actions.setAttribute('data-report-executive-actions', '');
  actions.setAttribute('aria-labelledby', 'report-actions-title');
  const title = element(document, 'h2', 'Baixar relatório', 'report-actions__title');
  title.setAttribute('id', 'report-actions-title');
  actions.append(title);
  const exportGroup = element(document, 'div', undefined, 'export-format-group');
  exportGroup.setAttribute('data-report-export-formats', '');
  exportGroup.setAttribute('role', 'group');
  exportGroup.setAttribute('aria-label', 'Baixar relatório');
  const unavailableByFormat = new Map((view.exports.unavailable ?? []).map(entry => [entry.format, entry.reason]));
  const formatChoices = Object.freeze({
    pdf: Object.freeze(['Baixar PDF', 'Para imprimir ou anexar a um ofício.']),
    html: Object.freeze(['Baixar HTML', 'Para abrir no navegador, com imagens e links.']),
    csv: Object.freeze(['Baixar planilha (CSV)', 'Lista completa de ocorrências, para Excel ou Google Sheets.']),
    json: Object.freeze(['Baixar dados (JSON)', 'Registro técnico completo da auditoria.']),
  });
  for (const format of ['pdf', 'html', 'csv', 'json']) {
    const [buttonLabel, description] = formatChoices[format];
    const option = element(document, 'div', undefined, 'export-format-option');
    const button = element(document, 'button', buttonLabel, format === 'pdf' ? 'button button--primary' : 'button button--secondary');
    button.setAttribute('type', 'button');
    button.setAttribute('data-report-export-format', format);
    const helpId = `export-format-${format}-help`;
    const descriptionNode = element(document, 'small', description, 'export-format-description');
    descriptionNode.setAttribute('id', helpId);
    option.append(button, descriptionNode);
    button.setAttribute('aria-describedby', helpId);
    if (unavailableByFormat.has(format)) {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
      const reason = element(document, 'span', unavailableByFormat.get(format), 'export-format-unavailable');
      reason.setAttribute('data-report-export-unavailable', format);
      reason.setAttribute('id', `export-format-${format}-unavailable`);
      option.append(reason);
      button.setAttribute('aria-describedby', `${helpId} export-format-${format}-unavailable`);
    } else {
      button.addEventListener('click', () => onExport({ formats: [format] }));
    }
    const result = element(document, 'span', '', 'export-format-result');
    result.setAttribute('data-report-export-result', format);
    // Região viva por cartão: o resultado de um formato não apaga o dos outros. Sem `role="status"`
    // para não duplicar o status único do relatório; `aria-live` basta.
    result.setAttribute('aria-live', 'polite');
    option.append(result);
    exportGroup.append(option);
  }
  // Fora do laço dos quatro formatos de propósito: não é exportação do worker, não tem recibo e não
  // entra em “Baixar todos os formatos” nem na exclusão após baixar os quatro arquivos.
  exportGroup.append(citationTextOption(document, view, data));
  const allRow = element(document, 'div', undefined, 'export-all');
  const exportButton = element(document, 'button', 'Baixar todos os formatos', 'button button--secondary');
  exportButton.setAttribute('type', 'button');
  exportButton.setAttribute('data-report-export', '');
  const deletionChoice = element(document, 'label', undefined, 'export-retention-choice');
  deletionChoice.setAttribute('for', 'delete-after-export');
  const deleteAfterExport = document.createElement('input');
  deleteAfterExport.setAttribute('type', 'checkbox');
  deleteAfterExport.setAttribute('id', 'delete-after-export');
  deleteAfterExport.setAttribute('data-report-delete-after-export', '');
  deleteAfterExport.checked = false;
  const allFormatsAvailable = (view.exports.availableFormats ?? EXPORT_FORMATS_V1).length === EXPORT_FORMATS_V1.length;
  if (!allFormatsAvailable) {
    deleteAfterExport.disabled = true;
    deletionChoice.append(deleteAfterExport, element(document, 'span',
      'A exclusão fica disponível quando os quatro formatos podem ser baixados. Os downloads serão preservados.'));
  } else {
    deletionChoice.append(deleteAfterExport, element(document, 'span',
      'Apagar os dados locais desta auditoria após baixar os quatro arquivos. Os downloads serão preservados.'));
  }
  const allFormats = Object.freeze([...(view.exports.availableFormats ?? EXPORT_FORMATS_V1)]);
  exportButton.addEventListener('click', () => onExport({
    formats: allFormats,
    deleteAfterCompleteExport: deleteAfterExport.checked === true,
  }));
  allRow.append(exportButton, deletionChoice);
  const live = element(document, 'p', '', 'report-live-status');
  live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); live.setAttribute('aria-atomic', 'true');
  actions.append(exportGroup, allRow, live);
  return actions;
}

function installHighlightControls(root, onHighlightIntent) {
  for (const control of root.querySelectorAll('[data-report-highlight-control]')) {
    const occurrenceId = control.getAttribute('data-report-highlight-control');
    const button = control.querySelector('button');
    if (!button || !occurrenceId) continue;
    button.addEventListener('click', () => {
      if (button.disabled === true || button.getAttribute('aria-disabled') === 'true') return;
      const action = button.getAttribute('data-highlight-action');
      if (action === 'highlight') onHighlightIntent(freeze({ type: 'HIGHLIGHT_OCCURRENCE', occurrenceId }));
      else if (action === 'clear') onHighlightIntent(freeze({ type: 'CLEAR_HIGHLIGHT' }));
      else if (action === 'check') onHighlightIntent(freeze({ type: 'GET_HIGHLIGHT_AVAILABILITY', occurrenceId }));
    });
  }
}

/**
 * Relatório dentro da extensão (1.2.0): a MESMA montagem do HTML e do PDF entregues
 * (`buildLeanReportTree`), com os controles que só fazem sentido na tela — baixar os arquivos, destacar
 * o elemento na página, copiar o texto para citação, a verificação guiada e a galeria de capturas.
 */
export function renderReportView({ view, document, onExport, onHighlightIntent = null } = {}) {
  if (!view || view.version !== 1 || !document || typeof document.createElement !== 'function' ||
    typeof onExport !== 'function' || ![null, 'function'].includes(onHighlightIntent === null ? null : typeof onHighlightIntent)) denied();
  const root = document.createElement('div');
  root.setAttribute('class', 'report-view report');
  // A revisão do modelo não é texto legível (1.2.0), mas a tela continua dizendo qual revisão mostra:
  // é por ela que a atualização depois de uma resposta é conferida.
  root.setAttribute('data-report-model-revision', String(view.modelRevision));
  const evidenceOnlyMessage = onHighlightIntent !== null ? null
    : hasAttachedCopyReloadedLimitation(view.executive.limitations) ? ATTACHED_COPY_EVIDENCE_ONLY_MESSAGE : GENERIC_EVIDENCE_ONLY_MESSAGE;
  // Uma captura integral para muitos recortes: o registro das imagens é o do documento, o mesmo da
  // verificação guiada, para que o mesmo PNG nunca entre duas vezes na página.
  const images = cropImageRegistry(document);
  const tree = buildLeanReportTree(view, { mode: 'app', images, highlight: onHighlightIntent !== null, evidenceOnlyMessage });
  root.append(leanTreeToDom(document, tree.header));
  root.append(exportActions(document, view, onExport, tree.data));
  root.append(leanTreeToDom(document, tree.navigation));
  for (const [index, sectionTree] of tree.sections.entries()) {
    const node = leanTreeToDom(document, sectionTree);
    if (index === 3) {
      const reviewForms = document.createElement('details');
      reviewForms.setAttribute('class', 'guided-review');
      reviewForms.setAttribute('data-review-controls-target', '');
      reviewForms.open = true;
      reviewForms.append(element(document, 'summary', 'Verificação guiada: responder às perguntas'));
      node.append(reviewForms);
    }
    if (index === 6) node.append(evidenceGallery(document, view, images));
    root.append(node);
  }
  if (images.count() > 0) root.append(images.node);
  for (const button of root.querySelectorAll('[data-findings-copy]')) {
    button.addEventListener('click', () => copyText(button.getAttribute('data-copy-text') ?? '', button));
  }
  if (onHighlightIntent !== null) installHighlightControls(root, onHighlightIntent);
  return root;
}

export function updateReportHighlightAction({ root, occurrenceId, bindingStatus, activeOccurrenceId } = {}) {
  if (!root || typeof root.querySelectorAll !== 'function' || typeof occurrenceId !== 'string' ||
    !/^[A-Za-z0-9._:-]{1,200}$/u.test(occurrenceId)) return false;
  const controls = root.querySelectorAll('[data-report-highlight-control]');
  const control = [...controls].find(value => value.getAttribute('data-report-highlight-control') === occurrenceId);
  const button = control?.querySelector?.('button');
  if (!button) return false;
  const context = control.getAttribute('data-report-highlight-context') ?? 'ocorrência selecionada';
  try { button.removeAttribute('data-report-highlight'); } catch { /* absent attribute is already safe */ }
  if (activeOccurrenceId === occurrenceId) {
    button.disabled = false;
    button.removeAttribute('aria-disabled');
    button.textContent = 'Limpar destaque';
    button.setAttribute('data-highlight-action', 'clear');
    button.setAttribute('data-report-highlight', 'clear');
    button.setAttribute('aria-label', `Limpar destaque — ${context}`);
    return true;
  }
  if (bindingStatus?.state === 'available') {
    button.disabled = false;
    button.removeAttribute('aria-disabled');
    button.textContent = 'Ver e destacar na página';
    button.setAttribute('data-highlight-action', 'highlight');
    button.setAttribute('data-report-highlight', 'highlight');
    button.setAttribute('aria-label', `Ver e destacar na página — ${context}`);
    return true;
  }
  if (bindingStatus?.state === 'checking') {
    button.disabled = false;
    button.setAttribute('aria-disabled', 'true');
    button.textContent = 'Verificando possibilidade de destaque';
    button.setAttribute('data-highlight-action', 'check');
    button.setAttribute('aria-label', `Verificando possibilidade de destaque — ${context}`);
    return true;
  }
  button.disabled = false;
  button.setAttribute('aria-disabled', 'true');
  button.textContent = 'Destaque ao vivo indisponível; consulte as evidências';
  button.setAttribute('data-highlight-action', 'unavailable');
  button.setAttribute('aria-label', `Destaque ao vivo indisponível; consulte as evidências — ${context}`);
  return true;
}

export { LEAN_SECTION_TITLES as REPORT_SECTION_TITLES_V1 };
