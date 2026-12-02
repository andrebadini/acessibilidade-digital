import assert from 'node:assert/strict';
import test from 'node:test';

import { SAMPLE_AUDIT } from '../../fixtures/audits/sample-audit.js';
import { buildFindingsBoard, citationParagraph, consolidatedCitationParagraph } from '../../src/core/report/findings-board.js';

const ITEM = { id: '5.1.13', title: 'Acessibilidade por teclado parcial' };
const INSTANT = '15/10/2026, 12:33:48 (America/Cuiaba, UTC−04:00)';
const PAGE = 'http://www.vila-aurora.example/';
const FAILURE = 'A verificação automática registrou falha neste requisito.';

function automatic(subject, overrides = {}) {
  return {
    occurrenceId: `occ-${subject}`,
    source: 'automatic',
    pageUrl: PAGE,
    element: subject,
    subject,
    text: FAILURE,
    observedAtLabel: INSTANT,
    evaluator: null,
    decidedAtLabel: null,
    evidence: ['ev-full (SHA-256 24d69243a1bdd799…)'],
    ...overrides,
  };
}

function human(text, overrides = {}) {
  return {
    occurrenceId: `occ-human-${text.slice(0, 8)}`,
    source: 'human',
    pageUrl: PAGE,
    element: null,
    subject: 'à página',
    text,
    observedAtLabel: INSTANT,
    evaluator: 'Pessoa revisora',
    decidedAtLabel: '15/10/2026, 12:40:00 (America/Cuiaba, UTC−04:00)',
    evidence: ['ev-full (SHA-256 24d69243a1bdd799…)'],
    ...overrides,
  };
}

test('quatro constatações na mesma página e instante: um parágrafo só, com os quatro elementos nomeados', () => {
  const findings = [
    automatic('ao bloco com o texto “Saúde Consultas e vacinas”'),
    automatic('ao bloco com o texto “Educação Matrículas e escolas”'),
    automatic('ao bloco com o texto “Tributos IPTU e certidões”'),
    automatic('ao bloco com o texto “Ouvidoria Reclamações e sugestões”'),
  ];
  const text = consolidatedCitationParagraph({ item: ITEM, findings });
  assert.ok(text.startsWith(`Em ${INSTANT}, na página ${PAGE}, foram constatadas 4 ocorrências em desacordo com o art. 6º, III e parágrafo único; art. 7º, caput; e art. 39, VIII, da Lei nº 8.078/1990, c/c o item 5.1.13 (Acessibilidade por teclado parcial, requisito) da ABNT NBR 17225:2025: `), text.slice(0, 220));
  // Cada elemento continua citado nominalmente, no mesmo item numerado.
  for (const subject of ['“Saúde Consultas e vacinas”', '“Educação Matrículas e escolas”', '“Tributos IPTU e certidões”', '“Ouvidoria Reclamações e sugestões”']) {
    assert.ok(text.includes(subject), `o elemento ${subject} precisa ser citado`);
  }
  assert.equal(text.includes('(2) '), false, 'o texto repetido não vira uma segunda ocorrência');
  assert.equal((text.match(/verificação automática da ferramenta Audita Acessibilidade/gu) ?? []).length, 1);
  assert.equal(text.includes('(1) '), false, 'com uma só constatação repetida, não há numeração');
  assert.match(text, /: em relação ao bloco com o texto “Saúde Consultas e vacinas”, ao bloco com o texto “Educação Matrículas e escolas”, ao bloco com o texto “Tributos IPTU e certidões” e ao bloco com o texto “Ouvidoria Reclamações e sugestões”, a verificação automática registrou falha neste requisito \(verificação automática da ferramenta Audita Acessibilidade\)\.$/u);
  // 1.2.0: o texto para citação não carrega IDs internos nem impressões digitais das evidências.
  assert.doesNotMatch(text, /ev-full|SHA-256|Evidência/u);
});

test('páginas diferentes: cada ocorrência leva a sua página e o seu instante', () => {
  const text = consolidatedCitationParagraph({ item: ITEM, findings: [
    automatic('ao bloco com o texto “Saúde”'),
    automatic('ao bloco com o texto “Educação”', { pageUrl: 'http://www.vila-aurora.example/servicos', observedAtLabel: '15/10/2026, 12:35:00 (America/Cuiaba, UTC−04:00)' }),
  ] });
  assert.match(text, /^Foram constatadas 2 ocorrências em desacordo com o art\. 6º, III e parágrafo único; art\. 7º, caput; e art\. 39, VIII, da Lei nº 8\.078\/1990, c\/c o item 5\.1\.13 \(Acessibilidade por teclado parcial, requisito\) da ABNT NBR 17225:2025: /u);
  assert.ok(text.includes(`(1) na página ${PAGE}, em ${INSTANT}, em relação ao bloco com o texto “Saúde”`));
  assert.ok(text.includes('(2) na página http://www.vila-aurora.example/servicos, em 15/10/2026, 12:35:00 (America/Cuiaba, UTC−04:00), em relação ao bloco com o texto “Educação”'));
  assert.equal(text.includes(`${INSTANT}, na página`), false, 'sem contexto único, o instante não abre o parágrafo');
});

test('constatações automáticas de textos diferentes viram ocorrências separadas', () => {
  const text = consolidatedCitationParagraph({ item: ITEM, findings: [
    automatic('ao bloco com o texto “Saúde”'),
    automatic('ao link “Agendar consulta”', { text: 'O contraste medido está abaixo do mínimo. ' }),
  ] });
  assert.match(text, /\(1\) em relação ao bloco com o texto “Saúde”/u);
  assert.match(text, /\(2\) em relação ao link “Agendar consulta”, o contraste medido está abaixo do mínimo \(verificação automática da ferramenta Audita Acessibilidade\)/u);
});

test('elementos com o mesmo nome não somem: o nome aparece uma vez, com a quantidade', () => {
  const text = consolidatedCitationParagraph({ item: ITEM, findings: [
    automatic('ao botão sem nome', { text: 'O elemento não tem nome que o leitor de tela possa anunciar.', evidence: ['ev-1'] }),
    automatic('ao botão sem nome', { text: 'O elemento não tem nome que o leitor de tela possa anunciar.', evidence: ['ev-2'] }),
    automatic('ao botão sem nome', { text: 'O elemento não tem nome que o leitor de tela possa anunciar.', evidence: ['ev-3'] }),
  ] });
  assert.match(text, /foram constatadas 3 ocorrências/u);
  assert.equal((text.match(/ao botão sem nome/gu) ?? []).length, 1, 'o mesmo nome não se repete na frase');
  assert.match(text, /em relação ao botão sem nome \(3 elementos\), o elemento não tem nome que o leitor de tela possa anunciar \(verificação automática da ferramenta Audita Acessibilidade\)\./u);
  assert.doesNotMatch(text, /ev-1|ev-2|ev-3|Evidências/u, 'os IDs internos ficam no JSON');
});

test('revisão humana e verificação automática no mesmo parágrafo, com o texto de cada uma', () => {
  const text = consolidatedCitationParagraph({ item: ITEM, findings: [
    automatic('ao bloco com o texto “Saúde”'),
    human('Os cartões de serviço abrem menus só quando o mouse passa por cima.', { element: 'bloco com o texto “Serviços”' }),
    human('Duas áreas ficaram sem caixa numerada.', { evidence: ['ev-other (SHA-256 aaaa…)'] }),
  ] });
  assert.match(text, /foram constatadas 3 ocorrências/u);
  assert.match(text, /\(2\) em revisão humana registrada por Pessoa revisora em 15\/10\/2026, 12:40:00 \(America\/Cuiaba, UTC−04:00\), a constatação “Os cartões de serviço abrem menus só quando o mouse passa por cima\.”, no elemento bloco com o texto “Serviços”/u);
  assert.match(text, /\(3\) em revisão humana registrada por Pessoa revisora em 15\/10\/2026, 12:40:00 \(America\/Cuiaba, UTC−04:00\), a constatação “Duas áreas ficaram sem caixa numerada\.”\.$/u);
  assert.equal(text.includes('a constatação “Duas áreas ficaram sem caixa numerada.”, no elemento'), false);
});

test('o texto para citação não cita evidências por ID nem por impressão digital, mesmo quando a constatação as traz', () => {
  const text = consolidatedCitationParagraph({ item: ITEM, findings: [
    automatic('ao bloco com o texto “Saúde”', { evidence: ['ev-full (SHA-256 24d…)'] }),
    automatic('ao link “Agendar consulta”', { text: 'Texto diferente.', evidence: ['ev-second (SHA-256 bb…)', 'ev-full (SHA-256 24d…)'] }),
  ] });
  assert.doesNotMatch(text, /ev-full|ev-second|SHA-256|Evidência/u);
  assert.match(text, /\(2\) em relação ao link “Agendar consulta”, texto diferente \(verificação automática da ferramenta Audita Acessibilidade\)\.$/u);
  const board = buildFindingsBoard(SAMPLE_AUDIT);
  const finding = board.groups.notMet.find(value => value.itemId === '5.1.1').findings[0];
  assert.doesNotMatch(finding.citation, /SHA-256|ev-control|ev-full|Evidência/u);
  assert.deepEqual(finding.evidence, finding.evidenceIds, 'as referências continuam nos dados do quadro, sem impressão digital');
});

test('uma constatação só continua com o texto de citationParagraph, sem passar pela consolidação', () => {
  const board = buildFindingsBoard(SAMPLE_AUDIT);
  const entry = board.groups.notMet.find(value => value.itemId === '5.1.1');
  assert.equal(entry.findings.length, 1);
  assert.equal(citationParagraph({ item: { id: entry.itemId, title: entry.title }, finding: entry.findings[0] }), entry.findings[0].citation);
  assert.match(entry.findings[0].citation, /constatou-se, em relação/u);
});

test('sem constatações não há parágrafo', () => {
  assert.equal(consolidatedCitationParagraph({ item: ITEM, findings: [] }), '');
  assert.equal(consolidatedCitationParagraph({ item: ITEM }), '');
});

// 1.2.1: o texto para citação nomeia o fundamento do CDC, combinado (c/c) com o item da norma, numa
// frase só, a mesma na citação simples e na consolidada.
const CDC = 'art. 6º, III e parágrafo único; art. 7º, caput; e art. 39, VIII, da Lei nº 8.078/1990';

test('a citação simples termina com os artigos do CDC c/c o item da norma', async () => {
  const { CONSUMER_CITATION_ARTICLES } = await import('../../src/core/legal/consumer-basis.js');
  assert.equal(CONSUMER_CITATION_ARTICLES, CDC);
  const norm = `Situação em desacordo com o ${CDC}, c/c o item 5.1.13 (Acessibilidade por teclado parcial, requisito) da ABNT NBR 17225:2025.`;
  const automaticText = citationParagraph({ item: ITEM, finding: automatic('ao link “Agendar”') });
  assert.ok(automaticText.endsWith(` ${norm}`), automaticText);
  assert.match(automaticText, /^Em 15\/10\/2026, 12:33:48 .*, na página http:\/\/www\.vila-aurora\.example\/, constatou-se, em relação ao link “Agendar”, que /u);
  const humanText = citationParagraph({ item: ITEM, finding: human('O menu não abre pelo teclado.') });
  assert.ok(humanText.endsWith(` ${norm}`), humanText);
  // A frase antiga (só o item da norma) não volta.
  assert.doesNotMatch(`${automaticText} ${humanText}`, /em desacordo com o item/u);
});

test('a citação consolidada também nomeia os artigos do CDC c/c o item da norma', () => {
  const text = consolidatedCitationParagraph({ item: ITEM, findings: [automatic('ao link “A”'), human('O menu não abre.')] });
  assert.ok(text.startsWith(`Em ${INSTANT}, na página ${PAGE}, foram constatadas 2 ocorrências em desacordo com o ${CDC}, c/c o item 5.1.13 (Acessibilidade por teclado parcial, requisito) da ABNT NBR 17225:2025: `), text);
  assert.equal((text.match(/8\.078\/1990/gu) ?? []).length, 1, 'os artigos aparecem uma vez, no início');
});

test('a base fixa de “Método e limites” não muda com a frase da citação', async () => {
  const { CONSUMER_ACCESSIBILITY_FIXED_BASIS } = await import('../../src/core/legal/consumer-basis.js');
  assert.equal(CONSUMER_ACCESSIBILITY_FIXED_BASIS.id, 'br.consumer.accessibility.fixed.v2');
  assert.match(CONSUMER_ACCESSIBILITY_FIXED_BASIS.sentencePrefix, /arts\. 7º, caput, 20, § 2º, e 39, VIII/u);
});
