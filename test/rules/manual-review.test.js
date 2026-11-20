import test from 'node:test';
import assert from 'node:assert/strict';

import { MANUAL_ITEMS, MANUAL_REVIEW_RULES } from '../../src/core/rules/manual-review.js';
import { NBR17225_ITEMS } from '../../src/core/normative/nbr17225.js';
import { runRules } from '../../src/core/rules/run-rules.js';
import { validateCoreRuleTargetInventory } from '../../src/core/report/remediation-policy.js';

function record(nodeId, tagName, overrides = {}) {
  return { nodeId, tagName, attributes: {}, text: '', children: [], parentId: null, hidden: false, selectorHint: `#${nodeId}`, role: '', ...overrides };
}

function snapshot(nodes = []) {
  const document = { nodeId: 'document' };
  return { document, nodes, byId: Object.fromEntries([['document', document], ...nodes.map(node => [String(node.nodeId), node])]) };
}

async function evaluate(ruleId, value) {
  const rule = MANUAL_REVIEW_RULES.find(candidate => candidate.id === ruleId);
  assert.ok(rule, `Regra ausente: ${ruleId}`);
  return (await runRules(value, {}, [rule]))[0];
}

test('remaining assisted rules return cantTell with objective human reason and applicable targets', async () => {
  const focus = await evaluate('focus-order', snapshot([
    record('button', 'button', { role: 'button', focusable: true })
  ]));
  assert.equal(focus.outcome, 'cantTell');
  assert.equal(focus.targets[0].nodeId, 'button');
  assert.match(focus.limitations[0], /julgamento humano|interação/i);

  const reading = await evaluate('reading-level', snapshot([
    record('text', 'p', { text: 'Conteúdo textual.' })
  ]));
  assert.equal(reading.outcome, 'cantTell');
  assert.equal(reading.targets[0].nodeId, 'document');
  assert.equal(reading.targets[0].selectorHint, '');
  assert.equal((await evaluate('focus-order', snapshot())).outcome, 'inapplicable');
});

test('manual candidate selection includes interactive non-focusable elements and content outside landmarks', async () => {
  const interactive = await evaluate('focusable-elements-interactive', snapshot([
    record('custom', 'div', { interaction: 'button', focusable: false })
  ]));
  assert.equal(interactive.outcome, 'cantTell');
  assert.deepEqual(interactive.targets.map(target => target.nodeId), ['custom']);

  const outside = await evaluate('content-in-landmarks', snapshot([
    record('outside', 'p', { text: 'Conteúdo fora de região' })
  ]));
  assert.equal(outside.outcome, 'cantTell');
  assert.deepEqual(outside.targets.map(target => target.nodeId), ['outside']);
});

test('a generic review question is one page task, not 300 alleged element problems', async () => {
  const nodes = Array.from({ length: 300 }, (_, index) => record(`control-${index + 1}`, 'div', {
    interaction: 'button', focusable: false
  }));
  const value = await evaluate('focusable-elements-interactive', snapshot(nodes));
  assert.equal(value.outcome, 'cantTell');
  assert.equal(value.targets.length, 1);
  assert.equal(value.targets[0].nodeId, 'document');
  assert.equal(value.targets[0].data.reason, 'page-level-human-judgment');
  assert.equal(validateCoreRuleTargetInventory(value.ruleId, value.outcome, value.targets.map(({selectorHint, ...target}) => target)), true,
    'the grouped task must be accepted by the production report boundary');
});

test('transversal assisted review uses page evidence when target collection is insufficient', async () => {
  for (const ruleId of ['single-key-shortcuts', 'hover-focus-additional-content']) {
    const value = await evaluate(ruleId, snapshot());
    assert.equal(value.outcome, 'cantTell');
    assert.equal(value.targets.length, 1);
    assert.equal(value.targets[0].nodeId, 'document');
    assert.ok(value.limitations[0]);
  }
});

test('assisted/manual review rules never pass merely because no automated failure was found', async () => {
  const assisted = MANUAL_REVIEW_RULES.filter(rule => rule.mode === 'assisted');
  const value = snapshot([
    record('link', 'a', { attributes: { href: '/ajuda' }, role: 'link', focusable: true, text: 'Ajuda' }),
    record('field', 'input', { role: 'textbox', focusable: true }),
    record('heading', 'h1', { role: 'heading', text: 'Título' })
  ]);
  const results = await runRules(value, {}, assisted);
  assert.ok(results.every(result => result.outcome !== 'passed'));
  assert.ok(results.filter(result => result.outcome === 'cantTell').every(result => result.limitations.length > 0));
  assert.ok(results.filter(result => result.outcome === 'cantTell').every(result => result.targets.length > 0));
});

test('manual items without rule IDs have pure serializable review descriptions', () => {
  const expected = NBR17225_ITEMS.filter(item => item.evaluation === 'manual');
  assert.equal(expected.length, 16);
  assert.equal(MANUAL_ITEMS.length, 16);
  assert.deepEqual(MANUAL_ITEMS.map(item => item.itemId), expected.map(item => item.id));
  for (const item of MANUAL_ITEMS) {
    assert.deepEqual(Object.keys(item), ['itemId', 'reason', 'evidenceRequest']);
    assert.ok(item.reason.trim());
    assert.ok(item.evidenceRequest.trim());
    assert.doesNotThrow(() => JSON.stringify(item));
  }
});

test('supporting automatic rules are conservative when observations are missing', async () => {
  assert.equal((await evaluate('table-title-association', snapshot([
    record('table', 'table', { hasTableTitle: true, tableTitleAssociated: false })
  ]))).outcome, 'failed');
  assert.equal((await evaluate('form-submit-button', snapshot([
    record('form', 'form')
  ]))).outcome, 'cantTell');
  assert.equal((await evaluate('custom-component-state', snapshot([
    record('custom', 'x-slider', { role: 'slider', requiredStates: ['value'], exposedStates: {} })
  ]))).outcome, 'failed');
});

test('unknown table title observation cannot establish inapplicability', async () => {
  assert.equal((await evaluate('table-title-association', snapshot([record('table', 'table')]))).outcome, 'cantTell');
});

test('native caption association is established from collected nodes', async () => {
  const value = snapshot([
    record('table', 'table', { children: ['caption'] }),
    record('caption', 'caption', { parentId: 'table', text: 'Preços dos serviços' })
  ]);
  assert.equal((await evaluate('table-title-association', value)).outcome, 'passed');
});

test('ARIA tables are included even without native table markup', async () => {
  assert.equal((await evaluate('table-title-association', snapshot([
    record('table', 'div', { axRole: 'table' })
  ]))).outcome, 'cantTell');
});

test('caption evidence does not approve empty, hidden or overridden captions', async () => {
  for (const overrides of [{ text: '' }, { hidden: true }, { role: 'presentation' }]) {
    assert.equal((await evaluate('table-title-association', snapshot([
      record('table', 'table'),
      record('caption', 'caption', { parentId: 'table', text: 'Preços', ...overrides })
    ]))).outcome, 'cantTell');
  }
  assert.equal((await evaluate('table-title-association', snapshot([
    record('table', 'table', { hasTableTitle: false })
  ]))).outcome, 'inapplicable');
});

test('review applicability includes observed semantic roles and definition lists', async () => {
  for (const [rule, tag, axRole] of [
    ['heading-purpose', 'div', 'heading'],
    ['list-purpose', 'div', 'list'],
    ['list-purpose', 'dl', 'DescriptionList'],
    ['table-purpose', 'div', 'table'],
    ['landmark-purpose', 'div', 'navigation']
  ]) {
    const value = await evaluate(rule, snapshot([record('element', tag, { axRole })]));
    assert.equal(value.outcome, 'cantTell', rule);
    assert.equal(value.targets[0].nodeId, 'element');
  }
});

test('content within an observed AX landmark is not reported as outside regions', async () => {
  const value = await evaluate('content-in-landmarks', snapshot([
    record('region', 'div', { axRole: 'navigation', text: 'Ajuda', children: ['text'] }),
    record('text', 'p', { parentId: 'region', text: 'Ajuda' })
  ]));
  assert.equal(value.outcome, 'inapplicable');
  assert.deepEqual(value.targets, []);
});

test('sem componentes coletados, gestos, arraste, ponteiro, movimento e mudança de contexto pedem revisão da página em vez de "não aplicável" (1.2.0)', async () => {
  // Uma página só com um canvas: o coletor não reconhece componente nenhum, mas o canvas pode ser
  // operado por arraste, gesto, toque ou movimento do aparelho. A ausência de alvo não prova a ausência
  // do tipo de conteúdo.
  const canvasOnly = snapshot([record('canvas', 'canvas')]);
  for (const ruleId of [
    'predictable-context-change', 'context-change-on-focus', 'single-pointer-cancellation',
    'pointer-gesture-alternative', 'dragging-movement-alternative', 'motion-actuation-alternative',
  ]) {
    const value = await evaluate(ruleId, canvasOnly);
    assert.equal(value.outcome, 'cantTell', ruleId);
    assert.equal(value.targets[0].nodeId, 'document', ruleId);
    assert.equal(value.targets[0].data.reason, 'page-level-human-judgment', ruleId);
    assert.equal(validateCoreRuleTargetInventory(value.ruleId, value.outcome,
      value.targets.map(({ selectorHint, ...target }) => target)), true, `${ruleId}: aceito pela fronteira do relatório`);
  }
  // Itens que só existem com o tipo de conteúdo coletado continuam não aplicáveis sem ele.
  for (const ruleId of ['context-change-on-input', 'control-feedback', 'list-purpose', 'table-purpose']) {
    assert.equal((await evaluate(ruleId, canvasOnly)).outcome, 'inapplicable', ruleId);
  }
});
