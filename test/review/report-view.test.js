import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { createInstalledCoreRuleInventory } from '../../src/core/rules/core-rule-inventory.js';
import { projectOccurrenceEvidencePreviews } from '../../src/core/report/evidence-treatment.js';
import { enrichAuditForReport } from '../../src/core/report/enrich-audit.js';
import { renderHtmlReport } from '../../src/core/report/html.js';
import { REPORT_VIEW_SCRIPT, REPORT_VIEW_SCRIPT_CSP_HASH } from '../../src/core/report/report-view-script.js';
import { canonicalCoreRuleSummary, canonicalReviewQuestion } from '../../src/core/report/text-policy.js';
import { applyReviewDecisions, createReviewDecision } from '../../src/core/review/decisions.js';
import { buildCompleteReportSummary, buildPanelSummary } from '../../src/panel/panel-summary.js';
import { SAMPLE_AUDIT } from '../../fixtures/audits/sample-audit.js';
import { buildReportView, projectExecutive, projectExports, projectLimitationClauses, renderReportView, REPORT_VIEW_ISSUE_DETAIL_LIMIT, updateReportHighlightAction } from '../../src/review/report-view.js';
import { readerMapPresentation } from '../../src/core/report/reader-map-presentation.js';
import { EXPORT_FORMATS_V1 } from '../../src/export/report-export.js';
import { labelComparisonFixture } from '../report/label-comparison-fixture.js';
import {
  createAnnotationMapFixture, createLegacyAnnotationMapFixture, createPristineMapSource, TEST_PNG,
} from '../report/annotation-map-fixture.js';
import { createKeyboardMapFixture } from '../report/keyboard-map-fixture.js';
import { hashKeyboardMapArtifact } from '../../src/core/keyboard/keyboard-map-artifact.js';
import { REVIEW_MARKS_VERSION } from '../../src/core/review/review-marks.js';

const FULL_PAGE_CAPTURE_OMITTED_MESSAGE = 'A captura integral e o mapa anotado foram omitidos pela política; miniaturas de elementos permaneceram permitidas.';
const FULL_PAGE_CAPTURE_OMITTED_LIMITATION = `FULL_PAGE_CAPTURE_OMITTED: ${FULL_PAGE_CAPTURE_OMITTED_MESSAGE}`;
const ATTACHED_COPY_RELOADED_MESSAGE = 'A auditoria foi executada em uma cópia temporária recarregada da URL da aba escolhida; alterações não salvas e estado mantido apenas em memória na aba original não foram observados.';
const ATTACHED_COPY_EVIDENCE_ONLY_MESSAGE = 'A página foi avaliada em uma cópia temporária já removida. O destaque ao vivo não está disponível; consulte as capturas e os seletores registrados no momento da auditoria.';
const ATTACHED_COPY_RETURN_MESSAGE = 'Retorno e destaque na aba original indisponíveis: a auditoria usou uma cópia temporária e não alterou a aba original.';

function visibleText(html) {
  return html.replace(/<style[^>]*>[\s\S]*?<\/style>|<script[^>]*>[\s\S]*?<\/script>/gu, ' ').replace(/<[^>]*>/gu, ' ')
    .replace(/&amp;/gu, '&').replace(/&lt;/gu, '<').replace(/&gt;/gu, '>').replace(/&quot;/gu, '"').replace(/&#39;/gu, "'").replace(/\s+/gu, ' ');
}

for (const producer of ['1.1.13', 'não disponível']) {
  test(`visible reports preserve recorded producer ${producer} without rewriting evidence`, async () => {
    const { model, summary } = await fixture({ mutateDraft(draft) { draft.versions.extension = producer; } });
    const before = JSON.stringify(model);
    assert.equal(model.versions.extension, producer);
    const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
    const root = renderReportView({ view, document: new Document(), onExport() {} });
    const fact = root.querySelector('[data-report-fact="Versão da extensão que realizou a auditoria"]');
    assert.equal(fact.querySelector('dd').textContent, producer);
    for (const forPrint of [false, true]) {
      const html = renderHtmlReport(model, { reportView: view, forPrint });
      assert.ok(html.includes(`<dt>Versão da extensão que realizou a auditoria</dt><dd>${producer}</dd>`));
    }
    assert.equal(JSON.stringify(model), before);
  });
}

test('o método e as fontes chegam às três saídas em poucas linhas, sem impressões digitais nem notas editoriais', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const surfaces = [['aba', root.querySelector('[data-report-section="7"]').textContent]];
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    const method = html.slice(html.indexOf('id="report-section-7"'));
    surfaces.push([`entregue forPrint=${forPrint}`, visibleText(method.slice(0, method.indexOf('</section>')))]);
  }
  const { viewport } = model.environment;
  const expected = [
    `${model.methodology.coreRuleCount} regras próprias`,
    `${model.methodology.itemCount} itens da ABNT NBR 17225:2025`,
    `Área de visualização observada: ${viewport.width} × ${viewport.height} CSS px; escala ${viewport.deviceScaleFactor}.`,
    'Fontes oficiais',
    ...model.normative.sources.map(source => source.title),
  ];
  for (const [surface, text] of surfaces) {
    const flat = text.replace(/\s+/gu, ' ');
    for (const fragment of expected) assert.ok(flat.includes(fragment), `${surface} deve trazer ${JSON.stringify(fragment)}`);
    for (const source of model.normative.sources.filter(entry => entry.localCopy)) {
      assert.equal(flat.includes(source.localCopy.sha256), false, `${surface} não imprime impressão digital da cópia local`);
    }
    assert.doesNotMatch(flat, /Ledger normativo|Notas de integridade|SHA-256|hash/iu);
    assert.ok(flat.split(' ').length < 220, `${surface}: método e limites cabem em poucas linhas`);
  }
});

test('as perguntas gerais ainda sem resposta viram uma linha com a contagem e onde respondê-las', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  assert.ok(view.checklist.length > 0);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.equal(root.querySelectorAll('[data-checklist-question]').length, 0);
  assert.match(root.querySelector('[data-review-counts]').textContent,
    new RegExp(`${view.checklist.length} perguntas gerais do checklist.*verificação guiada`, 'u'));
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    assert.doesNotMatch(html, /data-checklist-question|data-report-checklist/u);
    assert.match(visibleText(html), new RegExp(`Falta responder: ${view.checklist.length} perguntas gerais do checklist`, 'u'));
  }
});

test('live and exported label comparisons preserve separate recorded pairs without changing the model', async () => {
  const { model, summary } = await labelComparisonFixture();
  const before = JSON.stringify(model);
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const pairs = root.querySelectorAll('[data-report-label-comparison]');
  assert.equal(pairs.length, 2);
  assert.match(pairs[0].textContent, /Texto visível registrado: “Buscar”.*Nome acessível registrado: “Pesquisar”/u);
  assert.match(pairs[1].textContent, /Texto visível registrado: “Salvar <rascunho>”.*Nome acessível registrado: “Enviar & continuar”/u);
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    // A comparação é o próprio achado do item 5.13.7: fica no cartão, na tela, no HTML e no PDF.
    assert.equal((html.match(/data-report-label-comparison=/gu) ?? []).length, 2);
    assert.match(html, /Texto visível registrado: “Salvar &lt;rascunho&gt;”/u);
    assert.doesNotMatch(html, /<rascunho>/u);
  }
  assert.equal(JSON.stringify(model), before);
});

test('a galeria de capturas da tela mostra a data e a hora locais da captura sem inventar horário antigo', async () => {
  const { model, summary } = await fixture({ mutateDraft(draft) {
    draft.evidence[0].metadata.captureReceivedAt = '2026-08-26T14:00:30.000Z';
  } });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const annex = root.querySelector('[data-report-annex]');
  assert.equal(annex.getAttribute('open'), null, 'a galeria começa recolhida');
  assert.ok(annex.textContent.includes('26/08/2026, 10:00:30 (America/Cuiaba, UTC−04:00) (relógio do computador)'));
  assert.match(annex.textContent, /Não registrada para esta captura; vale a data da auditoria\./u);
  assert.doesNotMatch(annex.textContent, /SHA-256|hash|ev-control|ev-full/iu);
});

test('export deletion is an explicit unchecked choice next to export and is reset by a fresh view', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const calls = [];
  const root = renderReportView({ view, document: new Document(), onExport: options => calls.push(options) });
  const checkbox = root.querySelector('input[data-report-delete-after-export]');
  assert.ok(checkbox);
  assert.notEqual(checkbox.checked, true);
  root.querySelector('[data-report-export]').click();
  checkbox.checked = true;
  root.querySelector('[data-report-export]').click();
  // "Baixar todos os formatos" pede os quatro canônicos, na ordem do recibo.
  const allFormats = ['html', 'pdf', 'csv', 'json'];
  assert.deepEqual(calls, [
    { formats: allFormats, deleteAfterCompleteExport: false },
    { formats: allFormats, deleteAfterCompleteExport: true },
  ]);
  const fresh = renderReportView({ view, document: new Document(), onExport() {} });
  assert.notEqual(fresh.querySelector('input[data-report-delete-after-export]').checked, true);
});

test('each format has its own download button with a plain description and its own result region', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const calls = [];
  const root = renderReportView({ view, document: new Document(), onExport: options => calls.push(options) });
  const group = root.querySelector('[data-report-export-formats]');
  assert.equal(group.getAttribute('role'), 'group');
  assert.equal(group.getAttribute('aria-label'), 'Baixar relatório');
  const buttons = [...root.querySelectorAll('button[data-report-export-format]')];
  assert.deepEqual(buttons.map(button => button.getAttribute('data-report-export-format')),
    ['pdf', 'html', 'csv', 'json']);
  assert.deepEqual(buttons.map(button => button.textContent),
    ['Baixar PDF', 'Baixar HTML', 'Baixar planilha (CSV)', 'Baixar dados (JSON)']);
  for (const button of buttons) {
    const format = button.getAttribute('data-report-export-format');
    const [helpId] = button.getAttribute('aria-describedby').split(' ');
    assert.equal(helpId, `export-format-${format}-help`);
    const description = root.querySelector(`[id="${helpId}"]`);
    assert.ok(description, format);
    assert.match(description.textContent, /\.$/u);
    button.click();
  }
  assert.deepEqual(calls, ['pdf', 'html', 'csv', 'json'].map(format => ({ formats: [format] })));
  const results = [...root.querySelectorAll('[data-report-export-result]')];
  assert.deepEqual(results.map(result => result.getAttribute('data-report-export-result')),
    ['pdf', 'html', 'csv', 'json']);
  assert.ok(results.every(result => result.getAttribute('aria-live') === 'polite' && result.getAttribute('role') === null),
    'each card owns one live region without duplicating the report status role');
});

test('formats the report could not prepare stay visible but disabled with the reason, and "all" asks only what exists', async () => {
  const prepared = projectExports({
    report: {
      status: 'partial',
      artifact: {
        status: 'partial', pdfFallback: false, limitations: [],
        formats: [{ format: 'html', status: 'prepared' }, { format: 'json', status: 'prepared' }],
      },
    },
    session: { diagnostics: [{ code: 'REPORT_CSV_UNAVAILABLE', message: 'csv indisponível' }] },
  });
  assert.deepEqual(prepared.availableFormats, ['html', 'json']);
  assert.deepEqual(prepared.formats, EXPORT_FORMATS_V1);
  assert.deepEqual(prepared.unavailable.map(entry => entry.format), ['pdf', 'csv']);
  assert.equal(prepared.unavailable[0].reason, 'O formato PDF não está disponível neste relatório.');
  assert.equal(prepared.unavailable[1].reason, 'O CSV não foi gerado devido a uma limitação técnica local.');
  assert.equal(projectExports({
    report: { status: 'review-ready', artifact: { status: 'pending', formats: [] } },
    session: { diagnostics: [] },
  }).availableFormats.length, 4, 'a pending artifact still expects every format');

  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const calls = [];
  const root = renderReportView({
    view: { ...view, exports: prepared }, document: new Document(), onExport: options => calls.push(options),
  });
  const pdf = root.querySelector('button[data-report-export-format="pdf"]');
  const csv = root.querySelector('button[data-report-export-format="csv"]');
  assert.equal(pdf.disabled, true);
  assert.equal(csv.disabled, true);
  assert.equal(pdf.getAttribute('aria-disabled'), 'true');
  assert.match(root.querySelector('[data-report-export-unavailable="pdf"]').textContent, /não está disponível/u);
  assert.match(csv.getAttribute('aria-describedby'), /export-format-csv-unavailable/u);
  assert.match(root.querySelector('[data-report-export-unavailable="csv"]').textContent,
    /O CSV não foi gerado devido a uma limitação técnica local\./u);
  root.querySelector('button[data-report-export-format="html"]').click();
  root.querySelector('button[data-report-export-format="json"]').click();
  assert.deepEqual(calls, [{ formats: ['html'] }, { formats: ['json'] }]);
  const checkbox = root.querySelector('input[data-report-delete-after-export]');
  assert.equal(checkbox.disabled, true);
  assert.match(root.querySelector('[data-report-delete-after-export]').parentNode.textContent,
    /A exclusão fica disponível quando os quatro formatos podem ser baixados/u);
  root.querySelector('[data-report-export]').click();
  assert.deepEqual(calls.at(-1), { formats: ['html', 'json'], deleteAfterCompleteExport: false });
});

test('o HTML entregue tem o script fixo e só recolhe o que é secundário; a versão de impressão não tem script nem recolhidos', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const html = renderHtmlReport(model, { reportView: view });
  assert.ok(html.includes(`<script>${REPORT_VIEW_SCRIPT}</script>`));
  assert.ok(html.includes(`script-src '${REPORT_VIEW_SCRIPT_CSP_HASH}'`));
  assert.doesNotMatch(html, /data-report-filter|data-report-print-summary|<meter\b/u);
  assert.match(html, /<details class="more screen-only" data-report-matrix="" data-screen-only="">/u);
  // Tudo o que fica recolhido no HTML é secundário e sai do PDF.
  for (const match of html.matchAll(/<details\b[^>]*>/gu)) assert.match(match[0], /data-screen-only/u);
  const print = renderHtmlReport(model, { reportView: view, forPrint: true });
  assert.doesNotMatch(print, /<script\b|script-src/u);
  assert.doesNotMatch(print, /<details\b|<button\b/u, 'o essencial não fica recolhido e o PDF não tem botões');
  assert.equal((print.match(/data-report-item-card=/gu) ?? []).length, (html.match(/data-report-item-card=/gu) ?? []).length);
  assert.equal(print.includes(view.modelHash), false);
  assert.equal(html.includes(view.modelHash), false);
});

test('nenhuma saída repete o dossiê técnico por ocorrência: motor, regra, versão e IDs ficam no JSON', async () => {
  const { model, summary } = await fixture({ mutateDraft: withElementFrame });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const surfaces = [['aba', root.textContent]];
  for (const forPrint of [false, true]) surfaces.push([`forPrint=${forPrint}`, visibleText(renderHtmlReport(model, { reportView: view, forPrint }))]);
  for (const [surface, text] of surfaces) {
    assert.doesNotMatch(text, /ID da ocorrência|ID da evidência|Proveniência|Motor |Regra |detalhes técnicos|occ-focus|ev-control|ev-full/u, surface);
    assert.doesNotMatch(text, /Exemplo hipotético|Registre a conclusão, a evidência/u, `${surface}: sem passos longos de revisão`);
    assert.equal((text.match(/não é certificação de conformidade/gu) ?? []).length, 1, `${surface}: uma ressalva só`);
  }
  for (const forPrint of [false, true]) {
    assert.doesNotMatch(renderHtmlReport(model, { reportView: view, forPrint }), /data-report-occurrence-technical|data-report-technical/u);
  }
});

test('o resumo desenha a barra dos requisitos em proporção e a matriz completa fica recolhida, sem perder linhas', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const board = view.findingsBoard.scoreboard;
  const bar = root.querySelector('[data-requirements-bar]');
  const widths = bar.querySelectorAll('rect').map(rect => Number(rect.getAttribute('width')));
  const counts = [board.notMet, board.met, board.notApplicable, board.pending].filter(count => count > 0);
  assert.equal(widths.length, counts.length);
  widths.forEach((width, index) => assert.ok(Math.abs(width - 1000 * counts[index] / board.requirements) < 0.2));
  assert.match(bar.querySelector('svg').getAttribute('aria-label'), new RegExp(`Dos ${board.requirements} requisitos da norma`, 'u'));
  assert.deepEqual(bar.querySelectorAll('[data-findings-tone]').map(item => item.getAttribute('data-findings-tone')),
    ['failed', 'passed', 'inapplicable', 'pending']);
  const matrix = root.querySelector('details[data-report-matrix]');
  assert.equal(matrix.getAttribute('open'), null);
  assert.equal(matrix.querySelector('tbody').querySelectorAll('tr').length, 146);
  assert.equal(root.querySelector('details[data-report-annex]').getAttribute('open'), null);
  const html = renderHtmlReport(model, { reportView: view });
  assert.equal((html.match(/class="bar-segment /gu) ?? []).length, counts.length);
  assert.doesNotMatch(html, /style="/u);
});

test('a impressão da tela não abre tudo: o relatório não instala ouvintes de impressão e marca o secundário como só de tela', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const document = new Document();
  const listeners = new Map();
  document.defaultView = {
    addEventListener(type, listener) { const set = listeners.get(type) ?? new Set(); set.add(listener); listeners.set(type, set); },
    removeEventListener(type, listener) { listeners.get(type)?.delete(listener); },
  };
  const root = renderReportView({ view, document, onExport() {} });
  assert.equal(listeners.size, 0);
  for (const detail of root.querySelectorAll('details').filter(node => node.getAttribute('data-review-controls-target') === null)) {
    assert.equal(detail.getAttribute('data-screen-only'), '', 'só o secundário fica recolhido, e ele não vai para a impressão');
  }
});

test('a tela não tem mais “Imprimir resumo” nem mostra identificadores internos; montar a tela não exporta nada', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 3, modelHash: model.integrity.canonicalModelHash });
  let exports = 0;
  const root = renderReportView({ view, document: new Document(), onExport() { exports++; } });
  assert.equal(root.querySelector('[data-report-print-summary]'), null, 'o PDF baixado substitui a impressão do resumo');
  assert.equal(root.textContent.includes(model.auditId), false);
  assert.equal(root.textContent.includes(view.modelHash), false);
  assert.doesNotMatch(root.textContent, /Revisão do modelo|Integridade:/u);
  assert.equal(exports, 0);
});

test('cada PNG entra uma vez no HTML entregue e cada exemplo é desenhado uma vez, com o contorno do resultado', async () => {
  const { model, summary } = await fixture({ mutateDraft: withElementFrame });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    for (const evidence of view.technicalEvidence.filter(value => value.dataUrl)) {
      assert.ok((html.split(evidence.dataUrl).length - 1) <= 1, `${evidence.evidenceId} entra no máximo uma vez`);
    }
    assert.match(html, /data-evidence-highlight="failed"/u);
    const card = html.slice(html.indexOf('data-report-item-card="5.1.1"')).split('</article>')[0];
    assert.equal((card.match(/data-report-example=/gu) ?? []).length, 1);
    assert.match(card, /<use href="#report-image-\d+"/u);
  }
});

test('os quatro indicadores mostram as contagens com ícone e rótulo, sem virar filtro', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const metrics = root.querySelectorAll('[data-report-metric]');
  assert.deepEqual(metrics.map(metric => metric.tagName), ['DIV', 'DIV', 'DIV', 'DIV']);
  assert.deepEqual(metrics.map(metric => [metric.getAttribute('data-report-metric'), metric.querySelector('strong').textContent]), [
    ['failed', String(view.executive.counts.errors.checkKeys)],
    ['alerts', String(view.executive.counts.alerts.checkKeys)],
    ['humanReview', String(view.executive.counts.humanReview.checkKeys)],
    ['passed', String(view.executive.counts.positive.checkKeys)],
  ]);
  // O estado nunca depende só da cor: cada indicador tem forma (ícone) e rótulo em texto.
  // ✕ e ✓ são desenhados em SVG (o axe não mede contraste de caractere de símbolo); ! e ? continuam texto.
  const icons = metrics.map(metric => metric.querySelector('[aria-hidden="true"]'));
  assert.deepEqual(icons.map(icon => icon.getAttribute('data-symbol')), ['✕', '!', '?', '✓']);
  assert.deepEqual(icons.map(icon => icon.textContent), ['', '!', '?', '']);
  for (const icon of [icons[0], icons[3]]) {
    assert.equal(icon.querySelector('path')?.getAttribute('stroke'), 'currentColor');
  }
  // O número da prioridade é elemento de verdade, não ::before sobreposto ao cartão.
  const ranks = root.querySelectorAll('[data-report-priority]').map(item => item.querySelector('[aria-hidden="true"]'));
  assert.ok(ranks.length > 0);
  assert.deepEqual(ranks.map(rank => rank.textContent), ranks.map((_, index) => String(index + 1)));
  assert.ok(ranks.every(rank => rank.getAttribute('aria-hidden') === 'true'));
  assert.equal(root.querySelector('[data-report-filter]'), null);
  assert.equal((renderHtmlReport(model, { reportView: view }).match(/data-report-item-card=/gu) ?? []).length,
    root.querySelectorAll('[data-report-item-card]').length);
});

test('cada cartão mostra direto o que foi encontrado, quem é afetado e como corrigir, sem recolher o essencial', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  assert.equal(card.tagName, 'ARTICLE');
  assert.equal(card.querySelectorAll('details').length, 0);
  assert.deepEqual(card.querySelector('dl').querySelectorAll('dt').map(node => node.textContent),
    ['O que foi encontrado', 'Quem é afetado', 'Como corrigir']);
  assert.match(card.textContent, /Pessoas que usam apenas teclado/u);
  assert.match(root.querySelector('[data-report-coverage]').textContent, /Cobertura automática: .* testes do motor próprio/u);
  const html = renderHtmlReport(model, { reportView: view, forPrint: true });
  assert.match(html, /<dt>O que foi encontrado<\/dt>/u);
});

test('um cartão por item da norma: verificações do mesmo item se juntam e nenhuma ocorrência é contada duas vezes', async () => {
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash }));
  const base = view.issues.failed[0];
  const second = structuredClone(base);
  second.checkKey = `${base.checkKey}-segunda`;
  second.abntItemIds = ['5.1.1', '5.2.1'];
  second.occurrences = [
    { ...base.occurrences[0] },
    { ...base.occurrences[0], occurrenceId: 'occ-second-item', itemId: '5.2.1' },
  ];
  second.occurrenceIds = second.occurrences.map(value => value.occurrenceId);
  view.issues.failed.push(second);
  deepFreeze(view);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const cards = root.querySelectorAll('[data-report-item-card]');
  assert.equal(new Set(cards.map(card => `${card.getAttribute('data-report-item-card')}|${card.getAttribute('data-result')}`)).size, cards.length);
  const focus = root.querySelector('[data-report-item-card="5.1.1"]');
  assert.match(focus.textContent, /1 elemento/u, 'a mesma ocorrência em duas verificações conta uma vez');
  assert.ok(root.querySelector('[data-report-item-card="5.2.1"]'));
  const anchors = cards.filter(card => card.getAttribute('id')).map(card => card.getAttribute('id'));
  assert.equal(new Set(anchors).size, anchors.length);
  const html = renderHtmlReport(model, { reportView: view });
  assert.equal((html.match(/data-report-item-card="5\.1\.1"/gu) ?? []).length, 1);
});

test('a shared check explains the outcome of each item independently', async () => {
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash }));
  const issue = view.issues.failed[0];
  const first = { ...issue.occurrences[0], itemId: '5.1.1', outcome: 'failed', justification: 'Foco não visível.' };
  const second = { ...first, occurrenceId: 'occ-shared-pending', itemId: '5.2.1', outcome: 'cantTell', classification: 'recommendation', legalReference: null, decision: null, justification: 'Imagem aguardando classificação.' };
  issue.abntItemIds = ['5.1.1', '5.2.1']; issue.occurrences = [first, second];
  issue.occurrenceIds = [first.occurrenceId, second.occurrenceId];
  view.issues = { failed: [issue], alerts: [], humanReview: [], passed: [] };
  deepFreeze(view);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const pending = root.querySelector('[data-report-item-card="5.2.1"]');
  assert.equal(pending.getAttribute('data-result'), 'humanReview');
  assert.match(pending.textContent, /A confirmar/u);
  assert.match(pending.textContent, /Pergunta a responder: .*Texto alternativo/u);
  assert.match(pending.textContent, /Imagem aguardando classificação/u);
  assert.doesNotMatch(pending.textContent, /Foco não visível|Não conformidade/u);
  const failed = root.querySelector('[data-report-item-card="5.1.1"]');
  assert.equal(failed.getAttribute('data-result'), 'failed');
  assert.doesNotMatch(failed.textContent, /Imagem aguardando classificação/u);
  const html = renderHtmlReport(model, { reportView: view });
  const pendingHtml = html.slice(html.indexOf('data-report-item-card="5.2.1"')).split('</article>')[0];
  assert.match(pendingHtml, /Imagem aguardando classificação/u);
  assert.doesNotMatch(pendingHtml, /Não conformidade|Foco não visível/u);
});

test('o relatório enxuto não tem painel de filtros: todos os cartões ficam visíveis, na ordem da norma', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.equal(root.querySelectorAll('[data-report-filter]').length, 0);
  assert.equal(root.querySelectorAll('[data-report-item-card]').some(card => card.hidden), false);
});

test('passed and failed items of a shared check own their highlight controls in either order', async () => {
  const { model, summary } = await fixture();
  for (const itemOrder of [['5.1.1', '5.2.1'], ['5.2.1', '5.1.1']]) {
    const view = structuredClone(buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash }));
    const issue = view.issues.failed[0];
    const failure = { ...issue.occurrences[0], itemId: '5.2.1', outcome: 'failed', occurrenceId: 'occ-failure-second' };
    const passed = { ...failure, itemId: '5.1.1', outcome: 'passed', legalReference: null, occurrenceId: 'occ-passed-first' };
    issue.abntItemIds = itemOrder; issue.occurrences = [passed, failure];
    issue.occurrenceIds = [passed.occurrenceId, failure.occurrenceId];
    view.issues = { failed: [issue], alerts: [], humanReview: [], passed: [] };
    const root = renderReportView({ view, document: new Document(), onExport() {}, onHighlightIntent() {} });
    const failedCard = root.querySelector('[data-report-item-card="5.2.1"]');
    const passedLine = root.querySelector('[data-report-item-card="5.1.1"]');
    assert.ok(failedCard.querySelector('[data-report-highlight-control="occ-failure-second"]'));
    assert.equal(failedCard.getAttribute('data-result'), 'failed');
    assert.equal(passedLine.getAttribute('data-result'), 'passed');
    assert.equal(passedLine.tagName, 'LI', 'resultado positivo é uma linha, sem cartão');
    assert.equal(passedLine.querySelectorAll('[data-report-highlight-control]').length, 0);
    assert.equal(root.querySelectorAll('[data-report-highlight-control="occ-passed-first"]').length, 0);
  }
});

test('o item com falha de requisito traz UM texto para citação; prioridades apontam para o cartão', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const failedItem = view.issues.failed[0].abntItemIds[0];
  const card = root.querySelector(`[data-report-item-card="${failedItem}"]`);
  assert.equal(card.querySelectorAll('[data-findings-citation]').length, 1);
  assert.match(card.querySelector('[data-findings-citation]').textContent, new RegExp(`item ${failedItem.replaceAll('.', '\\.')} .*da ABNT NBR 17225:2025`, 'u'));
  const priority = root.querySelector(`[data-report-priority="${failedItem}"]`);
  assert.equal(priority.querySelector('a').getAttribute('href'), `#${card.getAttribute('id')}`);
  const html = renderHtmlReport(model, { reportView: view, forPrint: true });
  assert.equal((html.match(/data-findings-citation=""/gu) ?? []).length, 1);
  assert.doesNotMatch(html, /Base consumerista padronizada/u);
});

class Element {
  constructor(tagName, document) {
    this.tagName = tagName.toUpperCase(); this.ownerDocument = document; this.children = [];
    this.attributes = new Map(); this.dataset = {}; this.listeners = new Map(); this.hidden = false;
    this._text = ''; this.parentNode = null;
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  append(...children) { for (const child of children) { child.parentNode = this; this.children.push(child); } }
  replaceChildren(...children) { this.children = []; this._text = ''; this.append(...children); }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/gu, (_all, letter) => letter.toUpperCase())] = String(value);
  }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(type, listener) { const values = this.listeners.get(type) ?? []; values.push(listener); this.listeners.set(type, values); }
  click() { for (const listener of this.listeners.get('click') ?? []) listener({ currentTarget: this }); }
  querySelectorAll(selector) {
    const output = [];
    const visit = node => { for (const child of node.children) { if (matches(child, selector)) output.push(child); visit(child); } };
    visit(this); return output;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

class Document {
  createElement(tag) { return new Element(tag, this); }
  createElementNS(_namespace, tag) { return new Element(tag, this); }
}

function matches(node, selector) {
  const tag = selector.match(/^[a-z][a-z0-9-]*/iu)?.[0];
  if (tag && node.tagName !== tag.toUpperCase()) return false;
  for (const match of selector.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/gu)) {
    const value = node.getAttribute(match[1]);
    if (value === null || (match[2] !== undefined && value !== match[2])) return false;
  }
  return true;
}

// O quadro do elemento vem da captura (`metadata`), nunca do tamanho do PNG decodificado. A amostra
// antiga não traz esse quadro, então os testes que verificam a marcação o injetam explicitamente; os
// que verificam a ausência de quadro usam a amostra como está.
const ELEMENT_FRAME_METADATA = Object.freeze({
  width: 128,
  height: 88,
  highlightBox: { x: 24, y: 12, width: 80, height: 40, coordinateSpace: 'capture-css-px' },
});

function withElementFrame(draft) {
  draft.evidence.find(evidence => evidence.kind === 'element').metadata = structuredClone(ELEMENT_FRAME_METADATA);
  return draft;
}

async function fixture({ mutateDraft } = {}) {
  const inventory = await createInstalledCoreRuleInventory();
  const draft = structuredClone(SAMPLE_AUDIT);
  const prepared = mutateDraft?.(draft) ?? draft;
  prepared.integrity.canonicalModelHash = 'pending';
  prepared.integrity.evidenceManifestHash = 'pending';
  const model = await enrichAuditForReport(prepared, {
    now: () => '2026-08-29T12:00:00.000Z', timezone: 'America/Cuiaba',
    manifestVersion: '1.0.1', rulesVersion: inventory.rulesVersion, browserVersion: 'Chrome/151.0.0.0',
  });
  const checkpoint = {
    version: 1, auditId: model.auditId,
    pages: model.pages.map(page => ({
      pageId: page.pageId, attempted: page.attempted,
      startedAt: page.attempted ? page.timestamps.startedAt : null,
      rulesVersion: inventory.rulesVersion, inventoryVersion: inventory.inventoryVersion,
      inventoryHash: inventory.sha256, outcomes: [
        { ruleId: 'focus-fully-visible', outcome: 'passed' },
        { ruleId: 'keyboard-focus-trap', outcome: 'untested' },
      ],
    })),
  };
  const summary = await buildPanelSummary({ model, executionCheckpoint: checkpoint, inventory });
  return { model, summary, checkpoint, inventory };
}

function expandManualReviewOccurrences(draft, count) {
  for (const ruleId of ['focus-visible', 'focus-order']) {
    const rule = draft.ruleResults.find(value => value.ruleId === ruleId);
    rule.outcome = 'inapplicable';
    rule.targets = [];
    rule.summary = canonicalCoreRuleSummary(ruleId, 'inapplicable');
    rule.limitations = [];
    for (const itemId of rule.nbrItems) {
      draft.itemResults.find(value => value.id === itemId).outcome = 'inapplicable';
    }
  }
  const source = SAMPLE_AUDIT.occurrences.find(value => value.source.engine === 'audita-manual-review');
  const review = SAMPLE_AUDIT.manualReview.find(value => value.occurrenceId === source.occurrenceId);
  draft.occurrences = Array.from({ length: count }, (_value, index) => ({
    ...structuredClone(source), occurrenceId: `occ-report-complete-${String(index).padStart(3, '0')}`,
  }));
  draft.manualReview = draft.occurrences.map(occurrence => ({
    ...structuredClone(review), occurrenceId: occurrence.occurrenceId,
  }));
  draft.reviewDecisions = [];
}

async function readerMapFixture(status = 'complete', preview = 'Salvar & continuar <agora>, botão') {
  const map = await createAnnotationMapFixture({ status, preview });
  return fixture({ mutateDraft(draft) {
    draft.evidence[0] = createPristineMapSource();
    draft.evidence.push(map);
    if (status === 'partial') {
      const diagnostic = {
        code: 'ANNOTATION_MAP_PARTIAL', message: 'O mapa visual foi gerado com cobertura parcial e limitações explícitas.',
        at: draft.pages[0].timestamps.endedAt, recoverable: true,
      };
      draft.pages[0].diagnostics.push(diagnostic);
      draft.session.diagnostics.push({ ...diagnostic });
    }
    return draft;
  } });
}

test('a ficha da galeria mostra elemento, seletor curto e data, sem URL de mídia nem IDs internos', async () => {
  const { model, summary } = await fixture({ mutateDraft(draft) {
    draft.evidence.find(item => item.evidenceId === 'ev-control').mediaUrl = 'https://media.test/a&b';
  } });
  const before = JSON.stringify(model);
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-report-evidence="ev-control"]');
  assert.deepEqual(card.querySelector('dl').querySelectorAll('dt').map(node => node.textContent),
    ['Elemento', 'Seletor', 'Data e hora da captura']);
  assert.match(card.querySelector('h4').textContent, /^Captura \d+ — /u);
  assert.doesNotMatch(card.textContent, /media\.test|ev-control|URL da mídia|SHA|hash/iu);
  const html = renderHtmlReport(model, { reportView: view });
  assert.doesNotMatch(html, /media\.test/u);
  assert.equal(JSON.stringify(model), before);
});

test('the interactive reader map displays the derived PNG, the counts and the full list only on screen', async () => {
  const { model, summary } = await readerMapFixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const before = JSON.stringify(model);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-announcement-map-page="page-1"]');
  assert.ok(card, 'the reader map must render as a page-level visual, not just an artifact ID');
  assert.equal(card.querySelector('h3').textContent, 'Mapa de leitura — Página 1');
  assert.equal(card.getAttribute('data-map-status'), 'complete');
  assert.equal(card.getAttribute('data-map-format'), 'reading-codes');
  const image = card.querySelector('img[data-map-segment-image]');
  assert.equal(image?.getAttribute('src'), TEST_PNG);
  assert.match(image?.getAttribute('alt') ?? '', /Segmento 1 de 1: códigos L1/u);
  assert.match(card.textContent, /1 elemento marcado/u);
  const full = card.querySelector('details[data-screen-only]');
  assert.equal(full.getAttribute('open'), null);
  const entry = full.querySelector('li[data-map-marker="1"]');
  assert.ok(entry.textContent.includes('L1 Salvar & continuar <agora>, botão'));
  assert.doesNotMatch(card.textContent, /Hash|SHA/iu);
  assert.equal(card.querySelectorAll('script').length, 0);
  assert.equal(JSON.stringify(model), before, 'presenting the map must not change original evidence or normative identity');
});

test('mapa guardado antes dos códigos de leitura continua mostrando as imagens com que foi gerado', async () => {
  const legacyMap = await createLegacyAnnotationMapFixture();
  const { model, summary } = await fixture({ mutateDraft(draft) {
    draft.evidence[0] = createPristineMapSource();
    draft.evidence.push(legacyMap);
    return draft;
  } });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-announcement-map-page="page-1"]');
  assert.equal(card?.getAttribute('data-map-format'), 'numbered-preview');
  // Legenda raster guardada: o trecho de imagem e a continuação seguem desenhando os dois PNGs.
  assert.equal(card.querySelectorAll('img[data-map-segment-image]').length, 2);
  assert.ok(card.querySelector('li[data-map-marker="1"]'));
  const html = renderHtmlReport(model, { reportView: view });
  assert.match(html, /continuação da legenda/iu);
});

test('the exported ReportView includes map pixels in HTML and PDF and the escaped full legend only in the HTML', async () => {
  const preview = `Salvar & continuar <agora>, botão ${'descrição completa '.repeat(100)}`.trim();
  const { model, summary } = await readerMapFixture('partial', preview);
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const html = renderHtmlReport(model, { reportView: view });
  assert.match(html, /<h2 id="report-heading-5">Mapas de leitura e de teclado<\/h2>/u);
  assert.match(html, /data-announcement-map-page="page-1"/u);
  assert.match(html, /data-map-status="partial"/u);
  assert.match(html, /data-map-segment-image/u);
  assert.match(html, /<figcaption>Segmento 1 de 1: códigos L1\.<\/figcaption>/u);
  assert.ok(html.includes(TEST_PNG));
  assert.ok(html.includes(preview.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')));
  assert.equal(html.includes(view.readerMaps[0].hash), false);
  assert.doesNotMatch(html, /<agora>/u);
  const print = renderHtmlReport(model, { reportView: view, forPrint: true });
  assert.ok(print.includes(TEST_PNG));
  assert.doesNotMatch(print, /data-map-marker=/u, 'a lista completa do mapa fica fora do PDF');
});

test('the interactive and exported map legends expose bidi controls without changing the source evidence', async () => {
  const preview = 'Salvar \u202Etexto\u202C, botão';
  const { model, summary } = await readerMapFixture('complete', preview);
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const before = JSON.stringify(model);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const legend = root.querySelector('li[data-map-marker="1"]');
  assert.ok(legend.textContent.includes('Salvar ⟦U+202E⟧texto⟦U+202C⟧, botão'));
  assert.doesNotMatch(legend.textContent, /[\u202E\u202C]/u);
  const html = renderHtmlReport(model, { reportView: view });
  assert.ok(html.includes('Salvar ⟦U+202E⟧texto⟦U+202C⟧, botão'));
  assert.equal(view.readerMaps[0].legend[0].announcementPreview, preview);
  assert.equal(JSON.stringify(model), before);
});

async function keyboardMapFixture(status = 'complete') {
  const map = await createKeyboardMapFixture({ status });
  return fixture({ mutateDraft(draft) {
    draft.evidence[0] = createPristineMapSource();
    draft.evidence.push(map);
    if (status === 'partial') {
      const diagnostic = {
        code: 'KEYBOARD_MAP_PARTIAL', message: 'O mapa do teclado foi gerado com cobertura parcial e limitações explícitas.',
        at: draft.pages[0].timestamps.endedAt, recoverable: true,
      };
      draft.pages[0].diagnostics.push(diagnostic);
      draft.session.diagnostics.push({ ...diagnostic });
    }
    return draft;
  } });
}

test('the keyboard map section shows the image, the counts and the problems, with the full Tab list on screen only', async () => {
  const { model, summary } = await keyboardMapFixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const before = JSON.stringify(model);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-keyboard-map-page="page-1"]');
  assert.ok(card, 'the keyboard map must render as a page visual, not just an artifact ID');
  assert.equal(card.getAttribute('data-map-status'), 'complete');
  assert.ok(card.textContent.includes('1 lugar onde o Tab para; 0 itens que parecem clicáveis e o Tab não alcança.'));
  const image = card.querySelector('img[data-map-segment-image]');
  assert.equal(image?.getAttribute('src'), TEST_PNG);
  assert.match(image?.getAttribute('alt') ?? '', /Trecho 1 de 1/u);
  assert.match(card.querySelector('[data-map-problems="keyboard"]').textContent, /Nenhum encontrado/u);
  const stop = card.querySelector('li[data-keyboard-map-stop="1"]');
  assert.equal(stop?.getAttribute('value'), '1');
  assert.ok(stop.textContent.includes('Consultar, botão — botão'));
  assert.doesNotMatch(card.textContent, /Hash|SHA/iu);
  assert.equal(JSON.stringify(model), before, 'presenting the keyboard map must not change original evidence');
});

test('the exported report carries the keyboard map pixels and counts in both render paths', async () => {
  const { model, summary } = await keyboardMapFixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const html = renderHtmlReport(model, { reportView: view });
  for (const marker of ['data-keyboard-map-page="page-1"', 'data-map-segment-image', 'data-keyboard-map-stop="1"']) {
    assert.ok(html.includes(marker), `the delivered report must keep ${marker}`);
  }
  assert.ok(html.includes(TEST_PNG));
  assert.equal(html.includes(view.keyboardMaps[0].derivation.sourceHash), false);
  const print = renderHtmlReport(model, { reportView: view, forPrint: true });
  assert.ok(print.includes(TEST_PNG));
  assert.ok(print.includes('1 lugar onde o Tab para; 0 itens que parecem clicáveis e o Tab não alcança.'));

  // A rota estática (sem ReportView) preserva a mesma âncora e a mesma legenda.
  const legacy = renderHtmlReport(model);
  assert.ok(legacy.includes('id="mapa-teclado"'));
  assert.ok(legacy.includes('href="#mapa-teclado"'));
  assert.ok(legacy.includes('Cada caixa azul numerada é um lugar onde a tecla Tab para'));
  assert.ok(legacy.includes('1 lugar onde o Tab para; 0 itens que parecem clicáveis e o Tab não alcança.'));
  assert.ok(legacy.includes('data-keyboard-map-stop="1"'));
});

/**
 * Auditoria com o mapa do teclado e a resposta humana do item 5.1.13 apontando um item sem caixa e uma
 * área desenhada: é o que a tela do relatório, o HTML entregue e a impressão precisam mostrar.
 */
async function marksFixture() {
  const map = await createKeyboardMapFixture();
  map.suspects = [{
    number: 1, nodeId: 'n-card', tag: 'div', role: '', reason: 'cursor-pointer', ruleId: null,
    name: 'Consumidor', nameSource: 'contents', nameStatus: 'projected',
    bounds: { x: 0, y: 0, width: 1, height: 1 }, segmentIndex: 1,
  }];
  map.counts.suspects = 1;
  map.hash = await hashKeyboardMapArtifact(map);
  return fixture({ mutateDraft(draft) {
    draft.evidence[0] = createPristineMapSource();
    draft.evidence.push(map);
    const review = structuredClone(draft.occurrences.find(value => value.occurrenceId === 'occ-cross-page'));
    const item = draft.itemResults.find(value => value.id === '5.1.13');
    draft.occurrences.push(Object.assign(review, {
      occurrenceId: 'occ-keyboard-513', itemId: '5.1.13', nbrItemRef: '5.1.13',
      source: { ...review.source, ruleId: 'manual:5.1.13' }, classification: item.classification,
      justification: item.humanReason,
    }));
    draft.manualReview.push({
      occurrenceId: 'occ-keyboard-513', itemId: '5.1.13', ruleId: null, mode: 'manual', status: 'unanswered',
      question: canonicalReviewQuestion(item), reason: item.humanReason,
    });
    const decided = applyReviewDecisions(draft, [createReviewDecision({
      auditId: draft.auditId, itemId: '5.1.13', occurrenceId: 'occ-keyboard-513', answer: 'não conforme',
      evaluator: 'Pessoa revisora', decidedAt: '2026-08-27T12:00:00.000Z', mode: 'manual',
      note: 'Os cartões de serviço abrem menus só quando o mouse passa por cima.',
      marks: { version: REVIEW_MARKS_VERSION, suspects: [1], areas: [{ x: 0, y: 0, width: 1, height: 1 }] },
    })]);
    // O modelo que a decisão devolve vem congelado; a fixture ainda precisa ajustar os hashes
    // pendentes, então o efeito da revisão volta para o rascunho mutável.
    draft.itemResults = structuredClone(decided.itemResults);
    draft.manualReview = structuredClone(decided.manualReview);
    draft.reviewDecisions = structuredClone(decided.reviewDecisions);
    return draft;
  } });
}

test('the review marks appear on screen and in the delivered and printed report as a crop of the saved image', async () => {
  const { model, summary } = await marksFixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const before = JSON.stringify(model);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const block = root.querySelector('[data-review-marks]');
  assert.ok(block, 'o apontamento do mapa precisa aparecer na tela do relatório');
  assert.ok(root.textContent.includes('Apontamento no mapa do teclado: Itens apontados: Consumidor. Áreas marcadas no mapa do teclado: 1.'));
  assert.ok(block.textContent.includes('Área 1 marcada na revisão guiada'));
  const svg = block.querySelector('svg[data-marks-crop="1"]');
  assert.equal(svg?.getAttribute('class'), 'marks-crop');
  assert.match(svg.getAttribute('viewBox'), /^-?\d+ -?\d+ \d+ \d+$/u);
  const image = svg.querySelector('image');
  assert.equal(image?.getAttribute('href'), TEST_PNG, 'o recorte reaproveita a imagem já guardada');
  const outline = svg.querySelector('rect');
  assert.equal(outline?.getAttribute('class'), 'marks-area-outline');
  assert.equal(outline.getAttribute('x'), '0');
  assert.equal(outline.getAttribute('width'), '1');
  assert.equal(svg.getAttribute('style'), null, 'o desenho não usa estilo embutido');

  for (const html of [renderHtmlReport(model, { reportView: view }), renderHtmlReport(model, { reportView: view, forPrint: true })]) {
    assert.match(html, /Itens apontados: Consumidor\. Áreas marcadas no mapa do teclado: 1\./u);
    assert.match(html, /<svg class="marks-crop"[^>]*data-marks-crop="1"[^>]*><image[^>]+href="data:image\/png/u);
    assert.match(html, /<rect class="marks-area-outline"/u);
    assert.ok(html.includes(TEST_PNG));
    assert.doesNotMatch(html, /<svg[^>]*data-marks-crop[^>]* style=/u);
  }
  assert.equal(JSON.stringify(model), before, 'apresentar o apontamento não pode mudar a auditoria');
});

test('keyboard map absence and partial coverage are explicit without inventing boxes or approval', async () => {
  const absent = await fixture();
  const absentView = buildReportView({
    model: absent.model, summary: absent.summary, modelRevision: 1, modelHash: absent.model.integrity.canonicalModelHash,
  });
  const absentRoot = renderReportView({ view: absentView, document: new Document(), onExport() {} });
  const absentCard = absentRoot.querySelector('[data-keyboard-map-page="page-1"]');
  assert.equal(absentCard?.getAttribute('data-map-status'), 'absent');
  assert.equal(absentCard.querySelectorAll('img').length, 0);
  assert.match(absentCard.textContent, /Mapa do teclado não coletado/u);
  assert.equal(absentView.keyboardMaps.length, 0);

  const partial = await keyboardMapFixture('partial');
  const view = buildReportView({
    model: partial.model, summary: partial.summary, modelRevision: 1, modelHash: partial.model.integrity.canonicalModelHash,
  });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-keyboard-map-page="page-1"]');
  assert.equal(card.getAttribute('data-map-status'), 'partial');
  assert.match(card.textContent, /cobertura parcial/u);
  assert.ok(renderHtmlReport(partial.model, { reportView: view }).includes('data-map-status="partial"'));
});

test('reader map absence and empty selection are explicit without inventing an image or conformity', async () => {
  for (const [setup, status] of [[fixture, 'absent'], [() => readerMapFixture('empty'), 'empty']]) {
    const { model, summary } = await setup();
    const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
    const root = renderReportView({ view, document: new Document(), onExport() {} });
    const card = root.querySelector('[data-announcement-map-page="page-1"]');
    assert.equal(card?.getAttribute('data-map-status'), status);
    assert.equal(card.querySelectorAll('img').length, 0);
    assert.match(card.textContent, status === 'absent' ? /Mapa não coletado/u : /não significa conformidade/u);
    const html = renderHtmlReport(model, { reportView: view });
    assert.ok(html.includes(`data-map-status="${status}"`));
  }
});

test('executive projection preserves canonical page order for two-digit map page ordinals', async () => {
  const { model, summary } = await fixture();
  const orderedPages = Array.from({ length: 12 }, (_, index) => ({
    ...model.pages[0], pageId: `page-${index + 1}`,
    finalUrl: `https://example.test/page-${index + 1}`,
  }));
  const projected = projectExecutive({ ...model, pages: orderedPages }, summary);
  assert.deepEqual(projected.pages.map(page => page.pageId), [
    'page-1', 'page-2', 'page-3', 'page-4', 'page-5', 'page-6',
    'page-7', 'page-8', 'page-9', 'page-10', 'page-11', 'page-12',
  ]);
  const cards = readerMapPresentation(projected.pages, []);
  assert.equal(cards[1].title, 'Página 2 — page-2');
  assert.equal(cards[9].title, 'Página 10 — page-10');
  assert.equal(orderedPages[1].pageId, 'page-2');
});

function retainElementEvidenceWithoutFullPage(draft) {
  const diagnostic = {
    code: 'FULL_PAGE_CAPTURE_OMITTED', message: FULL_PAGE_CAPTURE_OMITTED_MESSAGE,
    at: '2026-08-26T14:00:30.000Z', recoverable: true,
  };
  draft.evidence = draft.evidence.filter(artifact => artifact.kind === 'element').map(artifact => {
    const retained = { ...artifact };
    delete retained.fullPageEvidenceId;
    return retained;
  });
  const retainedEvidenceIds = new Set(draft.evidence.map(artifact => artifact.evidenceId));
  for (const occurrence of draft.occurrences) {
    occurrence.evidenceRefs = occurrence.evidenceRefs.filter(id => retainedEvidenceIds.has(id));
    occurrence.evidenceIds = occurrence.evidenceIds.filter(id => retainedEvidenceIds.has(id));
  }
  draft.evidenceStateCount = 0;
  draft.reproducibility.capturedStateCount = 0;
  draft.pages[0].status = 'complete';
  draft.pages[0].diagnostics = [structuredClone(diagnostic)];
  draft.session = { status: 'complete', partial: false, diagnostics: [diagnostic] };
  draft.limitations = [
    'O relatório cobre somente uma página e o estado observado; não constitui declaração de conformidade do site inteiro.',
    FULL_PAGE_CAPTURE_OMITTED_MESSAGE,
  ];
}

function addEditorialOccurrenceWithoutAbnt(draft) {
  draft.methodology.supplementalRuleCount += 1;
  draft.methodology.ruleCount += 1;
  draft.ruleResults.push({
    ruleId: 'editorial.placeholder-text', outcome: 'failed', mode: 'automated',
    classification: 'editorial', impact: 'minor', confidence: 'high',
    source: { engine: 'audita-editorial', ruleId: 'editorial.placeholder-text', version: '1.0.0' },
    nbrItems: [], wcag: [], targets: [{
      nodeId: 'n-editorial', selectorHint: '', message: 'Substitua o conteúdo provisório antes da publicação.',
      data: { reason: 'placeholder-text' },
    }],
    summary: 'Há conteúdo provisório inequívoco na página.', limitations: [],
  });
  draft.occurrences.push({
    occurrenceId: 'occ-editorial', pageId: 'page-1', outcome: 'failed',
    classification: 'editorial', impact: 'minor', confidence: 'high',
    source: { engine: 'audita-editorial', ruleId: 'editorial.placeholder-text', version: '1.0.0' },
    nbrItemRef: null, itemWcagRefs: [], sourceWcagRefs: [], testedWcagRefs: [], wcagRefs: [], foreignBenchmarkRefs: [],
    target: { nodeId: 'n-editorial', selector: null, framePath: [] }, accessiblePreview: null,
    evidenceRefs: [], legalAnalysis: null, itemId: null, ruleId: 'editorial.placeholder-text',
    mode: 'automated', nodeId: 'n-editorial', evidenceIds: [],
    justification: 'Há conteúdo provisório inequívoco na página.',
  });
}

test('ReportViewV1 owns exact frozen copies and the canonical four-format order', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({
    model, summary, modelRevision: 3, modelHash: model.integrity.canonicalModelHash,
  });
  assert.deepEqual(Object.keys(view), [
    'version', 'auditId', 'modelRevision', 'modelHash', 'filters', 'executive', 'issues',
    'checklist', 'technicalEvidence', 'readerMaps', 'keyboardMaps', 'methodology', 'exports', 'matrix',
    'reviewHistory', 'tabReading', 'findingsBoard', 'timezone',
  ]);
  assert.equal(view.timezone, 'America/Cuiaba');
  assert.deepEqual(Object.keys(view.filters), ['impact', 'wcag', 'result', 'classification', 'page', 'engine', 'abnt']);
  assert.deepEqual(Object.keys(view.issues), ['failed', 'alerts', 'humanReview', 'passed']);
  assert.equal(view.matrix.length, 146);
  assert.deepEqual(view.exports.formats, EXPORT_FORMATS_V1);
  assert.notStrictEqual(view.executive.counts, summary.counts);
  assert.notStrictEqual(view.matrix[0], model.itemResults[0]);
  assert.equal(Object.isFrozen(view), true);
  assert.equal(Object.isFrozen(view.matrix), true);
  assert.equal(Object.isFrozen(view.matrix[0]), true);
  assert.ok(view.executive.limitations.includes(
    'DYNAMIC_PROBES_INCOMPLETE: As verificações dinâmicas atingiram o tempo limite.',
  ));
  const failed = view.issues.failed[0];
  assert.deepEqual(failed.plainLanguage, {
    impact: 'Esta barreira pode dificultar ou impedir a tarefa para pessoas que dependem deste requisito de acessibilidade.',
    observed: failed.occurrences.map(occurrence => occurrence.justification),
    correction: 'Revise o elemento e aplique a orientação técnica antes de executar uma nova auditoria.',
  });
  assert.equal(Object.isFrozen(failed.plainLanguage), true);
  assert.equal(Object.isFrozen(failed.plainLanguage.observed), true);
  const humanReview = view.checklist[0];
  assert.equal(Object.isFrozen(view.checklist), true);
  assert.equal(Object.isFrozen(humanReview), true);
  const passed = view.issues.passed[0];
  assert.match(humanReview.plainLanguage.impact, /ainda não há conclusão/iu);
  assert.equal(humanReview.plainLanguage.correction,
    'Realize a verificação humana indicada, registre as condições observadas e conclua se o requisito foi atendido, não atendido ou permaneceu inconclusivo.');
  assert.equal(passed.plainLanguage.correction,
    'Nenhuma correção é indicada para este resultado positivo no escopo observado.');
  assert.doesNotMatch(passed.plainLanguage.correction, /corrija|revise|aplique/iu);
  const observed = Object.values(view.issues).flatMap(cards => cards.map(card => card.plainLanguage.observed));
  assert.doesNotMatch(JSON.stringify(observed), /top-document|mixed|page-or-process/u);
});

test('complete report summary preserves every occurrence beyond the bounded interactive panel projection', async () => {
  const { model, summary: panelSummary, checkpoint, inventory } = await fixture({
    mutateDraft(draft) { expandManualReviewOccurrences(draft, 256); },
  });
  const completeSummary = await buildCompleteReportSummary({
    model, executionCheckpoint: checkpoint, inventory,
  });
  const view = buildReportView({
    model, summary: completeSummary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash,
  });
  const panelOccurrences = Object.values(panelSummary.groups).flatMap(cards =>
    cards.flatMap(card => card.occurrenceIds));
  const reportOccurrences = [...Object.values(view.issues), view.checklist].flatMap(cards =>
    cards.flatMap(card => card.occurrences));

  assert.equal(panelOccurrences.length, 0);
  assert.equal(reportOccurrences.length, 256);
  assert.equal(new Set(reportOccurrences.map(occurrence => occurrence.occurrenceId)).size, 256);
  assert.equal(completeSummary.limitations.codes.some(value => /painel.+relat.rio completo/iu.test(value)), false);
});

test('human history preserves a decision omitted by the bounded panel without changing the audit', async () => {
  const { model, summary } = await fixture({ mutateDraft(draft) {
    expandManualReviewOccurrences(draft, 256);
    const occurrence = draft.occurrences[255];
    return structuredClone(applyReviewDecisions(draft, [createReviewDecision({
      auditId: draft.auditId, occurrenceId: occurrence.occurrenceId, itemId: occurrence.itemId,
      answer: 'não foi possível determinar', evaluator: 'Pessoa 256', mode: occurrence.mode,
      decidedAt: '2026-08-29T12:00:00.000Z', note: 'Ainda não concluído.',
    })]));
  } });
  const before = JSON.stringify(model);
  assert.ok(!Object.values(summary.groups).flat().flatMap(card => card.occurrenceIds).includes('occ-report-complete-255'));
  const view = buildReportView({ model, summary, modelRevision: 2, modelHash: model.integrity.canonicalModelHash });
  assert.equal(view.reviewHistory?.length, 1);
  assert.equal(view.reviewHistory[0].occurrenceId, 'occ-report-complete-255');
  assert.equal(Object.isFrozen(view.reviewHistory[0]), true);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.match(root.querySelector('[data-review-history]').textContent, /Pessoa 256/);
  assert.match(renderHtmlReport(model, { reportView: view }), /Pessoa 256/);
  assert.equal(JSON.stringify(model), before);
});

test('human history displays exact decisions once with literal notes in one compact table', async () => {
  const hostile = '</details><script>alert("human-note")</script>\nhttps://example.invalid/note';
  const { model, summary } = await fixture({ mutateDraft(draft) {
    return structuredClone(applyReviewDecisions(draft, [
      createReviewDecision({ auditId: draft.auditId, itemId: '5.1.4', occurrenceId: 'occ-focus-review',
        answer: 'não conforme', evaluator: 'Ana <img src=x>', mode: 'assisted',
        decidedAt: '2026-08-29T12:00:00.000Z', note: hostile }),
      createReviewDecision({ auditId: draft.auditId, itemId: '5.7.5', occurrenceId: 'occ-cross-page',
        answer: 'conforme', evaluator: 'Bruno', mode: 'manual',
        decidedAt: '2026-08-29T11:00:00.000Z' }),
    ]));
  } });
  const view = buildReportView({ model, summary, modelRevision: 2, modelHash: model.integrity.canonicalModelHash });
  assert.equal(view.reviewHistory?.length, 2);
  assert.deepEqual(view.reviewHistory.map(entry => entry.occurrenceId), ['occ-cross-page', 'occ-focus-review']);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const history = root.querySelector('[data-review-history]');
  assert.equal(history.tagName, 'TABLE', 'o que já foi respondido fica visível, numa tabela compacta');
  assert.equal(history.querySelectorAll('[data-review-record]').length, 2);
  const first = history.querySelector('[data-review-record="occ-cross-page"]');
  const second = history.querySelector('[data-review-record="occ-focus-review"]');
  // Hora local no fuso registrado pela auditoria, sem milissegundos (correção C3 da revisão leiga).
  assert.match(first.textContent, /Conforme.*Bruno, 29\/08\/2026, 07:00:00 \(America\/Cuiaba, UTC−04:00\)/su);
  assert.match(second.textContent, /Ana <img src=x>/u);
  assert.ok(second.textContent.includes(hostile));
  assert.equal(history.querySelectorAll('script').length, 0);
  assert.equal(history.querySelectorAll('img').length, 0);
  assert.match(root.querySelector('[data-review-counts]').textContent, /Respondido: 2\./u);
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    assert.equal((html.match(/data-review-record=/gu) ?? []).length, 2);
    assert.ok(html.includes('&lt;/details&gt;&lt;script&gt;'));
    assert.ok(!html.includes(hostile));
    assert.ok(!html.includes('<img src=x>'));
  }
});

test('human history keeps a long note complete on screen and in the printed table', async () => {
  const note = 'Primeira linha\n' + 'x'.repeat(3972) + '\nFIM-DA-NOTA';
  const { model, summary } = await fixture({ mutateDraft(draft) {
    return structuredClone(applyReviewDecisions(draft, [createReviewDecision({
      auditId: draft.auditId, itemId: '5.1.4', occurrenceId: 'occ-focus-review', answer: 'conforme',
      evaluator: 'Pessoa revisora', mode: 'assisted', decidedAt: '2026-08-29T12:00:00.000Z', note,
    })]));
  } });
  const view = buildReportView({ model, summary, modelRevision: 2, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const history = root.querySelector('[data-review-history]');
  assert.ok(history, 'a readable human history is present');
  assert.ok(history.textContent.includes(note));
  const print = renderHtmlReport(model, { reportView: view, forPrint: true });
  assert.match(print, /<table class="review-table" data-review-history="">/u);
  assert.ok(print.includes(note));
});

test('unreviewed audits show a compact empty state without invented human decisions', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.ok(root.querySelector('[data-review-history-empty]'));
  assert.equal(root.querySelectorAll('[data-review-record]').length, 0);
  assert.equal(root.querySelectorAll('[data-review-history]').length, 0);
  assert.match(renderHtmlReport(model, { reportView: view }), /data-review-history-empty/u);
});

test('ReportViewV1 offers the three WCAG conformance levels instead of numeric criteria', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({
    model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash,
  });

  assert.deepEqual(view.filters.wcag, [
    { id: 'A', count: 0 },
    { id: 'AA', count: 2 },
    { id: 'AAA', count: 1 },
  ]);
  assert.equal(view.filters.wcag.every(option => !/^\d+(?:\.\d+)+$/u.test(option.id)), true);
});

test('ReportViewV1 keeps qualified remediation and uses a prudent alert fallback', async () => {
  const canonicalRemediation = 'Forneça um indicador de foco visível.';
  const { model, summary } = await fixture({
    mutateDraft(draft) {
      const coreRule = draft.ruleResults.find(rule => rule.ruleId === 'focus-visible');
      coreRule.targets = [{
        nodeId: 'n-1', message: canonicalRemediation,
        data: { reason: 'focus-indicator-not-visible' },
      }];
      addEditorialOccurrenceWithoutAbnt(draft);
    },
  });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  assert.equal(view.issues.failed[0].remediation, canonicalRemediation);
  assert.equal(view.issues.failed[0].plainLanguage.correction, canonicalRemediation);
  assert.equal(view.issues.alerts[0].plainLanguage.correction,
    'Revise o alerta no contexto da página e, se a barreira for confirmada, aplique a orientação técnica antes de repetir a auditoria.');
});

test('ReportViewV1 rejects foreign summary, revision/hash drift and hostile inputs without side effects', async () => {
  const { model, summary } = await fixture();
  const base = { model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash };
  assert.throws(() => buildReportView({ ...base, summary: { ...summary, auditId: 'foreign' } }), /REPORT_VIEW_DENIED/u);
  assert.throws(() => buildReportView({ ...base, modelRevision: 0 }), /REPORT_VIEW_DENIED/u);
  assert.throws(() => buildReportView({ ...base, modelHash: '0'.repeat(64) }), /REPORT_VIEW_DENIED/u);
  let reads = 0;
  const hostile = new Proxy({}, { ownKeys() { reads += 1; throw new Error('private'); } });
  assert.throws(() => buildReportView({ ...base, summary: hostile }), /REPORT_VIEW_DENIED/u);
  assert.equal(reads <= 1, true);
});

test('o relatório da tela segue a ordem enxuta: cabeçalho, baixar, navegação e as sete seções com os mesmos títulos do arquivo', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  let exportCalls = 0;
  const root = renderReportView({ view, document: new Document(), onExport() { exportCalls += 1; } });
  const titles = ['Resumo', 'O que corrigir primeiro', 'Constatações por item da ABNT', 'Revisão humana',
    'Mapas de leitura e de teclado', 'Matriz ABNT NBR 17225', 'Método e limites'];
  const sections = root.querySelectorAll('[data-report-section]');
  assert.deepEqual(sections.map(node => node.querySelector('h2').textContent), titles);
  const html = renderHtmlReport(model, { reportView: view });
  const print = renderHtmlReport(model, { reportView: view, forPrint: true });
  for (const document of [html, print]) {
    assert.deepEqual([...document.matchAll(/<h2 id="report-heading-\d">([^<]+)<\/h2>/gu)].map(match => match[1]), titles);
  }
  assert.deepEqual(root.children.map(child => child.getAttribute('data-report-header') !== null ? 'header'
    : child.getAttribute('data-report-executive-actions') !== null ? 'actions'
      : child.getAttribute('data-report-navigation') !== null ? 'navigation'
        : child.getAttribute('data-report-section') ?? child.tagName.toLowerCase()).slice(0, 10),
  ['header', 'actions', 'navigation', '1', '2', '3', '4', '5', '6', '7']);
  const header = root.querySelector('[data-report-header]');
  assert.equal(header.querySelector('[data-report-disclaimer]').textContent,
    'Resultado automático no escopo observado; não é certificação de conformidade.');
  assert.deepEqual(header.querySelectorAll('dt').map(node => node.textContent),
    ['Página avaliada', 'Data da auditoria', 'Versão da extensão que realizou a auditoria', 'Estado da auditoria']);
  assert.equal(header.querySelectorAll('h1').length, 0, 'a página da extensão já tem o h1');
  assert.match(html, /<h1 class="report-head__title">Relatório de acessibilidade digital<\/h1>/u);
  const navigation = root.querySelector('[data-report-navigation]');
  assert.deepEqual(navigation.querySelectorAll('a').map(link => link.getAttribute('href')),
    Array.from({ length: 7 }, (_value, index) => `#report-section-${index + 1}`));
  assert.equal(root.querySelectorAll('[role="status"][aria-live="polite"]').length, 1);
  const metricGrid = root.querySelector('[data-report-section="1"]').querySelector('[data-report-metrics]');
  assert.equal(metricGrid.querySelectorAll('[data-report-metric]').length, 4);
  assert.match(root.querySelector('[data-report-section="1"]').querySelector('[data-requirements-bar]').textContent, /Requisitos obrigatórios da norma \(96\)/u);
  assert.equal(root.querySelectorAll('button[data-report-export]').length, 1);
  root.querySelector('button[data-report-export]').click();
  assert.equal(exportCalls, 1);
});

test('cláusula em linguagem simples segue o CÓDIGO do diagnóstico e chega à aba e ao relatório entregue', async () => {
  assert.deepEqual(projectLimitationClauses({ session: { diagnostics: [{ code: 'PIXEL_CAPTURE_OMITTED' }] }, pages: [] }, []),
    ['Modo sem imagens: nenhuma captura raster.']);
  assert.deepEqual(projectLimitationClauses({ session: { diagnostics: [{ code: 'DYNAMIC_PROBES_OMITTED_PASSIVE' }] }, pages: [] }, []),
    ['Observação passiva: sem testes interativos de teclado, redimensionamento e movimento.']);
  assert.deepEqual(projectLimitationClauses({ session: { diagnostics: [{ code: 'DYNAMIC_PROBES_INCOMPLETE' }] }, pages: [] }, []), []);
  assert.deepEqual(projectLimitationClauses({ session: { diagnostics: [] }, pages: [] }, []), []);
  assert.deepEqual(projectLimitationClauses({ session: { diagnostics: [] }, pages: [{ diagnostics: [{ code: 'PIXEL_CAPTURE_OMITTED' }] }] }, []), []);
  assert.deepEqual(projectLimitationClauses({ session: { diagnostics: [{ code: 'FULL_PAGE_CAPTURE_OMITTED' }] }, pages: [] },
    [{ kind: 'element', dataUrl: 'data:image/png;base64,AAAA' }]),
  ['Captura integral omitida: miniaturas de elementos disponíveis.']);
  assert.deepEqual(projectLimitationClauses({ session: { diagnostics: [{ code: 'FULL_PAGE_CAPTURE_OMITTED' }] }, pages: [] },
    [{ kind: 'element', dataUrl: null }]),
  ['Captura integral omitida: evidências estruturais de elementos registradas, sem miniaturas PNG disponíveis.']);

  // A cláusula derivada chega aos três lugares, no topo da lista curta de limitações do resumo.
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash }));
  const clauses = ['Modo sem imagens: nenhuma captura raster.',
    'Observação passiva: sem testes interativos de teclado, redimensionamento e movimento.'];
  view.executive.limitationClauses = clauses;
  deepFreeze(view);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const surfaces = [['aba', root.querySelector('[data-report-limitations]').querySelectorAll('li').map(node => node.textContent)]];
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    const block = /<div class="limitations" data-report-limitations="">([\s\S]*?)<\/div>/u.exec(html);
    assert.ok(block, `entregue forPrint=${forPrint} precisa da lista de limitações`);
    surfaces.push([`entregue forPrint=${forPrint}`, [...block[1].matchAll(/<li>([\s\S]*?)<\/li>/gu)].map(match => match[1])]);
  }
  for (const [surface, items] of surfaces) {
    assert.deepEqual(items.slice(0, 2), clauses, surface);
    assert.ok(items.length <= 5, `${surface}: lista curta`);
    assert.equal(items.some(item => /^[A-Z_]{4,}:/u.test(item)), false, `${surface}: sem códigos técnicos`);
  }
});

test('element-only report discloses the omitted full-page capture in plain language, without the technical code', async () => {
  const { model, summary } = await fixture({ mutateDraft: retainElementEvidenceWithoutFullPage });
  assert.equal(model.evidence.filter(artifact => artifact.kind === 'full-page').length, 0);
  assert.equal(model.session.diagnostics.some(diagnostic => diagnostic.code === 'FULL_PAGE_CAPTURE_OMITTED'), true);
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const limitations = root.querySelector('[data-report-limitations]');
  assert.match(limitations.textContent, /captura integral omitida.*miniaturas de elementos disponíveis/iu);
  assert.doesNotMatch(limitations.textContent, /FULL_PAGE_CAPTURE_OMITTED/u);
});

test('element-only report distinguishes structural element evidence from unavailable PNG thumbnails', async () => {
  const { model, summary } = await fixture({
    mutateDraft(draft) {
      retainElementEvidenceWithoutFullPage(draft);
      for (const artifact of draft.evidence) {
        delete artifact.dataUrl;
        delete artifact.metadata;
      }
    },
  });
  assert.equal(model.evidence.some(artifact => artifact.kind === 'element' && Object.hasOwn(artifact, 'dataUrl')), false);
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const limitations = root.querySelector('[data-report-limitations]');
  assert.match(limitations.textContent, /captura integral omitida.*evidências estruturais de elementos.*sem miniaturas PNG/iu);
  assert.doesNotMatch(limitations.textContent, /miniaturas de elementos disponíveis/iu);
  // Sem imagem do elemento, o exemplo diz isso em vez de desenhar uma caixa vazia.
  assert.match(root.querySelector('[data-report-item-card="5.1.1"]').textContent, /Sem imagem deste elemento\./u);
});

test('capture summary requires the complete canonical limitation instead of trusting its prefix', async () => {
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({
    model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash,
  }));
  view.technicalEvidence = view.technicalEvidence.filter(artifact => artifact.kind === 'element');
  view.executive.limitations.push(`${FULL_PAGE_CAPTURE_OMITTED_LIMITATION} texto não canônico`);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.doesNotMatch(root.querySelector('[data-report-limitations]').querySelectorAll('li')[0].textContent,
    /captura integral omitida:/iu);
});

test('renderer never mutates the immutable report view and never exposes raw check keys or session ids', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const before = structuredClone(view);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.deepEqual(view, before);
  assert.doesNotMatch(root.textContent, /\["page-1","audita-core","keyboard-focus-trap"\]/u);
  // Só a revisão do modelo fica num atributo (não é texto legível); nada da sessão aparece.
  const { reportModelRevision, ...dataset } = root.dataset;
  assert.equal(reportModelRevision, '1');
  assert.doesNotMatch(JSON.stringify(dataset), /capability|attempt|revision|lease|tab|window|document/iu);
});

test('o cartão mostra os critérios WCAG do item em texto, sem painel de filtros', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.equal(root.querySelector('[aria-label="Filtros do relatório vivo"]'), null);
  const pills = root.querySelector('[data-report-item-card="5.1.1"]').querySelector('[data-report-card-pills]');
  assert.match(pills.textContent, /WCAG 2\.4\.7/u);
  assert.match(pills.textContent, /ABNT 5\.1\.1/u);
});

const IMPACT_WORDS = Object.freeze({ critical: 'Crítico', serious: 'Alto', moderate: 'Moderado', minor: 'Baixo' });

test('impact wording is one closed vocabulary in the live report, including the suspicion caveat', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.doesNotMatch(root.textContent, /Menor/u);
  const badges = root.querySelectorAll('[data-impact-badge]');
  assert.ok(badges.length > 0);
  for (const badge of badges) {
    const word = IMPACT_WORDS[badge.getAttribute('data-impact-badge')];
    assert.match(badge.textContent, new RegExp(`^Impacto(?: se confirmado)?: ${word}$`, 'u'));
  }
  for (const card of root.querySelectorAll('[data-report-item-card][data-result="failed"]')) {
    assert.doesNotMatch(card.querySelector('[data-report-card-pills]').textContent, /se confirmado/u);
  }
  for (const card of root.querySelectorAll('[data-report-item-card][data-result="humanReview"]')) {
    const badge = card.querySelector('[data-impact-badge]');
    if (badge) assert.match(badge.textContent, /^Impacto se confirmado: /u);
  }
  assert.deepEqual(root.querySelectorAll('[data-report-impact-row]').length, 0);
});

test('missing ABNT association is explicit in the live report and HTML/PDF source', async () => {
  const { model, summary } = await fixture({ mutateDraft: addEditorialOccurrenceWithoutAbnt });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const alert = root.querySelector('[data-report-item-card="__none__"]');
  assert.ok(alert);
  assert.equal(alert.getAttribute('data-result'), 'alerts');
  assert.match(alert.querySelector('[data-report-card-pills]').textContent, /Sem item ABNT associado/u);
  assert.doesNotMatch(alert.textContent, /ABNT null|ABNT __none__|ABNT \./u);
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    assert.match(html, /data-report-item-card="__none__"/u);
    assert.match(html, /Sem item ABNT associado/u);
    assert.doesNotMatch(html, /ABNT null|>ABNT __none__</u);
  }
  const standaloneHtml = renderHtmlReport(model);
  assert.match(standaloneHtml, /<option value="__none__">Sem item ABNT associado<\/option>/u);
  assert.match(standaloneHtml, /ABNT NBR 17225:<\/strong> Sem item ABNT associado\./u);
});

test('live report renders decision-first cards, example images and one honest evidence-only notice', async () => {
  const { model, summary } = await fixture({ mutateDraft: withElementFrame });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  assert.deepEqual(card.children.map(child => child.tagName.toLowerCase() === 'h4' ? 'title'
    : child.getAttribute('data-report-card-pills') !== null ? 'pills'
      : child.tagName === 'DL' ? 'facts'
        : child.getAttribute('data-report-examples') !== null ? 'examples'
          : child.getAttribute('data-findings-citation-block') !== null ? 'citation' : 'unexpected'),
  ['title', 'pills', 'facts', 'examples', 'citation']);
  assert.match(card.querySelector('[data-report-card-pills]').textContent, /Não conformidade.*Impacto: Moderado/u);
  assert.match(card.querySelector('dl').textContent, /Pessoas que usam apenas teclado/u);
  const examples = card.querySelector('[data-report-examples]');
  assert.equal(examples.querySelectorAll('svg[data-evidence-treatment="failed"]').length, 1);
  assert.equal(examples.querySelectorAll('[data-report-example="element"]').length, 1);
  const notices = root.querySelectorAll('[data-report-live-action="evidence-only"]');
  assert.equal(notices.length, 1, 'o aviso aparece uma vez, no topo das constatações');
  assert.equal(notices[0].textContent, 'O destaque ao vivo não está disponível neste relatório. Consulte as capturas registradas no momento da auditoria.');
  assert.equal(root.querySelectorAll('[data-report-highlight-control]').length, 0);
  assert.equal(root.querySelector('[data-report-item-card="5.1.2"]').tagName, 'LI');
  const gallery = root.querySelectorAll('[data-report-evidence]');
  assert.deepEqual(gallery.map(node => node.getAttribute('id')), gallery.map((_node, index) => `report-evidence-${index + 1}`));
  assert.equal(root.querySelector('[data-report-evidence="ev-full"]').getAttribute('data-evidence-kind'), 'full-page');
  assert.equal(root.querySelectorAll('[id]').some(node => /capability|lease|tab|window|document|chrome/iu.test(node.getAttribute('id'))), false);
  const sources = root.querySelectorAll('[data-official-source]');
  assert.equal(sources.length, model.normative.sources.length + 2);
  assert.equal(sources.every(source => source.getAttribute('href') === null && source.getAttribute('src') === null), true);
  assert.equal(root.querySelectorAll('[role="status"][aria-live="polite"]').length, 1);
  assert.deepEqual(root.querySelector('[data-report-section="3"]').querySelectorAll('h3').map(node => node.textContent),
    ['Não conformidades e alertas (1)', 'Suspeitas a confirmar (0)', 'Resultados positivos (1)']);
});

test('view-only temporary-copy report explains the removed copy while preserving the example images', async () => {
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({
    model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash,
  }));
  view.executive.limitations.push(ATTACHED_COPY_RELOADED_MESSAGE);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  assert.equal(root.querySelector('[data-report-live-action="evidence-only"]').textContent, ATTACHED_COPY_EVIDENCE_ONLY_MESSAGE);
  assert.equal(root.querySelectorAll('[data-report-highlight-control]').length, 0);
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  assert.ok(card.querySelector('[data-report-examples]').querySelectorAll('svg').length > 0);
});

test('report source controls use session state as authority and limitation text only as the view-only reason', async () => {
  const module = await import('../../src/review/report-view.js');
  assert.equal(typeof module.applyReportSourceControls, 'function');
  if (typeof module.applyReportSourceControls !== 'function') return;

  const returnControl = { disabled: false, hidden: false };
  const explanation = { hidden: true, textContent: ATTACHED_COPY_RETURN_MESSAGE };
  module.applyReportSourceControls({
    reportSessionState: 'view-only', limitations: [ATTACHED_COPY_RELOADED_MESSAGE],
    returnControl, explanation,
  });
  assert.deepEqual(returnControl, { disabled: true, hidden: true });
  assert.equal(explanation.hidden, false);
  assert.equal(explanation.textContent, ATTACHED_COPY_RETURN_MESSAGE);

  module.applyReportSourceControls({
    reportSessionState: 'result', limitations: [ATTACHED_COPY_RELOADED_MESSAGE],
    returnControl, explanation,
  });
  assert.deepEqual(returnControl, { disabled: false, hidden: false });
  assert.equal(explanation.hidden, true, 'the model limitation cannot revoke a live session capability');

  module.applyReportSourceControls({
    reportSessionState: 'view-only', limitations: [], returnControl, explanation,
  });
  assert.deepEqual(returnControl, { disabled: true, hidden: false });
  assert.equal(explanation.hidden, true, 'generic view-only reports do not claim that a temporary copy was used');
});

test('live report derives occurrence-specific boxes while preserving the pristine captured evidence', async () => {
  const { model, summary } = await fixture({
    mutateDraft(draft) {
      const elementEvidence = draft.evidence.find(evidence => evidence.kind === 'element');
      elementEvidence.metadata = {
        width: 128,
        height: 88,
        highlightBox: { x: 24, y: 12, width: 80, height: 40, coordinateSpace: 'capture-css-px' },
      };
    },
  });
  const original = model.evidence.find(evidence => evidence.kind === 'element');
  const originalSnapshot = structuredClone(original);
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {} });

  const failed = root.querySelector('[data-report-item-card="5.1.1"]');
  const failedVisual = failed.querySelector('svg[data-evidence-treatment="failed"]');
  assert.ok(failedVisual);
  assert.match(failedVisual.getAttribute('aria-label'), /^Exemplo 1: .+\. Contorno vermelho: elemento com falha\./u);
  // Os pixels vêm do registro de imagens da página (uma cópia só), por `<use>`.
  const reference = failedVisual.querySelector('use').getAttribute('href').slice(1);
  const registered = root.querySelectorAll('image').find(node => node.getAttribute('id') === reference);
  assert.equal(registered.getAttribute('href'), original.dataUrl);
  // O alvo e a folga até o contorno ficam nítidos: o furo do escurecimento é o mesmo retângulo do
  // contorno, desenhado 3 px por fora da borda.
  assert.equal(failedVisual.querySelector('path').getAttribute('d'), 'M0 0H128V88H0ZM21 9H107V55H21Z');
  const failedBox = failedVisual.querySelector('rect[data-evidence-highlight="failed"]');
  assert.deepEqual(['x', 'y', 'width', 'height', 'rx'].map(name => failedBox.getAttribute(name)), ['21', '9', '86', '46', '2']);
  assert.equal(root.querySelectorAll('svg[data-evidence-treatment="review"]').length, 0);

  // A ficha da galeria mostra o ELEMENTO com o contorno próprio da ficha, sem impressão digital.
  const fiche = root.querySelector('[data-report-evidence="ev-control"]');
  const ficheVisual = fiche.querySelector('svg[data-evidence-treatment="target"]');
  assert.match(ficheVisual.getAttribute('aria-label'), /Contorno vermelho: o elemento desta evidência\./u);
  assert.deepEqual(model.evidence.find(evidence => evidence.kind === 'element'), originalSnapshot);

  const html = renderHtmlReport(model, { reportView: view });
  assert.match(html, /<svg class="evidence-media evidence-media--marked" data-evidence-treatment="failed"[^>]*aria-label="Exemplo 1: [^"]+\. Contorno vermelho: elemento com falha\./u);
  assert.match(html, /<path class="evidence-spotlight" fill-rule="evenodd" d="M0 0H128V88H0ZM21 9H107V55H21Z" aria-hidden="true"><\/path>/u);
  assert.match(html, /<rect class="evidence-highlight evidence-highlight--failed" data-evidence-highlight="failed" x="21" y="9" width="86" height="46" rx="2" aria-hidden="true"><\/rect>/u);
  assert.doesNotMatch(html, /data-evidence-treatment="review"/u);
  assert.equal(html.split(original.dataUrl).length - 1, 1, 'the original raster is embedded once, under the derived SVG frame');
  assert.deepEqual(model.evidence.find(evidence => evidence.kind === 'element'), originalSnapshot);
});

test('one item card marks every correlated element as an example, up to three', async () => {
  const { model, summary } = await fixture({
    mutateDraft(draft) {
      const originalEvidence = draft.evidence.find(evidence => evidence.evidenceId === 'ev-control');
      originalEvidence.metadata = structuredClone(ELEMENT_FRAME_METADATA);
      draft.evidence.push({
        ...structuredClone(originalEvidence),
        evidenceId: 'ev-control-2', nodeId: 'n-2', backendNodeId: 42,
        selector: { css: '#cancelar', framePath: [] },
        snippet: '<button id="cancelar" aria-label="Cancelar">Voltar</button>',
        hash: 'sha256-element-sample-2',
        metadata: {
          width: 128, height: 88,
          highlightBox: { x: 12, y: 16, width: 64, height: 36, coordinateSpace: 'capture-css-px' },
        },
        accessibility: {
          ...structuredClone(originalEvidence.accessibility), name: 'Cancelar', visibleText: 'Voltar',
          announcementPreview: 'Cancelar, botão, Volta para a etapa anterior',
        },
      });
      draft.ruleResults.find(rule => rule.ruleId === 'focus-visible').targets.push('n-2');
      const originalOccurrence = draft.occurrences.find(occurrence => occurrence.occurrenceId === 'occ-focus-failed');
      draft.occurrences.push({
        ...structuredClone(originalOccurrence),
        occurrenceId: 'occ-focus-failed-2', nodeId: 'n-2',
        target: { ...structuredClone(originalOccurrence.target), nodeId: 'n-2' },
        accessiblePreview: 'Cancelar, botão, Volta para a etapa anterior',
        evidenceRefs: ['ev-full', 'ev-control-2'], evidenceIds: ['ev-full', 'ev-control-2'],
      });
    },
  });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const issue = view.issues.failed.find(value => value.ruleId === 'focus-visible');
  assert.equal(issue.occurrences.length, 2);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  assert.equal(card.querySelectorAll('[data-report-example="element"]').length, 2);
  assert.equal(card.querySelectorAll('svg[data-evidence-treatment="failed"]').length, 2);
  assert.match(card.textContent, /2 elementos/u);
  assert.match(card.textContent, /#cancelar/u);
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    const exported = html.slice(html.indexOf('data-report-item-card="5.1.1"')).split('</article>')[0];
    assert.equal((exported.match(/data-report-example="element"/gu) ?? []).length, 2);
    assert.equal((exported.match(/data-evidence-treatment="failed"/gu) ?? []).length, 2);
  }
});

test('shared evidence keeps one explicit derivation for each occurrence-specific treatment', () => {
  // The human verdict decides, and it decides in twelve places across the product; the note is
  // required only where the report emits the short nonconformity reference, which is a legal
  // statement rather than a presentation one. So a decision without a note is still a confirmed
  // failure here, and the unanswered third occurrence is the one that stays in review.
  const evidence = [{ evidenceId: 'ev-shared', kind: 'element' }];
  const occurrences = [
    {
      occurrenceId: 'occ-confirmed', classification: 'requirement', outcome: 'cantTell',
      decision: { answer: 'não conforme', note: 'Confirmado no leitor de tela.' }, evidenceRefs: ['ev-shared'],
    },
    {
      occurrenceId: 'occ-unnoted', classification: 'requirement', outcome: 'cantTell',
      decision: { answer: 'não conforme' }, evidenceRefs: ['ev-shared'],
    },
    {
      occurrenceId: 'occ-review', classification: 'requirement', outcome: 'cantTell',
      decision: null, evidenceRefs: ['ev-shared'],
    },
  ];
  // One derivation per distinct tone, in the declared order: the same capture carries the confirmed
  // treatment of both decisions and the pending treatment of the unanswered one.
  assert.deepEqual(projectOccurrenceEvidencePreviews({ evidence, occurrences }).map(entry => ({
    evidenceId: entry.artifact.evidenceId, tone: entry.tone,
  })), [
    { evidenceId: 'ev-shared', tone: 'failed' },
    { evidenceId: 'ev-shared', tone: 'review' },
  ]);
});

test('human-confirmed failures leave unanswered checks separate without inventing amber barriers', async () => {
  const { model, summary } = await fixture({
    mutateDraft(draft) {
      const originalEvidence = draft.evidence.find(evidence => evidence.evidenceId === 'ev-control');
      originalEvidence.metadata = structuredClone(ELEMENT_FRAME_METADATA);
      draft.evidence.push({
        ...structuredClone(originalEvidence),
        evidenceId: 'ev-control-2', nodeId: 'n-2', backendNodeId: 42,
        selector: { css: '#cancelar', framePath: [] },
        snippet: '<button id="cancelar" aria-label="Cancelar">Voltar</button>',
        hash: 'sha256-element-sample-2',
        metadata: {
          width: 128, height: 88,
          highlightBox: { x: 12, y: 16, width: 64, height: 36, coordinateSpace: 'capture-css-px' },
        },
      });
      draft.ruleResults.find(rule => rule.ruleId === 'focus-order').targets.push('n-2');
      const occurrence = draft.occurrences.find(value => value.occurrenceId === 'occ-focus-review');
      draft.occurrences.push({
        ...structuredClone(occurrence), occurrenceId: 'occ-focus-review-2', nodeId: 'n-2',
        target: { ...structuredClone(occurrence.target), nodeId: 'n-2' },
        evidenceRefs: ['ev-full', 'ev-control-2'], evidenceIds: ['ev-full', 'ev-control-2'],
      });
      const review = draft.manualReview.find(value => value.occurrenceId === 'occ-focus-review');
      draft.manualReview.push({ ...structuredClone(review), occurrenceId: 'occ-focus-review-2' });
      const decision = createReviewDecision({
        auditId: draft.auditId, itemId: occurrence.itemId, occurrenceId: occurrence.occurrenceId,
        answer: 'não conforme', evaluator: 'Avaliadora de teste',
        decidedAt: '2026-08-29T12:00:00.000Z', mode: occurrence.mode,
        note: 'Falha confirmada somente na primeira ocorrência.',
      });
      return structuredClone(applyReviewDecisions(draft, [decision]));
    },
  });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const issue = view.issues.failed.find(value => value.ruleId === 'focus-order');
  assert.equal(issue.occurrences.length, 1);
  const pending = view.checklist.find(value => value.ruleId === 'focus-order');
  assert.deepEqual(pending.occurrences.map(value => value.occurrenceId), ['occ-focus-review-2']);

  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector(`[data-report-item-card="${issue.abntItemIds[0]}"]`);
  assert.equal(card.getAttribute('data-result'), 'failed');
  assert.equal(card.querySelectorAll('svg[data-evidence-treatment="failed"]').length, 1);
  assert.equal(card.querySelectorAll('svg[data-evidence-treatment="review"]').length, 0);
  assert.equal(card.querySelectorAll('[data-report-example="element"]').length, 1);
  assert.match(card.querySelector('[data-findings-citation]').textContent, /Falha confirmada somente na primeira ocorrência\./u);
  const html = renderHtmlReport(model, { reportView: view });
  const exported = html.slice(html.indexOf(`data-report-item-card="${issue.abntItemIds[0]}"`)).split('</article>')[0];
  assert.equal((exported.match(/data-evidence-treatment="failed"/gu) ?? []).length, 1);
  assert.equal((exported.match(/data-evidence-treatment="review"/gu) ?? []).length, 0);
});

test('result report reveals live highlight only after worker approval and emits occurrence correlation only', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const intents = [];
  const root = renderReportView({
    view, document: new Document(), onExport() {},
    onHighlightIntent(value) { intents.push(value); },
  });
  const occurrenceId = view.issues.failed[0].occurrences[0].occurrenceId;
  const control = root.querySelector(`[data-report-highlight-control="${occurrenceId}"]`);
  const button = control.querySelector('button');
  assert.equal(button.getAttribute('data-report-highlight'), null);
  button.click();
  assert.deepEqual(intents, [{ type: 'GET_HIGHLIGHT_AVAILABILITY', occurrenceId }]);

  assert.equal(updateReportHighlightAction({
    root, occurrenceId, bindingStatus: { state: 'checking' }, activeOccurrenceId: null,
  }), true);
  assert.equal(button.disabled, false, 'checking must keep the focused report action in the tab order');
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  button.click();
  assert.equal(intents.length, 1, 'aria-disabled checking cannot issue a duplicate request');

  assert.equal(updateReportHighlightAction({
    root, occurrenceId, bindingStatus: { state: 'available' }, activeOccurrenceId: null,
  }), true);
  assert.equal(button.getAttribute('aria-disabled'), null);
  assert.equal(button.getAttribute('data-report-highlight'), 'highlight');
  button.click();
  assert.deepEqual(intents.at(-1), { type: 'HIGHLIGHT_OCCURRENCE', occurrenceId });

  assert.equal(updateReportHighlightAction({
    root, occurrenceId, bindingStatus: { state: 'available' }, activeOccurrenceId: occurrenceId,
  }), true);
  assert.equal(button.getAttribute('data-report-highlight'), 'clear');
  button.click();
  assert.deepEqual(intents.at(-1), { type: 'CLEAR_HIGHLIGHT' });
  assert.equal(updateReportHighlightAction({
    root, occurrenceId,
    bindingStatus: { state: 'unavailable', reason: 'live-proof-failed' },
    activeOccurrenceId: occurrenceId,
  }), true);
  assert.equal(button.disabled, false, 'an interrupted availability channel cannot hide the active overlay clear action');
  assert.equal(button.getAttribute('data-report-highlight'), 'clear');
  assert.equal(JSON.stringify(intents).includes('selector'), false);
  assert.equal(JSON.stringify(intents).includes('windowId'), false);
});

test('multiple live occurrences have unique contextual accessible names without exposing live target internals', async () => {
  const { model, summary } = await fixture({
    mutateDraft(draft) {
      const originalEvidence = draft.evidence.find(evidence => evidence.evidenceId === 'ev-control');
      draft.evidence.push({ ...structuredClone(originalEvidence), evidenceId: 'ev-control-2', nodeId: 'n-2',
        selector: { css: '#cancelar', framePath: [] }, hash: 'sha256-element-sample-2' });
      const original = draft.occurrences.find(value => value.occurrenceId === 'occ-focus-failed');
      const duplicate = structuredClone(original);
      duplicate.occurrenceId = 'occ-focus-failed-2';
      duplicate.nodeId = 'n-2';
      duplicate.target.nodeId = 'n-2';
      duplicate.evidenceIds = ['ev-full', 'ev-control-2'];
      duplicate.evidenceRefs = ['ev-full', 'ev-control-2'];
      draft.occurrences.push(duplicate);
      draft.ruleResults.find(value => value.ruleId === 'focus-visible').targets.push('n-2');
    },
  });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const root = renderReportView({ view, document: new Document(), onExport() {}, onHighlightIntent() {} });
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  const controls = card.querySelectorAll('[data-report-highlight-control]');
  assert.equal(controls.length, 2, 'the two correlated occurrences remain in one item card');
  assert.deepEqual(controls.map(control => control.getAttribute('data-report-highlight-control')), ['occ-focus-failed', 'occ-focus-failed-2']);
  const names = controls.map(control => control.querySelector('button').getAttribute('aria-label'));
  assert.equal(new Set(names).size, names.length);
  for (const name of names) {
    assert.match(name, /foco|exemplo/iu);
    assert.doesNotMatch(name, /selector|windowId|tabId|documentId/iu);
  }
});

test('review CSS keeps the summary and evidence usable from 320px through desktop, dark theme and assistive modes', async () => {
  const read = path => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
  const [html, css, tokens] = await Promise.all([read('src/review/index.html'), read('src/review/review.css'), read('src/ui/tokens.css')]);
  assert.equal((html.match(/aria-live="polite"/giu) ?? []).length, 0);
  assert.match(css, /^@import "\.\.\/ui\/tokens\.css";/u, 'a página usa os tokens da linguagem visual');
  assert.match(tokens, /@media \(prefers-color-scheme: dark\)/u);
  assert.match(css, /\.report-view\.report[^{]*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/isu);
  assert.match(css, /\.table-scroll\{overflow-x:auto/u);
  assert.match(css, /\.kpi-grid\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/u);
  assert.match(css, /@media \(max-width:760px\)\{\.kpi-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/u);
  assert.match(css, /\.button\{[^}]*min-height:44px/u);
  assert.match(css, /summary[^{]*\{[^}]*min-height:\s*2\.75rem/isu);
  assert.match(css, /\.section-nav ul\{[^}]*list-style:none/u);
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/iu);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/iu);
  assert.match(css, /@media print \{[^]*?\[data-screen-only\][^{]*\{\s*display:\s*none !important/u);
  assert.doesNotMatch(css, /SHA-256|evidence-fiche-help/u);
});

test('a limitation that is also a policy diagnostic is stated once, without its technical code', async () => {
  const message = 'Nenhuma captura raster foi coletada no modo sem imagens.';
  const coded = `PIXEL_CAPTURE_OMITTED: ${message}`;
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({
    model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash,
  }));
  view.executive.limitations.unshift(message, coded);
  deepFreeze(view);
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const items = root.querySelector('[data-report-limitations]').querySelectorAll('li').map(node => node.textContent);
  assert.equal(items.filter(value => value === message).length, 1, `relatório interativo: ${JSON.stringify(items)}`);
  assert.equal(items.some(value => value.includes('PIXEL_CAPTURE_OMITTED')), false);
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    const block = /<div class="limitations" data-report-limitations="">([\s\S]*?)<\/div>/u.exec(html)[1];
    assert.equal((block.match(new RegExp(message.replace('.', '\\.'), 'gu')) ?? []).length, 1, `forPrint=${forPrint}`);
    assert.doesNotMatch(block, /PIXEL_CAPTURE_OMITTED/u);
  }
});

// Controles sem nome acessível no documento que a pessoa recebe. A checagem é testada contra um
// exemplo sintético, senão um erro nela passaria por verde para sempre — foi o que aconteceu com
// outras métricas desta sessão.
function controlesSemNome(html) {
  const semNome = [];
  for (const match of html.matchAll(/<button([^>]*)>([\s\S]*?)<\/button>/gu)) {
    const texto = match[2].replace(/<[^>]+>/gu, '').trim();
    if (!texto && !/aria-label\s*=\s*"[^"]+"/u.test(match[1]) && !/aria-labelledby\s*=\s*"[^"]+"/u.test(match[1])) {
      semNome.push(`<button${match[1].slice(0, 60)}>`);
    }
  }
  for (const match of html.matchAll(/<input([^>]*)>/gu)) {
    if (!/aria-label\s*=\s*"[^"]+"/u.test(match[1]) && !/aria-labelledby\s*=\s*"[^"]+"/u.test(match[1]) &&
      !/title\s*=\s*"[^"]+"/u.test(match[1]) && !/placeholder\s*=\s*"[^"]+"/u.test(match[1]) &&
      !/type\s*=\s*"(?:hidden|submit|button)"/u.test(match[1])) {
      semNome.push(`<input${match[1].slice(0, 60)}>`);
    }
  }
  return semNome;
}

test('a checagem de nome acessível reprova um controle sem nome (não vacuidade da própria checagem)', () => {
  assert.deepEqual(controlesSemNome('<button></button><input id="x">'), ['<button>', '<input id="x">']);
  assert.deepEqual(controlesSemNome('<button aria-label="Exportar"></button><button>Imprimir</button><input type="hidden">'), []);
});

test('todo controle do documento entregue tem nome acessível, e a versão de impressão não tem controles', async () => {
  const { model, summary } = await fixture();
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const html = renderHtmlReport(model, { reportView: view });
  assert.ok([...html.matchAll(/<button/gu)].length > 0, 'a varredura precisa encontrar controles, senão é vacuosa');
  assert.deepEqual(controlesSemNome(html), []);
  assert.equal([...renderHtmlReport(model, { reportView: view, forPrint: true }).matchAll(/<button|<input/gu)].length, 0);
});

test('a check with thousands of occurrences keeps a bounded number of examples and highlight controls', async () => {
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash }));
  const issue = view.issues.failed[0];
  const total = REPORT_VIEW_ISSUE_DETAIL_LIMIT * 30;
  const source = { ...issue.occurrences[0], outcome: 'failed' };
  issue.occurrences = Array.from({ length: total }, (_, index) => ({
    ...source, occurrenceId: `occ-massa-${index + 1}`, evidenceRefs: index < 5 ? source.evidenceRefs : [],
  }));
  issue.occurrenceIds = issue.occurrences.map(value => value.occurrenceId);
  view.issues = { failed: [issue], alerts: [], humanReview: [], passed: [] };
  deepFreeze(view);
  const started = performance.now();
  const root = renderReportView({ view, document: new Document(), onExport() {}, onHighlightIntent() {} });
  assert.ok(performance.now() - started < 20_000);
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  assert.ok(card.querySelectorAll('[data-report-highlight-control]').length <= 3);
  assert.ok(card.querySelectorAll('[data-report-example]').length <= 3);
  const examples = card.querySelectorAll('[data-report-example]').length;
  const elements = total - 5 + 1;
  assert.match(card.textContent, new RegExp(`${elements} elementos`, 'u'));
  assert.equal(card.querySelector('[data-report-omitted]').getAttribute('data-report-omitted'), String(elements - examples));
  assert.match(card.textContent, /lista completa no CSV/u);
  const html = renderHtmlReport(model, { reportView: view, forPrint: true });
  assert.ok(html.length < 400_000, 'o documento não cresce com o número de ocorrências');
});

// Um mesmo requisito pode ser constatado em vários elementos. Na tela do "Abrir relatório completo" a
// lista continua mostrando cada elemento, mas o texto para copiar é UM só, nomeando todos eles — as
// exportações (HTML, PDF, CSV, JSON) seguem com uma citação por elemento.
function boardEntryWithFourFindings(view) {
  const entry = structuredClone(view.findingsBoard.groups.notMet[0]);
  const base = entry.findings[0];
  entry.findings = ['Saúde', 'Educação', 'Tributos', 'Ouvidoria'].map((name, index) => ({
    ...structuredClone(base),
    occurrenceId: `occ-cartao-${index + 1}`,
    element: `bloco com o texto “${name}”`,
    subject: `ao bloco com o texto “${name}”`,
  }));
  return entry;
}

function deepFreeze(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value) || Object.isFrozen(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) deepFreeze(child, seen);
  return Object.freeze(value);
}

async function boardView({ findings }) {
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash }));
  if (findings) view.findingsBoard.groups.notMet = [boardEntryWithFourFindings(view)];
  // A exportação só aceita a ReportViewV1 congelada, como o próprio buildReportView entrega.
  return { model, summary, view: deepFreeze(view) };
}

async function clickCopy(button) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const copied = [];
  Object.defineProperty(globalThis, 'navigator', {
    value: { clipboard: { writeText: async value => { copied.push(value); } } }, configurable: true, writable: true,
  });
  try {
    button.click();
    await new Promise(resolve => setTimeout(resolve, 0));
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original);
    else delete globalThis.navigator;
  }
  return copied;
}

test('item com quatro constatações: um único texto para citação, abrangendo os quatro elementos', async () => {
  const { view } = await boardView({ findings: true });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  const citations = card.querySelectorAll('[data-findings-citation]');
  assert.equal(citations.length, 1);
  assert.equal(citations[0].getAttribute('data-findings-citation-scope'), 'item');
  const copyButtons = card.querySelectorAll('[data-findings-copy]');
  assert.equal(copyButtons.length, 1);
  const block = card.querySelector('[data-findings-citation-block="item"]');
  assert.equal(block.querySelector('[data-findings-citation]'), citations[0]);
  assert.equal(block.querySelector('[data-findings-copy]'), copyButtons[0]);
  for (const name of ['Saúde', 'Educação', 'Tributos', 'Ouvidoria']) assert.ok(citations[0].textContent.includes(`“${name}”`), name);
  assert.match(citations[0].textContent, /foram constatadas 4 ocorrências em desacordo com o art\. 6º, III e parágrafo único; art\. 7º, caput; e art\. 39, VIII, da Lei nº 8\.078\/1990, c\/c o item 5\.1\.1 \(Indicador de foco visível, requisito\) da ABNT NBR 17225:2025/u);
  assert.equal((citations[0].textContent.match(/verificação automática da ferramenta Audita Acessibilidade/gu) ?? []).length, 1);
  assert.doesNotMatch(citations[0].textContent, /SHA-256|Evidência|ev-control|ev-full/u, 'o texto para citação não traz IDs internos nem impressões digitais');
  const copied = await clickCopy(copyButtons[0]);
  assert.deepEqual(copied, [citations[0].textContent]);
  assert.equal(copyButtons[0].textContent, 'Texto copiado');
});

test('item com uma constatação só: o texto para citação é o da própria constatação', async () => {
  const { view } = await boardView({ findings: false });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const card = root.querySelector('[data-report-item-card="5.1.1"]');
  const citations = card.querySelectorAll('[data-findings-citation]');
  assert.equal(citations.length, 1);
  assert.equal(citations[0].textContent, view.findingsBoard.groups.notMet[0].findings[0].citation);
  const copy = card.querySelectorAll('[data-findings-copy]');
  assert.equal(copy.length, 1);
  assert.equal(copy[0].textContent, 'Copiar texto para citação');
  const copied = await clickCopy(copy[0]);
  assert.deepEqual(copied, [citations[0].textContent]);
});

test('a exportação entregue traz o MESMO texto consolidado por item, também no PDF', async () => {
  const { model, view } = await boardView({ findings: true });
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    assert.equal((html.match(/data-findings-citation=""/gu) ?? []).length, 1, `forPrint=${forPrint}`);
    assert.match(html, /foram constatadas 4 ocorrências/u);
    assert.equal(/data-findings-copy/u.test(html), !forPrint, 'o botão de copiar só existe na tela');
  }
});

function escapeForAssertion(value) {
  return value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;');
}

// 1.2.1: o botão do texto das constatações fica em “Baixar relatório”, no padrão das outras opções, e
// baixa o texto montado dos MESMOS cartões desta tela.
async function clickCitationDownload(button) {
  const created = [];
  const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL, setTimeout: globalThis.setTimeout };
  URL.createObjectURL = blob => { created.push(blob); return `blob:teste-${created.length}`; };
  URL.revokeObjectURL = () => {};
  globalThis.setTimeout = () => 0;
  try { button.click(); } finally {
    URL.createObjectURL = originals.create; URL.revokeObjectURL = originals.revoke; globalThis.setTimeout = originals.setTimeout;
  }
  return Promise.all(created.map(async blob => ({ type: blob.type, text: await blob.text() })));
}

test('“Baixar texto das constatações (TXT)” fica junto dos formatos e baixa um parágrafo por cartão com citação', async () => {
  const { view } = await boardView({ findings: true });
  const calls = [];
  const root = renderReportView({ view, document: new Document(), onExport: options => calls.push(options) });
  const group = root.querySelector('[data-report-export-formats]');
  const option = group.querySelector('[data-report-citation-text-option]');
  assert.ok(option, 'a opção fica no grupo “Baixar relatório”');
  assert.equal(option.getAttribute('class'), 'export-format-option');
  const button = option.querySelector('button[data-report-citation-text-download]');
  assert.equal(button.textContent, 'Baixar texto das constatações (TXT)');
  assert.notEqual(button.disabled, true);
  const help = root.querySelector(`[id="${button.getAttribute('aria-describedby')}"]`);
  assert.equal(help.textContent, 'Texto para citação de cada desconformidade, para colar em ofício, notificação ou auto.');
  const result = option.querySelector('[data-report-citation-text-result]');
  assert.equal(result.getAttribute('aria-live'), 'polite');
  // Não é um quinto formato da exportação do worker.
  assert.equal(root.querySelectorAll('button[data-report-export-format]').length, 4);
  const files = await clickCitationDownload(button);
  assert.deepEqual(calls, [], 'o TXT não passa pela exportação do worker');
  assert.equal(files.length, 1);
  assert.equal(files[0].type, 'text/plain;charset=utf-8');
  const cards = root.querySelectorAll('[data-report-item-card]').filter(card => card.querySelector('[data-findings-citation]'));
  const paragraphs = files[0].text.trimEnd().split('\n\n').slice(1);
  assert.equal(paragraphs.length, cards.length);
  for (const [index, card] of cards.entries()) {
    const ref = card.querySelector('[data-report-item-ref]').getAttribute('data-report-item-ref');
    const citation = card.querySelector('[data-findings-citation]').textContent;
    assert.equal(paragraphs[index], `Conforme item ${ref} do Relatório de acessibilidade digital gerado pela ferramenta Audita Acessibilidade, ${citation.charAt(0).toLocaleLowerCase('pt-BR')}${citation.slice(1)}`);
  }
  assert.match(files[0].text, /^Constatações de desconformidade — texto para citação\nRelatório de acessibilidade digital — Audita Acessibilidade /u);
  assert.match(result.textContent, /^Download do texto iniciado, com \d+ constataç(ão|ões)\. Confira a pasta de downloads do navegador\.$/u);
});

test('a pílula “Item 3.N do relatório” abre a linha de pílulas de cada cartão de não conformidade da tela', async () => {
  const { view } = await boardView({ findings: true });
  const root = renderReportView({ view, document: new Document(), onExport() {} });
  const cards = root.querySelector('[data-report-findings]').querySelectorAll('[data-report-item-card]');
  assert.ok(cards.length > 0);
  for (const [index, card] of cards.entries()) {
    const first = card.querySelector('[data-report-card-pills]').children[0];
    assert.equal(first.getAttribute('data-report-item-ref'), `3.${index + 1}`);
    assert.equal(first.textContent, `Item 3.${index + 1} do relatório`);
  }
  // Suspeitas e resultados positivos não são numerados.
  assert.equal(root.querySelectorAll('[data-report-item-ref]').length, cards.length);
});

test('sem desconformidade com texto para citação, o botão do TXT fica desabilitado com o motivo visível', async () => {
  const { model, summary } = await fixture();
  const view = structuredClone(buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash }));
  view.findingsBoard.groups.notMet = [];
  const root = renderReportView({ view: deepFreeze(view), document: new Document(), onExport() {} });
  const button = root.querySelector('button[data-report-citation-text-download]');
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute('aria-disabled'), 'true');
  const reason = root.querySelector('[data-report-citation-text-unavailable]');
  assert.equal(reason.textContent, 'Nenhuma desconformidade com texto para citação nesta auditoria.');
  assert.match(button.getAttribute('aria-describedby'), /export-citation-text-unavailable/u);
});
