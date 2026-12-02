import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildFindingsCitationText, FINDINGS_CITATION_TEXT_EMPTY, FINDINGS_CITATION_TEXT_TITLE, findingsCitationParagraphs,
} from '../../src/core/report/findings-citation-text.js';
import { buildLeanReportTree, leanTreeToHtml, LEAN_FINDINGS_SECTION_NUMBER, projectLeanReport } from '../../src/core/report/lean-report.js';

// Texto das constatações (1.2.1): um parágrafo por cartão da seção 3 com texto para citação, cada um com
// o número do SEU cartão (3.1, 3.2, …), e um cabeçalho curto que identifica o relatório.

const INSTANT = '20/11/2026, 09:00:00 (UTC)';
const PAGE = 'https://exemplo.test/';

function cardIssue(index, { itemId = `5.8.${index + 1}`, impact = 'serious' } = {}) {
  return {
    checkKey: `check-${index}`, pageId: 'page-1', engine: 'audita-core', ruleId: `rule-${index}`,
    title: `Verificação ${index}`, originalOutcome: 'failed', displayOutcome: 'failed', classification: 'requirement',
    impact, wcag: ['4.1.2'], abntItemIds: [itemId], context: null, occurrenceIds: [], accessibleName: null,
    announcement: null, remediation: 'Corrija o elemento.',
    plainLanguage: { impact: '', observed: [], correction: '' },
    occurrences: [{
      occurrenceId: `occ-${index}`, itemId, outcome: 'failed', classification: 'requirement', impact,
      justification: 'O elemento não tem nome.', evidenceRefs: [`ev-${index}`], source: {},
      decision: null, legalReference: null, remediation: null,
    }],
  };
}

function boardEntry(itemId, citation) {
  return { itemId, title: `Título ${itemId}`, findings: [{ citation, text: 'O elemento não tem nome.', source: 'automatic' }] };
}

function viewWith(issues, board, { pages = 1 } = {}) {
  return {
    version: 1, auditId: 'a', timezone: 'UTC',
    filters: { impact: [{ id: 'serious', count: issues.length }] },
    executive: {
      identity: { finalUrl: PAGE, completedAt: '2026-11-20T09:00:00.000Z', status: 'complete' },
      status: 'complete', pages: Array.from({ length: pages }, (_value, index) => ({ pageId: `page-${index + 1}` })), limitations: [], limitationClauses: [],
      coverage: { status: 'available', percent: '50%', numerator: 1, denominator: 2 },
      counts: { errors: { checkKeys: issues.length, occurrences: 1 }, alerts: { checkKeys: 0, occurrences: 0 }, humanReview: { checkKeys: 0, occurrences: 0 }, positive: { checkKeys: 0, occurrences: 0 } },
    },
    issues: { failed: issues, alerts: [], humanReview: [], passed: [] },
    checklist: [], technicalEvidence: [], readerMaps: [], keyboardMaps: [],
    methodology: { methodology: { name: 'M', coreRuleCount: 1, supplementalRuleCount: 0, itemCount: 146 }, versions: { extension: '1.2.1' }, viewport: {}, normative: { sources: [] } },
    matrix: [], reviewHistory: [], tabReading: { rows: [], progress: { total: 0, answered: 0 } },
    findingsBoard: { groups: { notMet: board } },
  };
}

const AUTOMATIC = `Em ${INSTANT}, na página ${PAGE}, constatou-se, em relação ao botão sem nome, que o elemento não tem nome (verificação automática da ferramenta Audita Acessibilidade). Situação em desacordo com o art. 6º, III e parágrafo único; art. 7º, caput; e art. 39, VIII, da Lei nº 8.078/1990, c/c o item 5.8.1 (Título 5.8.1, requisito) da ABNT NBR 17225:2025.`;
const CONSOLIDATED = `Foram constatadas 2 ocorrências em desacordo com o art. 6º, III e parágrafo único; art. 7º, caput; e art. 39, VIII, da Lei nº 8.078/1990, c/c o item 5.8.3 (Título 5.8.3, requisito) da ABNT NBR 17225:2025: (1) …; (2) ….`;

test('os cartões da seção 3 são numerados 3.1, 3.2, … na ordem em que aparecem', () => {
  assert.equal(LEAN_FINDINGS_SECTION_NUMBER, 3);
  const data = projectLeanReport(viewWith([cardIssue(2), cardIssue(0), cardIssue(1)], []));
  assert.deepEqual(data.findings.map(card => [card.itemId, card.reportItemRef]), [['5.8.1', '3.1'], ['5.8.2', '3.2'], ['5.8.3', '3.3']]);
});

test('a pílula “Item 3.N do relatório” abre a linha de pílulas do cartão, na tela, no HTML e no PDF', () => {
  const view = viewWith([cardIssue(0), cardIssue(1)], [boardEntry('5.8.1', AUTOMATIC)]);
  for (const mode of ['app', 'html', 'print']) {
    const html = leanTreeToHtml(buildLeanReportTree(view, { mode }).sections[2]);
    const pills = [...html.matchAll(/<p class="pill-row" data-report-card-pills="">(<span[^>]*>[^<]*<\/span>)/gu)].map(match => match[1]);
    assert.deepEqual(pills, [
      '<span class="pill pill--ref" data-report-item-ref="3.1">Item 3.1 do relatório</span>',
      '<span class="pill pill--ref" data-report-item-ref="3.2">Item 3.2 do relatório</span>',
    ], mode);
    // O item da ABNT continua na sua pílula própria; o número do relatório não o substitui.
    assert.ok(html.includes('>ABNT 5.8.1<'), mode);
    // Só os cartões de não conformidades e alertas ganham número: nada além dessa pílula.
    assert.equal((html.match(/data-report-item-ref=/gu) ?? []).length, 2, mode);
  }
});

test('cada parágrafo começa com a remissão ao relatório e segue com o texto para citação, com inicial minúscula', () => {
  const data = projectLeanReport(viewWith([cardIssue(0), cardIssue(1), cardIssue(2)],
    [boardEntry('5.8.1', AUTOMATIC), boardEntry('5.8.3', CONSOLIDATED)]));
  const paragraphs = findingsCitationParagraphs(data);
  // O cartão 3.2 não tem texto para citação: é pulado e o seguinte mantém o número do SEU cartão.
  assert.deepEqual(paragraphs.map(paragraph => paragraph.reportItemRef), ['3.1', '3.3']);
  assert.equal(paragraphs[0].text, `Conforme item 3.1 do Relatório de acessibilidade digital gerado pela ferramenta Audita Acessibilidade, em ${INSTANT}, na página ${PAGE}, constatou-se, em relação ao botão sem nome, que o elemento não tem nome (verificação automática da ferramenta Audita Acessibilidade). Situação em desacordo com o art. 6º, III e parágrafo único; art. 7º, caput; e art. 39, VIII, da Lei nº 8.078/1990, c/c o item 5.8.1 (Título 5.8.1, requisito) da ABNT NBR 17225:2025.`);
  assert.ok(paragraphs[1].text.startsWith('Conforme item 3.3 do Relatório de acessibilidade digital gerado pela ferramenta Audita Acessibilidade, foram constatadas 2 ocorrências em desacordo com o art. 6º'), paragraphs[1].text);
});

test('o arquivo traz o cabeçalho curto e os parágrafos separados por uma linha em branco', () => {
  const data = projectLeanReport(viewWith([cardIssue(0), cardIssue(1), cardIssue(2)],
    [boardEntry('5.8.1', AUTOMATIC), boardEntry('5.8.3', CONSOLIDATED)]));
  const { text, count } = buildFindingsCitationText(data);
  assert.equal(count, 2);
  const [head, ...blocks] = text.trimEnd().split('\n\n');
  assert.deepEqual(head.split('\n'), [
    FINDINGS_CITATION_TEXT_TITLE,
    'Relatório de acessibilidade digital — Audita Acessibilidade 1.2.1',
    `Página avaliada: ${PAGE}`,
    `Data da auditoria: ${data.header.completedAtLabel}`,
    'Os itens citados (3.1, 3.2, …) são os cartões da seção 3 do relatório (HTML ou PDF) baixado desta mesma auditoria. Quem usa o texto confere e adapta.',
  ]);
  assert.equal(FINDINGS_CITATION_TEXT_TITLE, 'Constatações de desconformidade — texto para citação');
  assert.deepEqual(blocks.map(block => block.slice(0, 18)), ['Conforme item 3.1 ', 'Conforme item 3.3 ']);
  assert.ok(text.endsWith('\n') && !text.endsWith('\n\n'), 'termina com uma quebra de linha só');
  // Sem hash nem IDs internos (auditoria, ocorrência, evidência).
  assert.doesNotMatch(text, /SHA-256|sha256|occ-|ev-\d|auditId/iu);
});

test('várias páginas: o cabeçalho repete o “Página avaliada” do relatório', () => {
  const data = projectLeanReport(viewWith([cardIssue(0)], [boardEntry('5.8.1', AUTOMATIC)], { pages: 3 }));
  assert.match(buildFindingsCitationText(data).text, /^Página avaliada: https:\/\/exemplo\.test\/ e mais 2 páginas$/mu);
});

test('sem constatação com texto para citação, o arquivo fica vazio e o motivo é o da tela', () => {
  assert.deepEqual({ ...buildFindingsCitationText(projectLeanReport(viewWith([cardIssue(0)], []))) }, { text: '', count: 0 });
  assert.deepEqual({ ...buildFindingsCitationText(projectLeanReport(viewWith([], []))) }, { text: '', count: 0 });
  assert.deepEqual({ ...buildFindingsCitationText(null) }, { text: '', count: 0 });
  assert.equal(FINDINGS_CITATION_TEXT_EMPTY, 'Nenhuma desconformidade com texto para citação nesta auditoria.');
});
