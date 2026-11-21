import assert from 'node:assert/strict';
import test from 'node:test';

import { createInstalledCoreRuleInventory } from '../../src/core/rules/core-rule-inventory.js';
import { enrichAuditForReport } from '../../src/core/report/enrich-audit.js';
import { decodePngDataUrl } from '../../src/core/evidence/png.js';
import { sha256Hex } from '../../src/core/report/hash.js';
import { buildPanelSummary } from '../../src/panel/panel-summary.js';
import { SAMPLE_AUDIT } from '../../fixtures/audits/sample-audit.js';
import { buildReportView, evidenceDownloadTarget, renderReportView } from '../../src/review/report-view.js';
import { pngDataUrl } from '../support/png-fixture.js';

// A ficha de evidência (galeria da tela do relatório, 1.2.0) mostra a imagem com contorno, o elemento,
// o seletor curto, a data/hora e o botão de baixar o PNG original, com os bytes idênticos aos guardados.
// Impressões digitais e IDs ficam fora do texto legível; o JSON continua sendo o registro técnico.

const ELEMENT_FRAME_METADATA = Object.freeze({
  width: 128,
  height: 88,
  highlightBox: { x: 24, y: 12, width: 80, height: 40, coordinateSpace: 'capture-css-px' },
});

async function fixture({ mutateDraft } = {}) {
  const inventory = await createInstalledCoreRuleInventory();
  const draft = structuredClone(SAMPLE_AUDIT);
  mutateDraft?.(draft);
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
  return { model, summary };
}

// O hash do arquivo é o dos pixels da amostra: um valor inventado é recusado pela verificação de
// integridade (e o teste abaixo, que apaga o campo, prova que ele é confiável quando existe).
const ELEMENT_PNG_SHA256 = await sha256Hex(
  decodePngDataUrl(SAMPLE_AUDIT.evidence.find(evidence => evidence.kind === 'element').dataUrl).bytes);

function withElementFrame(draft) {
  const element = draft.evidence.find(evidence => evidence.kind === 'element');
  element.metadata = structuredClone(ELEMENT_FRAME_METADATA);
  element.binarySha256 = ELEMENT_PNG_SHA256;
  return draft;
}

// O seletor mínimo deste arquivo lê ponto como classe; o cartão é achado pelo valor do atributo.
function itemCard(root, itemId) {
  return root.querySelectorAll('[data-report-item-card]').find(node => node.getAttribute('data-report-item-card') === itemId) ?? null;
}

async function panel(model, summary) {
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  return renderReportView({ view, document: new FakeDocument(), onExport() {} });
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = tagName.toUpperCase(); this.ownerDocument = ownerDocument; this.children = [];
    this.attributes = new Map(); this.dataset = {}; this.listeners = new Map(); this.hidden = false;
    this._text = ''; this.parentNode = null;
  }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(child => child.textContent).join(''); }
  // Fragmentos entram no lugar do próprio nó, como no DOM real: é assim que o texto linkificado continua
  // sendo filho direto do parágrafo da citação.
  append(...children) {
    for (const child of children) {
      if (child.tagName === '#FRAGMENT') { this.append(...child.children); continue; }
      child.parentNode = this; this.children.push(child);
    }
  }
  replaceChildren(...children) { this.children = []; this._text = ''; this.append(...children); }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
    if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/gu, (_all, letter) => letter.toUpperCase())] = String(value);
  }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(type, listener) { const values = this.listeners.get(type) ?? []; values.push(listener); this.listeners.set(type, values); }
  click() { for (const listener of this.listeners.get('click') ?? []) listener({ currentTarget: this }); }
  remove() { this.parentNode = null; }
  querySelectorAll(selector) {
    const output = [];
    const visit = node => { for (const child of node.children) { if (matches(child, selector)) output.push(child); visit(child); } };
    visit(this); return output;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

class FakeDocument {
  constructor() { this.body = new FakeElement('body', this); }
  createElement(tag) { return new FakeElement(tag, this); }
  createElementNS(_namespace, tag) { return new FakeElement(tag, this); }
  createTextNode(text) { const node = new FakeElement('#text', this); node.textContent = text; return node; }
  createDocumentFragment() { return new FakeElement('#fragment', this); }
}

function matches(node, selector) {
  const compounds = selector.trim().split(/\s+(?![^[]*\])/u);
  const target = compounds.pop();
  if (!matchesCompound(node, target)) return false;
  let ancestor = node.parentNode;
  for (let index = compounds.length - 1; index >= 0; index -= 1) {
    let found = false;
    while (ancestor) {
      const current = ancestor;
      ancestor = ancestor.parentNode;
      if (matchesCompound(current, compounds[index])) { found = true; break; }
    }
    if (!found) return false;
  }
  return true;
}

function matchesCompound(node, compound) {
  const tag = compound.match(/^[a-z][a-z0-9-]*/iu)?.[0];
  if (tag && node.tagName !== tag.toUpperCase()) return false;
  for (const match of compound.matchAll(/\.([a-z0-9_-]+)/giu)) {
    if (!(node.getAttribute('class') ?? '').split(/\s+/u).includes(match[1])) return false;
  }
  for (const match of compound.matchAll(/\[([^=\]]+)(?:="([^"]*)")?\]/gu)) {
    const value = node.getAttribute(match[1]);
    if (value === null || (match[2] !== undefined && value !== match[2])) return false;
  }
  return true;
}

test('o texto para citação não traz IDs de evidência nem links para fichas', async () => {
  const { model, summary } = await fixture({ mutateDraft: withElementFrame });
  const root = await panel(model, summary);
  const citations = root.querySelectorAll('[data-findings-citation]');
  assert.ok(citations.length > 0);
  for (const citation of citations) {
    assert.equal(citation.querySelectorAll('a').length, 0);
    assert.doesNotMatch(citation.textContent, /ev-[a-z0-9-]+|SHA-256|Evidência/u);
  }
});

test('a ficha mostra a imagem com contorno, o elemento, o seletor curto, a data/hora e o botão de download do PNG, sem SHA-256', async () => {
  const { model, summary } = await fixture({ mutateDraft: withElementFrame });
  const root = await panel(model, summary);
  const element = model.evidence.find(evidence => evidence.kind === 'element');
  const fiche = root.querySelector(`[data-report-evidence="${element.evidenceId}"]`);
  assert.ok(fiche);
  assert.equal(fiche.getAttribute('data-evidence-fiche'), '');
  assert.ok(fiche.querySelector('svg[data-evidence-treatment="target"]'), 'a imagem vem com o contorno do elemento');
  assert.deepEqual(fiche.querySelectorAll('dt').map(node => node.textContent), ['Elemento', 'Seletor', 'Data e hora da captura']);
  const text = fiche.textContent;
  assert.equal(text.includes(element.hash), false);
  assert.equal(text.includes(element.binarySha256), false);
  assert.doesNotMatch(text, /SHA-256|hash|impressão digital|confira|ev-control/iu);
  const download = fiche.querySelector('button[data-evidence-download]');
  assert.equal(download.textContent, 'Baixar imagem (PNG)');
  assert.equal(download.getAttribute('data-evidence-download'), element.evidenceId);
  assert.equal(root.querySelector('.evidence-fiche-help'), null, 'nenhum texto manda conferir hash');
});

test('o botão de download entrega os bytes exatos do PNG guardado, com o SHA-256 anunciado', async () => {
  const { model } = await fixture({ mutateDraft: withElementFrame });
  const element = model.evidence.find(evidence => evidence.kind === 'element');
  const target = evidenceDownloadTarget(element);
  assert.equal(target.fileName, `${element.evidenceId}.png`);
  assert.deepEqual(target.bytes, decodePngDataUrl(element.dataUrl).bytes);
  assert.equal(await sha256Hex(target.bytes), element.binarySha256, 'o arquivo salvo tem o hash que a ficha anuncia');
  assert.equal(evidenceDownloadTarget({ evidenceId: 'ev-x', dataUrl: 'data:image/png;base64,QUJD' }), null,
    'base64 não canônico não vira arquivo: o hash não poderia ser conferido');
});

test('auditoria anterior à 1.1.62 abre a ficha do mesmo jeito, sem falar de hash', async () => {
  const { model, summary } = await fixture({ mutateDraft: withElementFrame });
  const legacy = structuredClone(model);
  delete legacy.evidence.find(evidence => evidence.kind === 'element').binarySha256;
  const root = await panel(legacy, summary);
  const fiche = root.querySelector('[data-report-evidence="ev-control"]');
  assert.doesNotMatch(fiche.textContent, /SHA-256|hash|não registrado/iu);
  assert.equal(fiche.textContent.includes(ELEMENT_PNG_SHA256), false);
  assert.ok(fiche.querySelector('button[data-evidence-download]'));
});

test('a constatação mostra a miniatura do elemento com contorno, a partir do registro único de imagens', async () => {
  const { model, summary } = await fixture({ mutateDraft: withElementFrame });
  const root = await panel(model, summary);
  const card = itemCard(root, '5.1.1');
  const svg = card.querySelector('svg[data-evidence-treatment="failed"]');
  assert.ok(svg, 'a miniatura reusa o mesmo contorno do relatório entregue');
  const id = svg.querySelector('use').getAttribute('href').slice(1);
  const image = allNodes(root).find(node => node.tagName === 'IMAGE' && node.getAttribute('id') === id);
  assert.equal(image.getAttribute('href'), model.evidence.find(evidence => evidence.kind === 'element').dataUrl);
  assert.ok(svg.querySelector('rect[data-evidence-highlight="failed"]'));
  assert.match(svg.getAttribute('aria-label'), /Contorno vermelho: elemento com falha\./u);
  assert.equal(card.querySelectorAll('a[data-report-consult-evidence]').length, 0);
});

test('sem pixels do elemento, o exemplo diz que não há imagem em vez de mandar procurar a captura', async () => {
  const { model, summary } = await fixture({ mutateDraft(draft) {
    const element = draft.evidence.find(evidence => evidence.kind === 'element');
    delete element.dataUrl;
    delete element.metadata;
    delete element.binarySha256;
    return draft;
  } });
  const root = await panel(model, summary);
  const example = itemCard(root, '5.1.1').querySelector('[data-report-example]');
  assert.equal(example.querySelector('svg'), null);
  assert.equal(example.querySelector('.example__noimage').textContent, 'Sem imagem deste elemento.');
  assert.match(example.textContent, /#continuar/u);
});

// --- o recorte da captura integral nas telas do relatório vivo (1.1.62) -----------------------------
//
// O elemento que fica dentro da captura integral não tem miniatura própria: o que ele tem é a POSIÇÃO
// dele na imagem de página inteira. A tela do relatório tem de mostrar essa imagem recortada onde hoje
// mostra a miniatura — a constatação do quadro, a prévia da ocorrência e a ficha —, e as três apontam
// para a MESMA captura registrada uma única vez.

const INTEGRAL_WIDTH = 1280;
const INTEGRAL_HEIGHT = 1600;
const INTEGRAL_PNG = pngDataUrl(INTEGRAL_WIDTH / 16, INTEGRAL_HEIGHT / 16);
const INTEGRAL_SHA256 = await sha256Hex(decodePngDataUrl(INTEGRAL_PNG).bytes);
const ELEMENT_CROP_RECT = Object.freeze({ x: 100, y: 200, width: 320, height: 80 });

/** Auditoria em que o elemento não tem pixels próprios: só a posição na captura integral. */
function withoutOwnThumbnail(draft) {
  const fullPage = draft.evidence.find(evidence => evidence.kind === 'full-page');
  fullPage.dataUrl = INTEGRAL_PNG;
  fullPage.metadata = { width: INTEGRAL_WIDTH, height: INTEGRAL_HEIGHT };
  fullPage.hash = INTEGRAL_SHA256;
  const element = draft.evidence.find(evidence => evidence.kind === 'element');
  delete element.dataUrl;
  delete element.metadata;
  element.fullPageRect = { ...ELEMENT_CROP_RECT };
  element.fullPageEvidenceId = fullPage.evidenceId;
  return draft;
}

/** Todos os nós da árvore, para contar atributos que o seletor mínimo do teste não alcança. */
function allNodes(node, output = []) {
  output.push(node);
  for (const child of node.children) allNodes(child, output);
  return output;
}

const dataUrlImages = root => allNodes(root)
  .filter(node => (node.getAttribute('href') ?? '').startsWith('data:image/png'));

test('a constatação mostra o recorte da captura integral quando o elemento não tem miniatura', async () => {
  const { model, summary } = await fixture({ mutateDraft: withoutOwnThumbnail });
  const root = await panel(model, summary);
  const card = itemCard(root, '5.1.1');
  const svg = card.querySelector('svg[data-evidence-crop-source="ev-full"]');
  assert.ok(svg, 'a imagem mostrada é o recorte da captura integral');
  assert.ok(svg.querySelector('use'), 'os pixels vêm do registro compartilhado, referenciado por <use>');
  assert.equal(svg.querySelector('image'), null, 'nenhum PNG é copiado para dentro da figura do recorte');
  assert.equal(dataUrlImages(root).length, 1, 'a captura integral entra uma vez no documento inteiro');
});

test('a ficha da galeria também usa o recorte, sem repetir o PNG da página inteira', async () => {
  const { model, summary } = await fixture({ mutateDraft: withoutOwnThumbnail });
  const root = await panel(model, summary);
  const fiche = root.querySelector('[data-report-evidence="ev-control"]');
  const svg = fiche.querySelector('svg[data-evidence-crop-source="ev-full"]');
  assert.ok(svg && svg.querySelector('use'));
  assert.equal(dataUrlImages(root).length, 1, 'o mesmo PNG não é repetido por figura');
});
