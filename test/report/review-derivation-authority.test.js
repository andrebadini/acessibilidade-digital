import assert from 'node:assert/strict';
import test from 'node:test';

import { SAMPLE_AUDIT } from '../../fixtures/audits/sample-audit.js';
import { NBR17225_ITEMS } from '../../src/core/normative/nbr17225.js';
import { createAuditModel } from '../../src/core/report/audit-model.js';
import {
  canonicalCoreRuleLimitations,
  canonicalCoreRuleSummary,
  canonicalReviewQuestion,
  derivePageLimitations,
  deriveSystemLimitations,
} from '../../src/core/report/text-policy.js';
import { applyReviewDecisions, createReviewDecision } from '../../src/core/review/decisions.js';
import { aggregateItems } from '../../src/core/rules/aggregate-items.js';

// O item 5.13.10 tem duas regras: o nome acessível (automática) e a leitura por Tab (sempre
// inconclusiva, respondida por pessoa). A amostra é ajustada para que a primeira tenha passado e a
// segunda tenha uma pergunta na fila.
const ITEM = '5.13.10';

function setRule(model, ruleId, outcome, targets = []) {
  const rule = model.ruleResults.find(value => value.ruleId === ruleId);
  rule.outcome = outcome;
  rule.targets = targets;
  rule.summary = canonicalCoreRuleSummary(ruleId, outcome);
  rule.limitations = [...canonicalCoreRuleLimitations(outcome)];
}

function sampleWithTabQuestion() {
  const model = structuredClone(SAMPLE_AUDIT);
  setRule(model, 'accessible-component-name', 'passed');
  setRule(model, 'tab-reading-announcement', 'cantTell', ['n-1']);
  const template = model.occurrences.find(value => value.occurrenceId === 'occ-focus-review');
  const summary = canonicalCoreRuleSummary('tab-reading-announcement', 'cantTell');
  model.occurrences.push({
    ...structuredClone(template),
    occurrenceId: 'occ-tab-review', itemId: ITEM, nbrItemRef: ITEM, ruleId: 'tab-reading-announcement',
    mode: 'automated', justification: summary,
    source: { engine: 'audita-core', ruleId: 'tab-reading-announcement', version: '1.0.0' },
    itemWcagRefs: ['4.1.2'], sourceWcagRefs: ['4.1.2'],
  });
  model.manualReview.push({
    occurrenceId: 'occ-tab-review', itemId: ITEM, ruleId: 'tab-reading-announcement', mode: 'assisted',
    status: 'unanswered', question: canonicalReviewQuestion(NBR17225_ITEMS.find(item => item.id === ITEM)),
    reason: summary,
  });
  const aggregate = new Map(aggregateItems(
    model.ruleResults.filter(rule => rule.source.engine === 'audita-core'), NBR17225_ITEMS,
  ).map(item => [item.id, item]));
  for (const item of model.itemResults) {
    item.outcome = aggregate.get(item.id).outcome;
    item.ruleResults = aggregate.get(item.id).ruleResults.map(rule => rule.ruleId);
    delete item.originalOutcome;
    delete item.reviewedOutcome;
    delete item.review;
  }
  model.limitations = deriveSystemLimitations(model);
  for (const page of model.pages) {
    const limitations = derivePageLimitations(model, page);
    if (limitations.length > 0) page.limitations = limitations;
    else delete page.limitations;
  }
  return model;
}

const answer = value => createReviewDecision({
  auditId: SAMPLE_AUDIT.auditId, itemId: ITEM, occurrenceId: 'occ-tab-review', answer: value,
  evaluator: 'Fiscal de teste', decidedAt: '2026-08-26T15:00:00.000Z', mode: 'assisted',
});

const itemOf = model => model.itemResults.find(item => item.id === ITEM);

test('o modelo canônico aceita a derivação nova e a guardada até a 1.1.63, e nenhuma outra', () => {
  const base = sampleWithTabQuestion();
  assert.equal(itemOf(createAuditModel(base)).outcome, 'cantTell');

  // "Não se aplica" na pergunta da leitura por Tab não desfaz o nome acessível já constatado.
  const reviewed = createAuditModel(applyReviewDecisions(base, [answer('não se aplica')]));
  assert.equal(itemOf(reviewed).outcome, 'passed');
  assert.equal(itemOf(reviewed).reviewedOutcome, 'passed');

  // Auditoria guardada pela 1.1.63 com a derivação antiga continua abrindo.
  const stored = structuredClone(reviewed);
  Object.assign(itemOf(stored), { outcome: 'inapplicable', reviewedOutcome: 'inapplicable' });
  assert.equal(itemOf(createAuditModel(stored)).outcome, 'inapplicable');

  for (const forged of ['failed', 'cantTell']) {
    const candidate = structuredClone(reviewed);
    Object.assign(itemOf(candidate), { outcome: forged, reviewedOutcome: forged });
    assert.throws(() => createAuditModel(candidate), TypeError, forged);
  }
  const split = structuredClone(reviewed);
  itemOf(split).outcome = 'inapplicable';
  assert.throws(() => createAuditModel(split), TypeError);
});

test('o modelo canônico não aceita item atendido por revisão quando outra regra do item não rodou', () => {
  const base = sampleWithTabQuestion();
  setRule(base, 'accessible-component-name', 'untested');
  const item = itemOf(base);
  assert.equal(aggregateItems(base.ruleResults.filter(rule => rule.source.engine === 'audita-core'), NBR17225_ITEMS)
    .find(value => value.id === ITEM).outcome, item.outcome);
  const reviewed = createAuditModel(applyReviewDecisions(base, [answer('conforme')]));
  assert.equal(itemOf(reviewed).outcome, 'cantTell');
});
