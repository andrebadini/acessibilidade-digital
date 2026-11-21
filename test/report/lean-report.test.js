import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { REPORT_CSS } from '../../src/core/report/report.css.js';
import {
  buildLeanReportTree, createLeanImageRegistry, h, leanTreeToHtml, LEAN_EXAMPLES_PER_ITEM, LEAN_PRIORITY_LIMIT, LEAN_SECTION_TITLES,
  projectLeanReport, shortSelector,
} from '../../src/core/report/lean-report.js';

function cardIssue(index, { impact = 'serious', itemId = `5.8.${index + 1}`, occurrences = 1, classification = 'requirement' } = {}) {
  return {
    checkKey: `check-${index}`, pageId: 'page-1', engine: 'audita-core', ruleId: `rule-${index}`,
    title: `Verificação ${index}`, originalOutcome: 'failed', displayOutcome: 'failed', classification,
    impact, wcag: ['4.1.2'], abntItemIds: [itemId], context: null, occurrenceIds: [], accessibleName: null,
    announcement: null, remediation: 'Corrija o elemento.',
    plainLanguage: { impact: '', observed: [], correction: '' },
    occurrences: Array.from({ length: occurrences }, (_value, occurrence) => ({
      occurrenceId: `occ-${index}-${occurrence}`, itemId, outcome: 'failed', classification, impact,
      justification: 'O elemento não tem nome.', evidenceRefs: [`ev-${index}-${occurrence}`], source: {},
      decision: null, legalReference: null, remediation: null,
    })),
  };
}

function viewWith(issues) {
  const evidence = issues.flatMap(issue => issue.occurrences.map(occurrence => ({
    evidenceId: occurrence.evidenceRefs[0], kind: 'element', pageId: 'page-1', nodeId: occurrence.occurrenceId,
    selector: { css: 'html > body > main > section:nth-of-type(3) > div > button' },
    snippet: '<button></button>', accessibility: { role: 'button', name: '', visibleText: '' },
  })));
  return {
    version: 1, auditId: 'a', timezone: 'UTC',
    filters: { impact: [{ id: 'serious', count: issues.length }] },
    executive: {
      identity: { finalUrl: 'https://exemplo.test/', completedAt: '2026-11-20T12:00:00.000Z', status: 'complete' },
      status: 'complete', pages: [{ pageId: 'page-1' }], limitations: [], limitationClauses: [],
      coverage: { status: 'available', percent: '50%', numerator: 1, denominator: 2 },
      counts: { errors: { checkKeys: issues.length, occurrences: 1 }, alerts: { checkKeys: 0, occurrences: 0 }, humanReview: { checkKeys: 0, occurrences: 0 }, positive: { checkKeys: 0, occurrences: 0 } },
    },
    issues: { failed: issues, alerts: [], humanReview: [], passed: [] },
    checklist: [], technicalEvidence: evidence, readerMaps: [], keyboardMaps: [],
    methodology: { methodology: { name: 'M', coreRuleCount: 1, supplementalRuleCount: 0, itemCount: 146 }, versions: { extension: '1.2.0' }, viewport: {}, normative: { sources: [] } },
    matrix: [], reviewHistory: [], tabReading: { rows: [], progress: { total: 0, answered: 0 } }, findingsBoard: null,
  };
}

test('as oito partes têm os mesmos sete títulos de seção depois do cabeçalho', () => {
  assert.deepEqual(LEAN_SECTION_TITLES, ['Resumo', 'O que corrigir primeiro', 'Constatações por item da ABNT', 'Revisão humana',
    'Mapas de leitura e de teclado', 'Matriz ABNT NBR 17225', 'Método e limites']);
});

test('“O que corrigir primeiro” traz no máximo cinco itens, por impacto e depois por número de elementos', () => {
  const issues = [
    cardIssue(0, { impact: 'moderate', occurrences: 9 }), cardIssue(1, { impact: 'critical', occurrences: 1 }),
    cardIssue(2, { impact: 'critical', occurrences: 4 }), cardIssue(3, { impact: 'serious' }), cardIssue(4, { impact: 'minor' }),
    cardIssue(5, { impact: 'serious', occurrences: 2 }), cardIssue(6, { impact: 'minor', occurrences: 3 }),
  ];
  const data = projectLeanReport(viewWith(issues));
  assert.equal(data.priorities.length, LEAN_PRIORITY_LIMIT);
  assert.deepEqual(data.priorities.map(card => card.itemId), ['5.8.3', '5.8.2', '5.8.6', '5.8.4', '5.8.1']);
});

test('um cartão por item, com até três exemplos e a contagem dos outros elementos', () => {
  const data = projectLeanReport(viewWith([cardIssue(0, { occurrences: 40 })]));
  const [card] = data.findings;
  assert.equal(card.examples.length, LEAN_EXAMPLES_PER_ITEM);
  assert.equal(card.elementCount, 40);
  assert.equal(card.moreElements, 37);
  assert.equal(card.examples[0].selector, '… > div > button');
  assert.equal(card.fix, 'Corrija o elemento.', 'sem orientação específica do item, vale a orientação da regra');
});

test('o seletor curto mostra só os dois últimos passos e não passa de 72 caracteres', () => {
  assert.equal(shortSelector('html > body > main > a'), '… > main > a');
  assert.equal(shortSelector('#buscar'), '#buscar');
  assert.equal(shortSelector(''), '');
  assert.ok(shortSelector(`html > body > ${'div.x'.repeat(40)} > ${'span.y'.repeat(40)}`).length <= 72);
});

test('a árvore escapa texto e atributos e cada PNG entra uma vez no registro', () => {
  assert.equal(leanTreeToHtml(h('p', { title: '"<x>"', hidden: true, skip: null }, '<b>&</b>', 3)),
    '<p title="&quot;&lt;x&gt;&quot;" hidden>&lt;b&gt;&amp;&lt;/b&gt;3</p>');
  const images = createLeanImageRegistry();
  const first = images.reference('data:image/png;base64,AAAA', { width: 2, height: 2 });
  assert.equal(images.reference('data:image/png;base64,AAAA', { width: 2, height: 2 }), first);
  assert.equal(images.count(), 1);
  assert.match(leanTreeToHtml(images.tree()), /<image id="report-image-1" href="data:image\/png;base64,AAAA"/u);
});

test('a folha da tela repete o bloco do relatório entregue, byte a byte', async () => {
  const css = await readFile(new URL('../../src/review/review.css', import.meta.url), 'utf8');
  const block = text => text.slice(text.indexOf('/* lean:start'), text.indexOf('/* lean:end */'));
  assert.ok(block(REPORT_CSS).length > 1000);
  assert.equal(block(css), block(REPORT_CSS));
  assert.doesNotMatch(REPORT_CSS, /url\(|@import|style=/u);
});

test('cada texto embutido tem o hash de CSP certo, inclusive a folha do renderizador anterior', async () => {
  const { assertReportCssHashConsistent } = await import('../../scripts/report-css-hash.mjs');
  const { REPORT_CSS_CSP_HASH } = await import('../../src/core/report/report.css.js');
  const { LEGACY_REPORT_CSS, LEGACY_REPORT_CSS_CSP_HASH } = await import('../../src/core/report/legacy-report.css.js');
  const { REPORT_VIEW_SCRIPT, REPORT_VIEW_SCRIPT_CSP_HASH } = await import('../../src/core/report/report-view-script.js');
  assert.equal(assertReportCssHashConsistent(REPORT_CSS, REPORT_CSS_CSP_HASH), REPORT_CSS_CSP_HASH);
  assert.equal(assertReportCssHashConsistent(LEGACY_REPORT_CSS, LEGACY_REPORT_CSS_CSP_HASH), LEGACY_REPORT_CSS_CSP_HASH);
  assert.equal(assertReportCssHashConsistent(REPORT_VIEW_SCRIPT, REPORT_VIEW_SCRIPT_CSP_HASH), REPORT_VIEW_SCRIPT_CSP_HASH);
});

test('um positivo de item que também tem falha continua na lista, com a nota “há também falha neste item”', () => {
  const failed = cardIssue(0, { itemId: '5.2.1' });
  const passedSame = { ...cardIssue(1, { itemId: '5.2.1' }), title: 'Outra verificação do 5.2.1', displayOutcome: 'passed', originalOutcome: 'passed' };
  passedSame.occurrences = passedSame.occurrences.map(occurrence => ({ ...occurrence, outcome: 'passed' }));
  const passedOther = { ...cardIssue(2, { itemId: '5.3.1' }), displayOutcome: 'passed', originalOutcome: 'passed' };
  passedOther.occurrences = passedOther.occurrences.map(occurrence => ({ ...occurrence, outcome: 'passed' }));
  const view = viewWith([failed]);
  view.issues.passed = [passedSame, passedOther];
  view.technicalEvidence.push(...[passedSame, passedOther].flatMap(issue => issue.occurrences.map(occurrence => ({
    evidenceId: occurrence.evidenceRefs[0], kind: 'element', pageId: 'page-1', nodeId: occurrence.occurrenceId,
    selector: { css: 'img' }, snippet: '<img>', accessibility: { role: 'img', name: '', visibleText: '' },
  }))));
  const data = projectLeanReport(view);
  assert.deepEqual(data.positives.map(card => [card.itemId, card.alsoIn]), [['5.2.1', 'failed'], ['5.3.1', null]]);
  assert.deepEqual(data.findings.map(card => card.itemId), ['5.2.1']);
  const html = leanTreeToHtml(buildLeanReportTree(view, { mode: 'html', images: createLeanImageRegistry() }).sections[2]);
  assert.match(html, /data-report-also="failed"[^>]*>.*5\.2\.1 .*há também falha neste item<\/a>/su);
  assert.match(html, /href="#item-5-2-1">há também falha neste item/u);
  assert.equal((html.match(/data-report-also=/gu) ?? []).length, 1, 'o positivo sem falha no mesmo item fica sem nota');
});

test('orientação em duas frases: a primeira é o que foi encontrado e só o restante vai em “Como corrigir”', () => {
  const issue = cardIssue(0, { itemId: '5.1.13', impact: 'critical' });
  issue.remediation = 'Os links deste bloco só aparecem com o mouse, e o teclado (TAB) não chega até eles. '
    + 'Torne o bloco focável para abrir o conteúdo, ou mostre o conteúdo também com o foco.';
  const view = viewWith([issue]);
  // O quadro só tem a frase genérica quando a regra não deixou descrição legível do que observou.
  view.findingsBoard = {
    scoreboard: { notMet: 1, met: 0, notApplicable: 0, pending: 0 },
    groups: {
      notMet: [{ itemId: '5.1.13', title: 'Acessibilidade por teclado parcial', method: 'verificação automática',
        findings: [{ occurrenceId: 'occ-0-0', source: 'automatic', element: 'bloco',
          text: 'A verificação automática registrou falha neste requisito.', citation: 'Texto para citação.' }] }],
      met: [], notApplicable: [], pending: [],
    },
    recommendations: { failed: 0, passed: 0, inapplicable: 0, pending: 0 }, legalParagraph: '',
  };
  const [card] = projectLeanReport(view).findings;
  assert.equal(card.found, 'Os links deste bloco só aparecem com o mouse, e o teclado (TAB) não chega até eles.');
  assert.equal(card.fix, 'Torne o bloco focável para abrir o conteúdo, ou mostre o conteúdo também com o foco.');
  assert.notEqual(card.found, card.fix);
});
