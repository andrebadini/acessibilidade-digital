import assert from 'node:assert/strict';
import test from 'node:test';

import { decodePngDataUrl } from '../../src/core/evidence/png.js';
import { createInstalledCoreRuleInventory } from '../../src/core/rules/core-rule-inventory.js';
import { enrichAuditForReport } from '../../src/core/report/enrich-audit.js';
import { renderHtmlReport } from '../../src/core/report/html.js';
import { sha256Hex } from '../../src/core/report/hash.js';
import { buildPanelSummary } from '../../src/panel/panel-summary.js';
import { SAMPLE_AUDIT } from '../../fixtures/audits/sample-audit.js';
import { buildReportView } from '../../src/review/report-view.js';
import { renderTechnicalJson } from '../../src/core/report/earl-json.js';

// 1.2.0: os relatórios legíveis (HTML, PDF e a tela) não mostram impressões digitais (SHA-256), IDs de
// evidência nem anexo com fichas. As imagens aparecem junto das constatações, cada PNG uma vez no arquivo.
// O JSON técnico continua com os hashes, porque o armazenamento os valida.

const ELEMENT_PNG_SHA256 = await sha256Hex(
  decodePngDataUrl(SAMPLE_AUDIT.evidence.find(evidence => evidence.kind === 'element').dataUrl).bytes);

async function fixture() {
  const inventory = await createInstalledCoreRuleInventory();
  const draft = structuredClone(SAMPLE_AUDIT);
  const element = draft.evidence.find(evidence => evidence.kind === 'element');
  element.binarySha256 = ELEMENT_PNG_SHA256;
  element.metadata = { width: 128, height: 88, highlightBox: { x: 24, y: 12, width: 80, height: 40, coordinateSpace: 'capture-css-px' } };
  draft.integrity.canonicalModelHash = 'pending';
  draft.integrity.evidenceManifestHash = 'pending';
  const model = await enrichAuditForReport(draft, {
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
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  return { model, view };
}

function visible(html) {
  return html.replace(/<style[^>]*>[\s\S]*?<\/style>|<script[^>]*>[\s\S]*?<\/script>|<meta[^>]*>/gu, ' ').replace(/<[^>]*>/gu, ' ');
}

test('o HTML e o PDF entregues não trazem impressão digital nem ID de evidência, e o JSON continua com elas', async () => {
  const { model, view } = await fixture();
  const element = model.evidence.find(evidence => evidence.kind === 'element');
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    assert.equal(html.includes(element.hash), false, `forPrint=${forPrint}: hash do registro`);
    assert.equal(html.includes(element.binarySha256), false, `forPrint=${forPrint}: hash do arquivo PNG`);
    assert.doesNotMatch(visible(html), /SHA-256|hash|impressão digital|integridade/iu, `forPrint=${forPrint}`);
    for (const evidence of view.technicalEvidence) {
      assert.equal(visible(html).includes(evidence.evidenceId), false, `forPrint=${forPrint}: ${evidence.evidenceId}`);
    }
    assert.doesNotMatch(html, /data-report-annex|Anexo de evidências/u, `forPrint=${forPrint}: sem anexo de fichas`);
  }
  const json = renderTechnicalJson(model);
  assert.ok(json.includes(element.hash), 'o registro técnico completo segue no JSON');
  assert.ok(json.includes(element.binarySha256));
});

test('as imagens aparecem junto das constatações, e cada PNG entra uma vez no arquivo', async () => {
  const { model, view } = await fixture();
  const element = model.evidence.find(evidence => evidence.kind === 'element');
  for (const forPrint of [false, true]) {
    const html = renderHtmlReport(model, { reportView: view, forPrint });
    const card = html.slice(html.indexOf('data-report-item-card="5.1.1"')).split('</article>')[0];
    assert.match(card, /data-report-example="element"[\s\S]*<svg class="evidence-media evidence-media--marked"[^>]*><use href="#report-image-\d+"/u);
    assert.equal(html.split(element.dataUrl).length - 1, 1, `forPrint=${forPrint}`);
  }
});

test('o relatório autônomo (rota sem ReportView) mantém o anexo numerado, sem impressões digitais', async () => {
  const { model } = await fixture();
  const html = renderHtmlReport(model);
  const element = model.evidence.find(evidence => evidence.kind === 'element');
  const annexNumber = model.evidence.indexOf(element) + 1;
  assert.match(html, /<h2 id="anexos-titulo">Anexo de evidências<\/h2>/u);
  assert.match(html, new RegExp(`<a href="#evidencia-${annexNumber}">ver Anexo de evidências, item ${annexNumber}</a>`, 'u'));
  const card = html.slice(html.indexOf(`id="evidencia-${annexNumber}"`)).split('</article>')[0];
  assert.match(card, new RegExp(`Item ${annexNumber} — ${element.evidenceId}`, 'u'));
  assert.equal(html.includes(element.binarySha256), false);
  assert.doesNotMatch(visible(html), /SHA-256/u);
});
