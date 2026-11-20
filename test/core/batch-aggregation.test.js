import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createBatchFailurePage,
  createBatchReportTemplate,
  aggregateBatchAudits,
} from '../../src/core/batch/aggregate-audits.js';
import { remapAuditPage } from '../../src/core/batch/remap-audit.js';
import { applyBatchEvidenceBudget } from '../../src/core/batch/evidence-budget.js';
import { enrichAuditForReport } from '../../src/core/report/enrich-audit.js';
import { createAnnotationMapFixture, createPristineMapSource } from '../report/annotation-map-fixture.js';
import { createKeyboardMapFixture } from '../report/keyboard-map-fixture.js';
import { reportInput } from '../report/helpers.js';
import { normalizeAxeResults } from '../../src/core/axe/normalize-axe-results.js';
import { AXE_PROVENANCE } from '../../src/browser/axe-adapter.js';
import { pngDataUrlDecodedByteLength } from '../../src/core/evidence/png.js';
import { mergeAxeSupplementalResults } from '../../src/core/audit.js';
import { aggregateItems } from '../../src/core/rules/aggregate-items.js';
import { NBR17225_ITEMS } from '../../src/core/normative/nbr17225.js';
import { section508ReferencesForWcag } from '../../src/core/normative/section508.js';
import { CONSUMER_ACCESSIBILITY_FIXED_BASIS } from '../../src/core/legal/consumer-basis.js';
import { canonicalStringify } from '../../src/core/report/canonical-json.js';
import { sha256Hex } from '../../src/core/report/hash.js';
import { verifyAuditIntegritySnapshot } from '../../src/core/report/integrity.js';
import { canonicalCoreRuleSummary } from '../../src/core/report/text-policy.js';
import { recordReviewDecision } from '../../src/review/review-state.js';

const OPTIONS = Object.freeze({
  now: () => '2026-08-28T12:00:00.000Z',
  timezone: 'America/Cuiaba',
  manifestVersion: '0.1.0',
  rulesVersion: '1.0.0',
  browserVersion: 'Chrome/151.0.0.0',
});
const CHILD_OPTIONS = Object.freeze({
  ...OPTIONS,
  now: () => '2026-08-28T11:00:45.000Z',
});

async function childModel(auditId, url, { axe = false, occurrenceDiagnostic = false, keyboardMap = false } = {}) {
  const map = await createAnnotationMapFixture();
  const raw = reportInput({
    auditId,
    requestedUrl: url,
    finalUrl: `${url}final?token=REMOVE&view=public`,
  });
  raw.timestamps = {
    startedAt: '2026-08-28T11:00:00.000Z',
    endedAt: '2026-08-28T11:00:30.000Z',
    generatedAt: '2026-08-28T11:00:45.000Z',
  };
  raw.session.diagnostics = raw.session.diagnostics.map(diagnostic => ({
    ...diagnostic,
    at: '2026-08-28T11:00:15.000Z',
  }));
  if (occurrenceDiagnostic) {
    raw.session.diagnostics = [{
      code: 'SNIPPET_CAPTURE_FAILED',
      message: 'O trecho de código do elemento não pôde ser capturado.',
      at: '2026-08-28T11:00:15.000Z',
      recoverable: true,
      details: { occurrenceId: 'occ-1' },
    }];
    delete raw.evidence.artifacts.find(artifact => artifact.evidenceId === 'ev-1').snippet;
  }
  raw.evidence = {
    stateCount: 1,
    artifacts: [
      raw.evidence.artifacts.find(artifact => artifact.evidenceId === 'ev-1'),
      createPristineMapSource(),
      map,
      ...(keyboardMap ? [await createKeyboardMapFixture({ sourceEvidenceId: createPristineMapSource().evidenceId })] : []),
    ],
  };
  if (axe === 'target-size') {
    raw.snapshot = {
      schemaVersion: 1, document: { nodeId: 'document', coverage: {}, warnings: [] },
      nodes: [
        { nodeId: 'n-html', parentId: null, children: ['n-body'], tagName: 'html', attributes: {}, framePath: [] },
        { nodeId: 'n-body', parentId: 'n-html', children: ['n-1'], tagName: 'body', attributes: {}, framePath: [] },
        { nodeId: 'n-1', parentId: 'n-body', children: [], tagName: 'button', attributes: {}, framePath: [] },
      ],
    };
    raw.ruleResults = raw.ruleResults.map(rule => ({
      ...rule,
      ...(rule.ruleId === 'target-size-minimum' ? {
        outcome: 'failed',
        targets: [{
          nodeId: 'n-1', selectorHint: '', message: 'Aumente a área de acionamento para pelo menos 24 por 24 CSS px.',
          data: { reason: 'target-too-small', width: 20, height: 20, threshold: 24 },
        }],
        summary: 'Há alvos abaixo do tamanho mínimo aplicável.',
      } : {}),
      source: { engine: 'audita-core', ruleId: rule.ruleId, version: '1.0.0' },
    }));
    raw.itemResults = aggregateItems(raw.ruleResults, NBR17225_ITEMS).map(item => ({
      ...structuredClone(item), wcag: item.wcag.map(reference => ({ ...reference })),
      ruleIds: [...item.ruleIds], ruleResults: item.ruleResults.map(rule => rule.ruleId),
    }));
    raw.occurrences.push({
      occurrenceId: 'occ-target-size-core', itemId: '5.8.7', ruleId: 'target-size-minimum', outcome: 'failed',
      mode: 'automated', nodeId: 'n-1', evidenceIds: ['ev-1'],
      classification: 'requirement', impact: 'minor', confidence: 'high',
      source: { engine: 'audita-core', ruleId: 'target-size-minimum', version: '1.0.0' },
      itemWcagRefs: ['2.5.8'], sourceWcagRefs: ['2.5.8'], testedWcagRefs: ['2.5.8'], wcagRefs: ['2.5.8'],
      justification: 'Aumente a área de acionamento para pelo menos 24 por 24 CSS px.',
    });
  }
  if (axe) raw.axe = normalizeAxeResults(['finding', 'mapped', 'target-size'].includes(axe) ? {
    status: 'complete', provenance: AXE_PROVENANCE, diagnostics: [],
    frames: [{ frameId: 0, status: 'success', result: {
      violations: [{
        id: axe === 'mapped' ? 'html-has-lang' : axe === 'target-size' ? 'target-size' : 'custom-batch-id',
        impact: 'serious', nodes: [{ impact: 'serious', target: axe === 'target-size' ? 'html > body > button' : ['html'] }],
      }],
      incomplete: [], passes: [], inapplicable: [],
    } }],
  } : { status: 'disabled', provenance: AXE_PROVENANCE, frames: [] }, {
    pageId: 'page-1', rulesVersion: '1.0.0', snapshot: raw.snapshot, coreRuleResults: raw.ruleResults,
  });
  if (['finding', 'mapped', 'target-size'].includes(axe)) {
    const aggregated = new Map(aggregateItems(raw.ruleResults, NBR17225_ITEMS).map(item => [item.id, item]));
    raw.itemResults = NBR17225_ITEMS.map(item => ({
      ...structuredClone(item), outcome: aggregated.get(item.id).outcome,
      ruleResults: structuredClone(aggregated.get(item.id).ruleResults),
    }));
    const hybrid = mergeAxeSupplementalResults(raw, raw.axe);
    raw.ruleResults = hybrid.ruleResults;
    raw.itemResults = hybrid.itemResults;
    const supplementalOccurrences = structuredClone(raw.axe.occurrences);
    if (axe === 'target-size') {
      for (const occurrence of supplementalOccurrences) occurrence.evidenceIds = ['ev-full'];
    }
    raw.occurrences = [...raw.occurrences, ...supplementalOccurrences];
  }
  return enrichAuditForReport(raw, CHILD_OPTIONS);
}

function withPageWindow(result, startedAt, endedAt) {
  const output = structuredClone(result);
  output.page.timestamps = { startedAt, endedAt, generatedAt: endedAt };
  output.page.diagnostics = (output.page.diagnostics ?? []).map(diagnostic => ({
    ...diagnostic, at: endedAt,
  }));
  return output;
}

function withAxeEnvelope(result, axe) {
  const output = structuredClone(result);
  const diagnostic = axe.status === 'disabled' ? {
    code: 'AXE_FEATURE_DISABLED',
    message: 'O motor suplementar axe-core permaneceu desativado pelo gate MV3/CSP; o motor próprio continuou normalmente.',
    at: output.page.timestamps.endedAt, recoverable: true,
  } : {
    code: 'AXE_EXECUTION_FAILED',
    message: 'O motor suplementar axe-core teve cobertura parcial; o motor próprio continuou normalmente.',
    at: output.page.timestamps.endedAt, recoverable: true,
  };
  output.page.axeStatus = axe.status;
  output.page.diagnostics = [...(output.page.diagnostics ?? []), diagnostic];
  output.page.limitations = [...axe.limitations];
  output.axe = structuredClone(axe);
  return output;
}

test('remaps every target-size node binding in the page graph and nested axe envelope', async () => {
  const child = await childModel('child-target-size', 'https://target-size.example.test/', { axe: 'target-size' });
  const remapped = await remapAuditPage(child, { batchAuditId: 'batch-target-size', pageId: 'page-1' });
  const reportOccurrence = remapped.occurrences.find(value => value.ruleId === 'axe.target-size');
  const nestedOccurrence = remapped.axe.occurrences.find(value => value.ruleId === 'axe.target-size');
  const reportRule = remapped.ruleResults.find(value => value.ruleId === 'axe.target-size');
  const nestedRule = remapped.axe.ruleResults.find(value => value.ruleId === 'axe.target-size');

  assert.match(reportOccurrence.nodeId, /^node-[a-f0-9]{32}$/u);
  assert.notEqual(reportOccurrence.nodeId, 'n-1');
  for (const occurrence of [reportOccurrence, nestedOccurrence]) {
    assert.equal(occurrence.nodeId, reportOccurrence.nodeId);
    assert.equal(occurrence.target.nodeId, reportOccurrence.nodeId);
    assert.equal(occurrence.applicabilityEvidence.nodeId, reportOccurrence.nodeId);
    assert.equal(occurrence.presentationTargetKey, `node:${reportOccurrence.nodeId}`);
  }
  assert.equal(reportRule.targets[0].nodeId, reportOccurrence.nodeId);
  assert.equal(nestedRule.targets[0].nodeId, reportOccurrence.nodeId);
});

test('remaps identical local graphs with deterministic page-qualified sequential occurrence identities', async () => {
  const firstChild = await childModel('child-a', 'https://one.example.test/?token=SECRET_A&view=public');
  const secondChild = await childModel('child-b', 'https://two.example.test/?token=SECRET_B&view=public');
  const first = await remapAuditPage(firstChild, { batchAuditId: 'batch-1', pageId: 'page-1' });
  const repeated = await remapAuditPage(firstChild, { batchAuditId: 'batch-1', pageId: 'page-1' });
  const second = await remapAuditPage(secondChild, { batchAuditId: 'batch-1', pageId: 'page-2' });

  assert.deepEqual(first, repeated);
  assert.notEqual(first.occurrences[0].occurrenceId, second.occurrences[0].occurrenceId);
  assert.equal(first.occurrences[0].occurrenceId, 'occurrence-page-1-000001');
  assert.equal(second.occurrences[0].occurrenceId, 'occurrence-page-2-000001');
  assert.deepEqual(first.occurrences.map(value => value.occurrenceId), first.occurrences.map((_value, index) =>
    `occurrence-page-1-${String(index + 1).padStart(6, '0')}`));
  assert.match(first.evidence[0].evidenceId, /^evidence-[a-f0-9]{32}$/u);
  assert.match(first.occurrences[0].nodeId, /^node-[a-f0-9]{32}$/u);
  assert.notEqual(first.occurrences[0].nodeId, second.occurrences[0].nodeId);
  assert.equal(first.ruleResults.find(rule => rule.ruleId === 'focus-order').targets[0], first.occurrences[0].nodeId);
  assert.equal(first.evidence[0].nodeId, first.occurrences[0].nodeId);
  assert.deepEqual(first.occurrences[0].evidenceRefs, [first.evidence[0].evidenceId]);
  assert.deepEqual(first.occurrences[0].evidenceIds, first.occurrences[0].evidenceRefs);

  const firstMap = first.evidence.find(artifact => artifact.kind === 'announcement-map');
  const firstSource = first.evidence.find(artifact => artifact.kind === 'full-page');
  const secondMap = second.evidence.find(artifact => artifact.kind === 'announcement-map');
  assert.equal(firstMap.pageId, 'page-1');
  assert.equal(firstMap.fullPageEvidenceId, firstSource.evidenceId);
  assert.equal(firstMap.derivation.sourceEvidenceId, firstSource.evidenceId);
  assert.equal(firstMap.segments[0].segmentId, `${firstMap.evidenceId}-segment-1`);
  assert.equal(firstMap.legend[0].nodeId, firstMap.derivation.geometry.annotations[0].nodeId);
  assert.notEqual(firstMap.legend[0].nodeId, secondMap.legend[0].nodeId);
  assert.equal(firstSource.hash, second.evidence.find(artifact => artifact.kind === 'full-page').hash,
    'bytes idênticos preservam o mesmo hash, mas não a identidade da evidência');
  assert.doesNotMatch(JSON.stringify([first, second]), /SECRET_A|SECRET_B|token=/u);

  for (const slice of [first, second]) {
    const evidenceIds = new Set(slice.evidence.map(artifact => artifact.evidenceId));
    assert.ok(slice.occurrences.every(occurrence => occurrence.pageId === slice.page.pageId));
    assert.ok(slice.occurrences.every(occurrence => occurrence.evidenceRefs.every(id => evidenceIds.has(id))));
    assert.ok(slice.evidence.every(artifact => artifact.pageId === slice.page.pageId));
  }
});

test('remaps single-page resource identities to requested and observed origins without changing observation facts', async () => {
  const remapped = await remapAuditPage(reportInput({
    auditId: 'child-safe-resource',
    requestedUrl: 'https://example.test/pessoa/CPF-123456789?case=7&secret=x#fragmento',
    finalUrl: 'https://redirect.example.test/conta/private?session=REMOVE&view=public#fim',
  }), { batchAuditId: 'batch-safe-resource', pageId: 'page-1' });

  assert.equal(remapped.page.requestedUrl, 'https://example.test/');
  assert.equal(remapped.page.finalUrl, 'https://redirect.example.test/');
  assert.equal(remapped.page.finalUrlObserved, true);
  assert.equal(remapped.page.status, 'partial');
  assert.equal(remapped.page.pageId, 'page-1');
});

test('remaps an occurrence-scoped diagnostic to the same page-qualified occurrence identity', async () => {
  const child = await childModel(
    'child-occurrence-diagnostic',
    'https://diagnostic.example.test/',
    { occurrenceDiagnostic: true },
  );
  const remapped = await remapAuditPage(child, {
    batchAuditId: 'batch-occurrence-diagnostic', pageId: 'page-1',
  });
  const diagnostic = remapped.page.diagnostics.find(entry => entry.code === 'SNIPPET_CAPTURE_FAILED');

  assert.equal(diagnostic.details.occurrenceId, remapped.occurrences[0].occurrenceId);
  assert.notEqual(diagnostic.details.occurrenceId, 'occ-1');
});

test('remaps a reviewed child with decision identity equal to its complete remapped occurrence identity', async () => {
  const child = await childModel('child-reviewed', 'https://reviewed.example.test/');
  const reviewed = recordReviewDecision(child, {
    auditId: child.auditId,
    itemId: '5.1.4',
    occurrenceId: 'occ-1',
    answer: 'conforme',
    evaluator: 'Pessoa avaliadora',
    decidedAt: '2026-08-28T11:01:00.000Z',
    mode: 'assisted',
  });

  const remapped = await remapAuditPage(reviewed, {
    batchAuditId: 'batch-reviewed', pageId: 'page-1',
  });
  const decision = remapped.reviewDecisions[0];
  assert.equal(decision.decisionId, decision.occurrenceId);
  assert.equal(remapped.manualReview[0].decisionId, decision.occurrenceId);
  assert.deepEqual(
    remapped.itemResults.find(item => item.id === decision.itemId).review.decisionIds,
    [decision.occurrenceId],
  );

  const aggregate = aggregateBatchAudits({
    batchAuditId: 'batch-reviewed', pageResults: [remapped],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z',
    status: 'partial',
  });
  const final = await enrichAuditForReport(aggregate, OPTIONS);
  assert.equal(final.reviewDecisions[0].decisionId, final.reviewDecisions[0].occurrenceId);
});

test('rejects an adulterated or unreadable child graph before allocating remapped IDs', async () => {
  const child = structuredClone(await childModel('child-a', 'https://one.example.test/'));
  child.occurrences[0].evidenceRefs = ['missing-evidence'];
  child.occurrences[0].evidenceIds = ['missing-evidence'];
  await assert.rejects(remapAuditPage(child, { batchAuditId: 'batch-1', pageId: 'page-1' }), /evidência|refer/iu);

  const { proxy, revoke } = Proxy.revocable(child, {});
  revoke();
  await assert.rejects(remapAuditPage(proxy, { batchAuditId: 'batch-1', pageId: 'page-1' }), /modelo|auditoria|segur|inválid/iu);
});

test('keeps a valid cross-reference graph when the pixel budget omits a full-page source and its map', async () => {
  const remapped = await remapAuditPage(
    await childModel('child-budget', 'https://budget.example.test/'),
    { batchAuditId: 'batch-budget', pageId: 'page-1' },
  );
  const map = remapped.evidence.find(artifact => artifact.kind === 'announcement-map');
  const source = remapped.evidence.find(artifact => artifact.kind === 'full-page');
  const rest = remapped.evidence.filter(artifact => ![map.evidenceId, source.evidenceId].includes(artifact.evidenceId));
  const reversed = { ...remapped, evidence: [map, source, ...rest] };
  const mapBytes = map.segments.reduce((total, segment) => total + pngDataUrlDecodedByteLength(segment.dataUrl), 0);
  const budgeted = await applyBatchEvidenceBudget(reversed, { usedBytes: 0, limitBytes: mapBytes });
  assert.equal(budgeted.result.page.status, 'partial');
  assert.equal(budgeted.result.evidence.some(artifact => artifact.kind === 'announcement-map'), true,
    'o mapa permanece como metadado verificável mesmo quando seus pixels são omitidos');
  assert.ok(budgeted.result.evidence.every(artifact => !Object.hasOwn(artifact, 'dataUrl')));
  assert.equal(budgeted.usedBytes, 0, 'a remoção dependente também libera os bytes do mapa já contado');
  const evidenceIds = new Set(budgeted.result.evidence.map(artifact => artifact.evidenceId));
  assert.ok(budgeted.result.occurrences.every(occurrence => occurrence.evidenceRefs.every(id => evidenceIds.has(id))));

  const aggregate = aggregateBatchAudits({
    batchAuditId: 'batch-budget', pageResults: [budgeted.result],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z',
    status: 'partial', template: createBatchReportTemplate(OPTIONS),
  });
  const final = await enrichAuditForReport(aggregate, OPTIONS);
  assert.equal(final.session.status, 'partial');
  assert.equal(final.pages[0].diagnostics.some(value =>
    value.code === 'BATCH_EVIDENCE_BUDGET_EXCEEDED' && value.recoverable === true), true);
  assert.ok(final.occurrences.every(occurrence => occurrence.evidenceRefs.every(id => final.evidence.some(value => value.evidenceId === id))));
});

test('remaps and budgets the keyboard map of a full-evidence batch page (1.1.58)', async () => {
  // Medido no e2e de lote com pixels: as paradas do mapa do teclado apontam nós que nenhuma ocorrência
  // usa, e o remapeamento recusava a página inteira ("Referência de nó desconhecida").
  const remapped = await remapAuditPage(
    await childModel('child-keyboard', 'https://keyboard.example.test/', { keyboardMap: true }),
    { batchAuditId: 'batch-keyboard', pageId: 'page-1' },
  );
  const keyboard = remapped.evidence.find(artifact => artifact.kind === 'keyboard-map');
  const source = remapped.evidence.find(artifact => artifact.kind === 'full-page');
  assert.ok(keyboard, 'o mapa do teclado sobrevive ao remapeamento');
  assert.equal(keyboard.fullPageEvidenceId, source.evidenceId);
  assert.equal(keyboard.derivation.sourceEvidenceId, source.evidenceId);
  assert.match(keyboard.stops[0].nodeId, /^node-[0-9a-f]{32}$/u);
  assert.ok(keyboard.segments.every(segment => segment.segmentId.startsWith(`${keyboard.evidenceId}-segment-`)));

  const budgeted = await applyBatchEvidenceBudget(remapped, { usedBytes: 0, limitBytes: 1 });
  const omittedKeyboard = budgeted.result.evidence.find(artifact => artifact.kind === 'keyboard-map');
  assert.equal(omittedKeyboard.pixelState, 'omitted-budget');
  assert.ok(omittedKeyboard.segments.every(segment => !Object.hasOwn(segment, 'dataUrl')));
  const aggregate = aggregateBatchAudits({
    batchAuditId: 'batch-keyboard', pageResults: [budgeted.result],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z',
    status: 'partial', template: createBatchReportTemplate(OPTIONS),
  });
  const final = await enrichAuditForReport(aggregate, OPTIONS);
  assert.equal(final.evidence.filter(artifact => artifact.kind === 'keyboard-map').length, 1);
});

test('validates each batch axe envelope against its exact page and rejects tampering', async () => {
  let first = await remapAuditPage(
    await childModel('child-axe-1', 'https://axe-one.example.test/'),
    { batchAuditId: 'batch-axe', pageId: 'page-1' },
  );
  let second = await remapAuditPage(
    await childModel('child-axe-2', 'https://axe-two.example.test/'),
    { batchAuditId: 'batch-axe', pageId: 'page-2' },
  );
  const disabledFor = pageId => normalizeAxeResults({
    status: 'disabled', provenance: AXE_PROVENANCE, frames: [],
  }, { pageId, rulesVersion: '1.0.0' });
  first = withAxeEnvelope(first, disabledFor('page-1'));
  second = withPageWindow(
    withAxeEnvelope(second, disabledFor('page-2')),
    '2026-08-28T11:00:30.000Z', '2026-08-28T11:01:00.000Z',
  );
  const raw = aggregateBatchAudits({
    batchAuditId: 'batch-axe', pageResults: [
      first,
      second,
    ],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z', status: 'partial',
  });
  const final = await enrichAuditForReport(raw, OPTIONS);
  assert.equal(final.axePages.length, 2);
  assert.deepEqual(final.axePages.map(entry => entry.pageId), ['page-1', 'page-2']);

  const tampered = structuredClone(raw);
  tampered.axePages[1].pageId = 'page-1';
  await assert.rejects(enrichAuditForReport(tampered, OPTIONS), /axe|página|duplicad/iu);

  const partialAxe = normalizeAxeResults({
    status: 'partial', provenance: AXE_PROVENANCE,
    diagnostics: [{ code: 'AXE_DIAGNOSTIC_UNAVAILABLE', frameId: null }], frames: [],
  }, { pageId: 'page-1', rulesVersion: '1.0.0' });
  const partialRaw = aggregateBatchAudits({
    batchAuditId: 'batch-axe-partial',
    pageResults: [withAxeEnvelope(
      await remapAuditPage(
        await childModel('child-axe-partial', 'https://axe-partial.example.test/'),
        { batchAuditId: 'batch-axe-partial', pageId: 'page-1' },
      ),
      partialAxe,
    )],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z', status: 'partial',
  });
  const partialFinal = await enrichAuditForReport(partialRaw, OPTIONS);
  assert.equal(partialFinal.axePages[0].result.status, 'partial');
  assert.equal(partialFinal.pages[0].axeStatus, 'partial');

  const partialMismatch = structuredClone(partialRaw);
  partialMismatch.pages[0].axeStatus = 'not-run';
  await assert.rejects(enrichAuditForReport(partialMismatch, OPTIONS), /axe|página|status|modelo/iu);
});

test('rejects historical V2 normative shapes in nested axe and batch envelopes', async () => {
  const current = await childModel('child-axe-legacy', 'https://axe-legacy.example.test/', { axe: 'mapped' });
  const legacy = structuredClone(current);
  for (const collection of [legacy.occurrences, legacy.axe.occurrences]) {
    for (const occurrence of collection) for (const field of ['itemWcagRefs', 'sourceWcagRefs', 'testedWcagRefs']) delete occurrence[field];
  }
  const hashInput = structuredClone(legacy);
  delete hashInput.integrity.canonicalModelHash;
  legacy.integrity.canonicalModelHash = await sha256Hex(canonicalStringify(hashInput));

  await assert.rejects(verifyAuditIntegritySnapshot(legacy), /modelo|integridade|WCAG/iu);

  const page = await remapAuditPage(current, { batchAuditId: 'batch-axe-legacy', pageId: 'page-1' });
  const batchRaw = aggregateBatchAudits({
    batchAuditId: 'batch-axe-legacy', pageResults: [page],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z', status: page.page.status,
  });
  const batchCurrent = await enrichAuditForReport(batchRaw, OPTIONS);
  const batchLegacy = structuredClone(batchCurrent);
  for (const collection of [batchLegacy.occurrences, ...batchLegacy.axePages.map(entry => entry.result.occurrences)]) {
    for (const occurrence of collection) for (const field of ['itemWcagRefs', 'sourceWcagRefs', 'testedWcagRefs']) delete occurrence[field];
  }
  const batchHashInput = structuredClone(batchLegacy);
  delete batchHashInput.integrity.canonicalModelHash;
  batchLegacy.integrity.canonicalModelHash = await sha256Hex(canonicalStringify(batchHashInput));
  await assert.rejects(verifyAuditIntegritySnapshot(batchLegacy), /modelo|integridade|WCAG/iu);
});

test('aggregates pages in requested order with unique rules, 146 items and conservative pass semantics', async () => {
  const first = await remapAuditPage(
    await childModel('child-a', 'https://one.example.test/?token=SECRET_A&view=public'),
    { batchAuditId: 'batch-aggregate', pageId: 'page-1' },
  );
  const second = withPageWindow(await remapAuditPage(
    await childModel('child-b', 'https://two.example.test/'),
    { batchAuditId: 'batch-aggregate', pageId: 'page-2' },
  ), '2026-08-28T11:00:30.000Z', '2026-08-28T11:01:00.000Z');
  const failed = createBatchFailurePage({
    pageId: 'page-3', requestedUrl: 'https://three.example.test/?view=public', status: 'failed',
    attempted: true, startedAt: '2026-08-28T11:02:00.000Z', endedAt: '2026-08-28T11:02:30.000Z',
    code: 'BATCH_PAGE_TIMEOUT', message: 'A página excedeu o tempo limite da auditoria.',
  });
  const raw = aggregateBatchAudits({
    batchAuditId: 'batch-aggregate', pageResults: [first, second, failed],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:03:00.000Z',
    status: 'partial', progress: [], diagnostics: [],
  });

  assert.deepEqual(raw.requestedScope.urls, [
    'https://one.example.test/',
    'https://two.example.test/',
    'https://three.example.test/',
  ]);
  assert.deepEqual(raw.pages.map(page => page.pageId), ['page-1', 'page-2', 'page-3']);
  assert.equal(raw.pages[2].attempted, true);
  assert.equal(raw.pages[2].finalUrlObserved, false);
  assert.equal(raw.occurrences.some(occurrence => occurrence.pageId === 'page-3'), false,
    'falha de navegação não vira ocorrência normativa ou jurídica');
  assert.equal(new Set(raw.ruleResults.map(rule => rule.ruleId)).size, raw.ruleResults.length);
  assert.equal(raw.ruleResults.find(rule => rule.ruleId === 'focus-visible').outcome, 'cantTell',
    'uma página falha impede aprovação global automática');
  assert.equal(raw.itemResults.length, 146);
  assert.equal(raw.itemResults.find(item => item.id === '5.1.1').outcome, 'cantTell');
  assert.equal(raw.methodology.coreRuleCount, 132);
  assert.equal(raw.methodology.itemCount, 146);
  assert.equal(Object.hasOwn(raw, 'presentation'), false);
  assert.doesNotMatch(JSON.stringify(raw), /SECRET_A|token=/u);

  const final = await enrichAuditForReport(raw, OPTIONS);
  assert.equal(final.schemaVersion, 2);
  assert.equal(final.requestedScope.mode, 'batch');
  assert.equal(final.pages.length, 3);
  assert.equal(final.itemResults.length, 146);
  assert.equal(final.session.status, 'partial');
  assert.match(final.integrity.canonicalModelHash, /^[a-f0-9]{64}$/u);
});

test('uses pageId as batch identity when two failure pages share one projected origin', async () => {
  const first = createBatchFailurePage({
    pageId: 'page-1', requestedUrl: 'https://example.test/first/private?case=7#one', status: 'failed',
    attempted: true, startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:00:10.000Z',
    code: 'BATCH_PAGE_FAILED', message: 'A página não pôde ser auditada.',
  });
  const second = createBatchFailurePage({
    pageId: 'page-2', requestedUrl: 'https://example.test/second/secret?case=8#two', status: 'failed',
    attempted: true, startedAt: '2026-08-28T11:00:20.000Z', endedAt: '2026-08-28T11:00:30.000Z',
    code: 'BATCH_PAGE_FAILED', message: 'A página não pôde ser auditada.',
  });
  const raw = aggregateBatchAudits({
    batchAuditId: 'batch-shared-origin', pageResults: [first, second],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:00:40.000Z',
    status: 'failed', progress: [], diagnostics: [],
    template: createBatchReportTemplate(OPTIONS),
  });
  assert.deepEqual(raw.pages.map(page => [page.pageId, page.requestedUrl]), [
    ['page-1', 'https://example.test/'],
    ['page-2', 'https://example.test/'],
  ]);
  assert.deepEqual(raw.requestedScope.urls, ['https://example.test/', 'https://example.test/']);
  await assert.doesNotReject(() => enrichAuditForReport(raw, OPTIONS));
});

test('uses the strongest rule metadata and derives conservative status and summaries from every page', async () => {
  const first = structuredClone(await remapAuditPage(
    await childModel('child-meta-1', 'https://meta-one.example.test/'),
    { batchAuditId: 'batch-meta', pageId: 'page-1' },
  ));
  const second = structuredClone(await remapAuditPage(
    await childModel('child-meta-2', 'https://meta-two.example.test/'),
    { batchAuditId: 'batch-meta', pageId: 'page-2' },
  ));
  const ruleId = 'focus-visible';
  first.page.status = 'complete'; second.page.status = 'complete';
  const firstRule = first.ruleResults.find(rule => rule.ruleId === ruleId);
  const secondRule = second.ruleResults.find(rule => rule.ruleId === ruleId);
  firstRule.outcome = 'passed'; firstRule.summary = 'Resumo passed da primeira página.';
  secondRule.outcome = 'failed'; secondRule.summary = 'Resumo failed autoritativo.';
  const raw = aggregateBatchAudits({
    batchAuditId: 'batch-meta', pageResults: [first, second],
    startedAt: OPTIONS.now(), endedAt: OPTIONS.now(), status: 'complete',
  });
  const aggregated = raw.ruleResults.find(rule => rule.ruleId === ruleId);
  assert.equal(aggregated.outcome, 'failed');
  assert.equal(aggregated.impact, secondRule.impact);
  assert.equal(aggregated.summary, 'Resultado consolidado do lote: falha confirmada.');
  const one = structuredClone(first);
  one.ruleResults.find(rule => rule.ruleId === ruleId).outcome = 'failed';
  const onePage = aggregateBatchAudits({
    batchAuditId: 'batch-meta-one', pageResults: [one],
    startedAt: OPTIONS.now(), endedAt: OPTIONS.now(), status: 'complete',
  });
  assert.equal(
    onePage.ruleResults.find(rule => rule.ruleId === ruleId).summary,
    'Resultado consolidado do lote: falha confirmada.',
  );

  const failedPage = createBatchFailurePage({
    pageId: 'page-2', requestedUrl: 'https://failed.example.test/', status: 'failed', attempted: true,
    startedAt: OPTIONS.now(), endedAt: OPTIONS.now(),
    code: 'BATCH_PAGE_FAILED', message: 'A página não pôde ser auditada.',
  });
  first.ruleResults.find(rule => rule.ruleId === ruleId).outcome = 'inapplicable';
  assert.throws(() => aggregateBatchAudits({
    batchAuditId: 'batch-status-tamper', pageResults: [first, failedPage],
    startedAt: OPTIONS.now(), endedAt: OPTIONS.now(), status: 'complete',
  }), /status|páginas|sessão/iu);
  const partial = aggregateBatchAudits({
    batchAuditId: 'batch-status-safe', pageResults: [first, failedPage],
    startedAt: OPTIONS.now(), endedAt: OPTIONS.now(), status: 'partial',
  });
  const partialRule = partial.ruleResults.find(rule => rule.ruleId === ruleId);
  assert.equal(partialRule.outcome, 'cantTell');
  assert.equal(partialRule.summary, 'Resultado consolidado do lote: não foi possível concluir.');
  assert.equal(partial.itemResults.find(item => item.ruleIds.includes(ruleId)).outcome, 'cantTell');
});

test('preserves a legitimate batch mix of failed and cantTell page occurrences under one failed aggregate rule', async () => {
  const first = structuredClone(await remapAuditPage(
    await childModel('child-mixed-1', 'https://mixed-one.example.test/'),
    { batchAuditId: 'batch-mixed', pageId: 'page-1' },
  ));
  const second = withPageWindow(await remapAuditPage(
    await childModel('child-mixed-2', 'https://mixed-two.example.test/'),
    { batchAuditId: 'batch-mixed', pageId: 'page-2' },
  ), '2026-08-28T11:00:30.000Z', '2026-08-28T11:01:00.000Z');
  const ruleId = 'focus-order';
  const secondRule = second.ruleResults.find(rule => rule.ruleId === ruleId);
  const secondOccurrence = second.occurrences.find(occurrence => occurrence.ruleId === ruleId);
  secondRule.outcome = 'failed';
  secondRule.summary = canonicalCoreRuleSummary(ruleId, 'failed');
  secondOccurrence.outcome = 'failed';
  secondOccurrence.justification = canonicalCoreRuleSummary(ruleId, 'failed');
  secondOccurrence.confidence = 'high';
  secondOccurrence.testedWcagRefs = [...secondOccurrence.sourceWcagRefs];
  secondOccurrence.wcagRefs = [...secondOccurrence.testedWcagRefs];
  secondOccurrence.foreignBenchmarkRefs = [...section508ReferencesForWcag(secondOccurrence.testedWcagRefs)];
  secondOccurrence.legalAnalysis = { basisRef: CONSUMER_ACCESSIBILITY_FIXED_BASIS.id };
  second.manualReview = second.manualReview.filter(entry => entry.occurrenceId !== secondOccurrence.occurrenceId);

  const raw = aggregateBatchAudits({
    batchAuditId: 'batch-mixed', pageResults: [first, second],
    startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z', status: 'partial',
  });
  const final = await enrichAuditForReport(raw, OPTIONS);
  assert.equal(final.ruleResults.find(rule => rule.ruleId === ruleId).outcome, 'failed');
  assert.deepEqual(final.occurrences.filter(value => value.ruleId === ruleId).map(value => value.outcome), [
    'cantTell', 'failed',
  ]);
});

test('allocates distinct stable ordinals for the reported legacy 32-bit collision pair', async () => {
  const child = structuredClone(await childModel('child-collision', 'https://collision.example.test/'));
  const firstOccurrence = child.occurrences[0];
  const firstReview = child.manualReview[0];
  firstOccurrence.occurrenceId = 'occurrence-axe-0001179a';
  firstReview.occurrenceId = firstOccurrence.occurrenceId;
  const secondOccurrence = {
    ...structuredClone(firstOccurrence), occurrenceId: 'occurrence-axe-0001e467', nodeId: 'n-2',
    target: { ...structuredClone(firstOccurrence.target), nodeId: 'n-2' },
    evidenceIds: [], evidenceRefs: [],
  };
  child.ruleResults.find(rule => rule.ruleId === firstOccurrence.ruleId).targets.push('n-2');
  child.occurrences.push(secondOccurrence);
  child.manualReview.push({ ...structuredClone(firstReview), occurrenceId: 'occurrence-axe-0001e467' });

  const first = await remapAuditPage(child, { batchAuditId: 'batch-collision', pageId: 'page-1' });
  const repeated = await remapAuditPage(child, { batchAuditId: 'batch-collision', pageId: 'page-1' });
  assert.deepEqual(first.occurrences.map(value => value.occurrenceId), [
    'occurrence-page-1-000001', 'occurrence-page-1-000002',
  ]);
  assert.deepEqual(first.occurrences.map(value => value.occurrenceId), repeated.occurrences.map(value => value.occurrenceId));
  assert.deepEqual(first.manualReview.map(value => value.occurrenceId), first.occurrences.map(value => value.occurrenceId));
});

test('represents never-started cancellation without pixels, findings or observed redirect', () => {
  const page = createBatchFailurePage({
    pageId: 'page-4', requestedUrl: 'https://four.example.test/?session=REMOVE&view=public',
    status: 'cancelled', attempted: false,
    startedAt: '2026-08-28T11:03:00.000Z', endedAt: '2026-08-28T11:03:00.000Z',
    code: 'BATCH_CANCELLED', message: 'A página não foi iniciada porque o lote foi cancelado.',
  });
  assert.equal(page.page.attempted, false);
  assert.equal(page.page.finalUrlObserved, false);
  assert.equal(page.page.finalUrl, 'https://four.example.test/');
  assert.deepEqual(page.occurrences, []);
  assert.deepEqual(page.evidence, []);
  assert.doesNotMatch(JSON.stringify(page), /REMOVE|session=/u);
});

test('builds a valid revisable model when every page failed or was cancelled before producing a child template', async () => {
  const finalOptions = { ...OPTIONS, manifestVersion: '2.0.0', browserVersion: 'Chrome/152.0.0.0' };
  const template = createBatchReportTemplate(finalOptions);
  for (const scenario of [
    { status: 'failed', pageStatus: 'failed', attempted: true, code: 'BATCH_PAGE_FAILED' },
    { status: 'cancelled', pageStatus: 'cancelled', attempted: false, code: 'BATCH_CANCELLED' },
  ]) {
    const pageResults = ['one', 'two'].map((name, index) => createBatchFailurePage({
      pageId: `page-${index + 1}`, requestedUrl: `https://${name}.example.test/?token=REMOVE&view=public`,
      status: scenario.pageStatus, attempted: scenario.attempted,
      startedAt: scenario.attempted
        ? `2026-08-28T11:00:0${index}.000Z`
        : '2026-08-28T11:00:00.000Z',
      endedAt: scenario.attempted
        ? `2026-08-28T11:00:0${index + 1}.000Z`
        : '2026-08-28T11:00:00.000Z',
      code: scenario.code,
      message: scenario.status === 'cancelled'
        ? 'A página não foi iniciada porque o lote foi cancelado.'
        : 'A página não pôde ser auditada.',
    }));
    const raw = aggregateBatchAudits({
      batchAuditId: `batch-${scenario.status}`, pageResults,
      startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z',
      status: scenario.status, progress: [], diagnostics: [], template,
    });
    const final = await enrichAuditForReport(raw, finalOptions);
    assert.equal(final.session.status, scenario.status);
    assert.equal(final.versions.extension, '2.0.0');
    assert.equal(final.versions.browser, 'Chrome/152.0.0.0');
    assert.equal(final.normative.edition, 'ABNT NBR 17225:2025');
    assert.equal(final.pages.length, 2);
    assert.equal(final.itemResults.length, 146);
    assert.ok(final.itemResults.every(item => item.outcome === 'cantTell'));
    assert.deepEqual(final.occurrences, []);
    assert.deepEqual(final.evidence, []);
    assert.match(final.integrity.canonicalModelHash, /^[a-f0-9]{64}$/u);
    assert.doesNotMatch(JSON.stringify(final), /REMOVE|token=/u);
  }
});

test('no lote, a resposta "conforme" não dá o item por atendido quando outra página ficou sem auditoria (1.2.0)', async () => {
  const child = await childModel('child-reviewed-gap', 'https://reviewed-gap.example.test/');
  const reviewed = recordReviewDecision(child, {
    auditId: child.auditId, itemId: '5.1.4', occurrenceId: 'occ-1', answer: 'conforme',
    evaluator: 'Pessoa avaliadora', decidedAt: '2026-08-28T11:01:00.000Z', mode: 'assisted',
  });
  assert.equal(reviewed.itemResults.find(item => item.id === '5.1.4').outcome, 'passed');
  const remapped = await remapAuditPage(reviewed, { batchAuditId: 'batch-reviewed-gap', pageId: 'page-1' });
  const window = { startedAt: '2026-08-28T11:00:00.000Z', endedAt: '2026-08-28T11:01:00.000Z' };

  const complete = await enrichAuditForReport(aggregateBatchAudits({
    batchAuditId: 'batch-reviewed-gap', pageResults: [remapped], ...window, status: 'partial',
  }), OPTIONS);
  assert.equal(complete.itemResults.find(item => item.id === '5.1.4').outcome, 'passed');

  const failedPage = createBatchFailurePage({
    pageId: 'page-2', requestedUrl: 'https://gap.example.test/', status: 'failed', attempted: true,
    startedAt: '2026-08-28T11:00:46.000Z', endedAt: '2026-08-28T11:00:50.000Z',
    code: 'BATCH_PAGE_FAILED', message: 'A página não pôde ser auditada.',
  });
  const withGap = await enrichAuditForReport(aggregateBatchAudits({
    batchAuditId: 'batch-reviewed-gap', pageResults: [remapped, failedPage], ...window, status: 'partial',
  }), OPTIONS);
  const item = withGap.itemResults.find(value => value.id === '5.1.4');
  assert.equal(item.originalOutcome, 'cantTell');
  assert.equal(item.outcome, 'cantTell');
  assert.ok(withGap.itemResults.every(value => value.outcome !== 'passed'),
    'com uma página sem auditoria, nenhum item do lote pode constar como atendido');
});
