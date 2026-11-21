import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

import { NBR17225_EDITORIAL_NOTES, NBR17225_ITEMS } from '../../src/core/normative/nbr17225.js';
import { NORMATIVE_SOURCE_LEDGER } from '../../src/core/normative/source-ledger.js';
import { WCAG22_LEVELS } from '../../src/core/normative/wcag22.js';
import {
  NBR17225_ANNEX_C_PRINTED_DIVERGENCES,
  NBR17225_GROUP_TITLES,
  NBR17225_PRINTED_LEVEL_DIVERGENCES,
  NBR17225_RECOMMENDATION_SATISFIES,
  NBR17225_SECTION5_TRANSCRIPTION,
} from './nbr17225-fidelity-fixture.js';

// Fidelidade do catálogo ao texto da ABNT NBR 17225:2025: cada campo do catálogo que vem da norma é
// comparado com a transcrição de conferência (fixture ao lado), feita da Seção 5 do PDF oficial.

const transcription = NBR17225_SECTION5_TRANSCRIPTION.map(([id, kind, page, title, wcag]) => ({
  id, classification: kind === 'R' ? 'requirement' : 'recommendation', page, title,
  wcag: wcag.map(value => {
    const [criterion, level] = value.split(' ');
    return { id: criterion, printedLevel: level };
  }),
}));
const itemById = new Map(NBR17225_ITEMS.map(item => [item.id, item]));

test('o catálogo tem exatamente os 146 itens da Seção 5, na ordem impressa, e nenhum outro', () => {
  assert.equal(transcription.length, 146);
  assert.deepEqual(NBR17225_ITEMS.map(item => item.id), transcription.map(row => row.id));
  const perGroup = NBR17225_GROUP_TITLES.map((_title, index) =>
    NBR17225_ITEMS.filter(item => item.id.startsWith(`5.${index + 1}.`)).length);
  assert.deepEqual(perGroup, [16, 6, 5, 5, 2, 6, 16, 15, 18, 5, 6, 13, 13, 10, 4, 6]);
  assert.equal(NBR17225_ITEMS.filter(item => item.classification === 'requirement').length, 96);
  assert.equal(NBR17225_ITEMS.filter(item => item.classification === 'recommendation').length, 50);
  // Páginas impressas da Seção 5 (10 a 35), em ordem não decrescente.
  assert.equal(transcription[0].page, 10);
  assert.equal(transcription.at(-1).page, 35);
  assert.ok(transcription.every((row, index) => index === 0 || row.page >= transcription[index - 1].page));
});

test('cada item tem o nome e a classificação (requisito × recomendação) impressos na Seção 5', () => {
  for (const row of transcription) {
    const item = itemById.get(row.id);
    assert.equal(item.title, row.title, `${row.id} (p. ${row.page})`);
    assert.equal(item.classification, row.classification, `${row.id} (p. ${row.page})`);
  }
});

test('cada item cita exatamente os critérios WCAG e os níveis impressos na Seção 5, na mesma ordem', () => {
  for (const row of transcription) {
    const item = itemById.get(row.id);
    assert.deepEqual(item.wcag.map(reference => reference.id), row.wcag.map(reference => reference.id),
      `${row.id} (p. ${row.page})`);
    assert.deepEqual(item.wcag.map(reference => reference.printedLevel), row.wcag.map(reference => reference.printedLevel),
      `${row.id} (p. ${row.page})`);
  }
});

test('o nível usado é sempre o oficial da WCAG 2.2; a única divergência impressa é a do 5.9.4', () => {
  const divergences = [];
  for (const item of NBR17225_ITEMS) {
    for (const reference of item.wcag) {
      assert.equal(reference.level, WCAG22_LEVELS[reference.id], `${item.id} / ${reference.id}`);
      if (reference.printedLevel !== reference.level) {
        divergences.push({ itemId: item.id, criterion: reference.id, printed: reference.printedLevel, official: reference.level });
      }
    }
  }
  assert.deepEqual(divergences, NBR17225_PRINTED_LEVEL_DIVERGENCES);
});

test('a WCAG 2.2 tem 86 critérios com os níveis oficiais, inclusive os novos, e o 4.1.1 obsoleto fica de fora', () => {
  assert.equal(Object.keys(WCAG22_LEVELS).length, 86);
  assert.equal(Object.hasOwn(WCAG22_LEVELS, '4.1.1'), false);
  assert.deepEqual({
    '2.4.11': WCAG22_LEVELS['2.4.11'], '2.4.12': WCAG22_LEVELS['2.4.12'], '2.4.13': WCAG22_LEVELS['2.4.13'],
    '2.5.7': WCAG22_LEVELS['2.5.7'], '2.5.8': WCAG22_LEVELS['2.5.8'], '3.2.6': WCAG22_LEVELS['3.2.6'],
    '3.3.7': WCAG22_LEVELS['3.3.7'], '3.3.8': WCAG22_LEVELS['3.3.8'], '3.3.9': WCAG22_LEVELS['3.3.9'],
  }, {
    '2.4.11': 'AA', '2.4.12': 'AAA', '2.4.13': 'AAA', '2.5.7': 'AA', '2.5.8': 'AA', '3.2.6': 'A',
    '3.3.7': 'A', '3.3.8': 'AA', '3.3.9': 'AAA',
  });
  const perPrinciple = ['1', '2', '3', '4'].map(principle =>
    Object.keys(WCAG22_LEVELS).filter(id => id.startsWith(`${principle}.`)).length);
  assert.deepEqual(perPrinciple, [29, 34, 21, 2]);
  const perLevel = ['A', 'AA', 'AAA'].map(level => Object.values(WCAG22_LEVELS).filter(value => value === level).length);
  assert.deepEqual(perLevel, [31, 24, 31]);
});

test('toda normalização editorial corresponde a uma divergência impressa conferida, e só a elas', () => {
  const expected = [
    ...NBR17225_ANNEX_C_PRINTED_DIVERGENCES.filter(entry => entry.normalized).map(entry => entry.itemId),
    ...NBR17225_PRINTED_LEVEL_DIVERGENCES.map(entry => entry.itemId),
  ].sort();
  assert.deepEqual(NBR17225_EDITORIAL_NOTES.map(note => note.itemId).sort(), expected);
  const note = itemId => NBR17225_EDITORIAL_NOTES.find(value => value.itemId === itemId);
  assert.match(note('5.9.1').printed, /3\.2\.2/u);
  assert.match(note('5.9.1').normalized, /3\.3\.2/u);
  assert.match(note('5.9.2').printed, /1\.3\.1/u);
  assert.match(note('5.9.2').normalized, /1\.3\.2/u);
  assert.match(note('5.9.4').normalized, /AA/u);
  assert.match(note('5.9.17').printed, /5\.8\.18/u);
  assert.match(note('5.9.17').normalized, /5\.9\.18/u);
  assert.match(note('5.12.1').printed, /5\.1\.12/u);
  assert.equal(itemById.get('5.12.1').printedId, '5.1.12');
  // Nenhum outro item usa identificador impresso diferente do normativo.
  assert.deepEqual(NBR17225_ITEMS.filter(item => item.printedId !== item.id).map(item => item.id), ['5.12.1']);
  // As normalizações seguem a Seção 5: o catálogo usa o valor da Seção 5, nunca o do Anexo C.
  for (const entry of NBR17225_ANNEX_C_PRINTED_DIVERGENCES) {
    const row = transcription.find(value => value.id === entry.itemId);
    assert.ok(row, entry.itemId);
  }
  assert.deepEqual(itemById.get('5.9.1').wcag.map(reference => reference.id), ['3.3.2', '4.1.2']);
  assert.deepEqual(itemById.get('5.9.2').wcag.map(reference => reference.id), ['1.3.2', '3.3.2']);
});

test('as notas "cumpre-se também" ligam recomendações a requisitos vizinhos do mesmo grupo', () => {
  for (const [recommendationId, requirementIds] of Object.entries(NBR17225_RECOMMENDATION_SATISFIES)) {
    assert.equal(itemById.get(recommendationId).classification, 'recommendation', recommendationId);
    const [group, , index] = recommendationId.split('.');
    requirementIds.forEach((requirementId, offset) => {
      assert.equal(itemById.get(requirementId).classification, 'requirement', requirementId);
      assert.equal(requirementId, `5.${recommendationId.split('.')[1]}.${Number(index) + offset + 1}`);
      assert.equal(requirementId.split('.')[0], group);
    });
  }
  assert.equal(Object.keys(NBR17225_RECOMMENDATION_SATISFIES).length, 13);
});

test('o registro da cópia local do PDF corresponde ao arquivo, quando ele está presente no checkout', (context) => {
  const source = NORMATIVE_SOURCE_LEDGER.find(entry => entry.id === 'abnt.nbr17225.2025');
  const path = new URL(`../../${source.localCopy.fileName}`, import.meta.url);
  if (!existsSync(path)) {
    context.skip('PDF da norma não versionado neste checkout');
    return;
  }
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), source.localCopy.sha256);
});
