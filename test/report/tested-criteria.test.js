import test from 'node:test';
import assert from 'node:assert/strict';

import { NBR17225_ITEMS } from '../../src/core/normative/nbr17225.js';
import { section508ReferencesForWcag } from '../../src/core/normative/section508.js';
import {
  displayedWcagRefs,
  isCompatibleCoreTestedWcagRefs,
  testedWcagRefsForCoreRule,
} from '../../src/core/report/tested-criteria.js';

const catalogWcag = ruleId => NBR17225_ITEMS.find(item => item.ruleIds.includes(ruleId)).wcag.map(reference => reference.id);

test('a falha de uma recomendação aprimorada só afirma o critério AAA que ela de fato testa (1.2.0)', () => {
  const expected = {
    'text-contrast-enhanced': ['1.4.6'],
    'target-size-enhanced': ['2.5.5'],
    'focus-fully-visible': ['2.4.12'],
    'flashing-content-enhanced': ['2.3.2'],
  };
  for (const [ruleId, tested] of Object.entries(expected)) {
    const source = catalogWcag(ruleId);
    assert.ok(source.length > tested.length, `${ruleId} cita também o critério do requisito-irmão`);
    assert.deepEqual(testedWcagRefsForCoreRule(ruleId, 'failed', source), tested, ruleId);
    // Um critério só AAA não alcança a Section 508 (WCAG 2.0 A/AA).
    assert.deepEqual(section508ReferencesForWcag(tested), [], ruleId);
    assert.deepEqual(testedWcagRefsForCoreRule(ruleId, 'cantTell', source), [], ruleId);
    assert.ok(isCompatibleCoreTestedWcagRefs(ruleId, 'failed', source, tested), ruleId);
    // Auditorias guardadas antes da correção afirmavam todos os critérios do item: continuam válidas.
    assert.ok(isCompatibleCoreTestedWcagRefs(ruleId, 'failed', source, source), `${ruleId} legado`);
    // Qualquer outra combinação continua recusada.
    assert.equal(isCompatibleCoreTestedWcagRefs(ruleId, 'failed', source, [source[0]]), false, ruleId);
    assert.equal(isCompatibleCoreTestedWcagRefs(ruleId, 'cantTell', source, source), false, ruleId);
    assert.deepEqual(displayedWcagRefs([{ outcome: 'failed' }], {
      ruleId, wcag: source, source: { engine: 'audita-core' },
    }, source), tested, ruleId);
  }
});

test('os requisitos mínimos continuam afirmando todos os critérios citados pelo item', () => {
  for (const ruleId of ['target-size-minimum', 'focus-partially-visible', 'flashing-content-limit', 'text-contrast-minimum']) {
    const source = catalogWcag(ruleId);
    assert.deepEqual(testedWcagRefsForCoreRule(ruleId, 'failed', source), source, ruleId);
  }
  assert.deepEqual(testedWcagRefsForCoreRule('new-window-link-warning', 'failed', ['2.4.4']), []);
});
