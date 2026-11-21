import assert from 'node:assert/strict';
import test from 'node:test';
import { checklistCountText, checklistHtml } from '../../src/core/report/checklist-presentation.js';

const question = (id, pageId = 'page-1') => ({
  checkKey: `check-${id}`, abntItemIds: ['5.1.13'], title: 'Ordem de foco', pageId,
  occurrenceIds: [`occ-interno-${id}`, `occ-interno-${id}b`], occurrences: [],
});

test('a contagem do checklist concorda em número: 1 verificação, 2 verificações', () => {
  assert.equal(checklistCountText(1), '1 verificação ainda sem conclusão');
  assert.equal(checklistCountText(2), '2 verificações ainda sem conclusão');
  assert.equal(checklistCountText(0), '0 verificações ainda sem conclusão');
  assert.equal(checklistCountText(undefined), '0 verificações ainda sem conclusão');
  const one = checklistHtml([question('a')]);
  assert.match(one, /Checklist separado — 1 verificação ainda sem conclusão</u);
  assert.doesNotMatch(one, /1 verificações/u);
  assert.match(checklistHtml([question('a')], true), /1 verificação ainda sem conclusão, fora da contagem/u);
});

test('o checklist não mostra IDs internos de ocorrência nem de página', () => {
  const html = checklistHtml([question('a'), question('b', 'page-2'), question('c', 'pg_x9')]);
  assert.doesNotMatch(html, /occ-interno|Registros originais|page-\d|pg_x9/u);
  assert.match(html, /Ordem de foco · página 2</u);
  assert.match(html, /Ordem de foco · página 1</u);
  assert.doesNotMatch(checklistHtml([question('a'), question('b')]), /página 1/u, 'uma página só: sem número de página');
});
