import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

// Campo "Nome da pessoa avaliadora" (1.2.1): bloco próprio, acima de "Baixar relatório", oculto até o
// relatório ser montado, e sempre o MESMO nó a cada remontagem (o nome e o foco não se perdem).

const read = path => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
const source = await read('src/review/review.js');
const mountSource = source.slice(source.indexOf('function mountReportView('), source.indexOf('\nasync function refreshCommittedReport('));

class Node {
  constructor(name, attributes = {}) {
    this.name = name; this.attributes = { ...attributes }; this.children = []; this.parentElement = null;
    this.hidden = false; this.open = false;
  }
  detach() {
    if (!this.parentElement) return;
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parentElement = null;
  }
  append(...nodes) { for (const node of nodes) { node.detach(); node.parentElement = this; this.children.push(node); } }
  prepend(node) { node.detach(); node.parentElement = this; this.children.unshift(node); }
  insertBefore(node, reference) {
    node.detach();
    node.parentElement = this;
    this.children.splice(this.children.indexOf(reference), 0, node);
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) child.detach(); this.append(...nodes); }
  contains(node) { for (let current = node; current; current = current.parentElement) if (current === this) return true; return false; }
  getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; }
  querySelector(selector) {
    const attribute = /^\[([^\]=]+)\]$/u.exec(selector)?.[1];
    for (const child of this.children) {
      if (attribute && child.getAttribute(attribute) !== null) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
}

function fixture() {
  const body = new Node('body');
  const document = { activeElement: body };
  const reportRoot = new Node('report-root');
  const evaluatorField = new Node('evaluator-field', { 'data-review-evaluator-field': '' });
  evaluatorField.hidden = true;
  const evaluator = new Node('input');
  Object.assign(evaluator, { value: '', selectionStart: 0, selectionEnd: 0, selectionDirection: 'none', selections: [] });
  evaluator.setSelectionRange = (start, end, direction) => {
    evaluator.selections.push([start, end, direction]);
    evaluator.selectionStart = start; evaluator.selectionEnd = end;
  };
  evaluatorField.append(new Node('label'), new Node('hint'), evaluator);
  const reviewControls = new Node('review-controls');
  reviewControls.hidden = true;
  const list = new Node('review-list');
  body.append(reportRoot, evaluatorField, reviewControls, list);
  // Mover um nó para fora do documento tira o foco dele, como no navegador.
  const focus = node => { document.activeElement = node; };
  for (const node of [evaluator, list]) node.focus = () => focus(node);
  const renders = [];
  const context = {
    document, reportRoot, evaluatorField, evaluator, reviewControls, list,
    returnToPage: {}, reportSourceExplanation: {}, reportSessionState: 'result',
    reportHighlightPolicy: {}, handleReportHighlightIntent() {}, requestExport() {},
    applyReportSourceControls() {}, refreshAllReportHighlightControls() {},
    renderReportView() {
      // A mesma ordem do relatório real: cabeçalho, "Baixar relatório", navegação, seções (a 4ª com o
      // alvo da verificação guiada).
      const report = new Node('report');
      const section = new Node('section-4');
      section.append(new Node('details', { 'data-review-controls-target': '' }));
      report.append(new Node('header', { 'data-report-header': '' }), new Node('actions', { 'data-report-executive-actions': '' }),
        new Node('nav'), section);
      renders.push(report);
      return report;
    },
  };
  const blurOnDetach = Node.prototype.detach;
  context.mountReportView = runInNewContext(`${mountSource}\nmountReportView`, context);
  // O navegador tira o foco do elemento que sai do documento.
  evaluator.detach = function detach() { if (document.activeElement === this) document.activeElement = body; blurOnDetach.call(this); };
  evaluatorField.detach = function detach() {
    if (this.contains(document.activeElement)) document.activeElement = body;
    blurOnDetach.call(this);
  };
  const view = { technicalEvidence: [], executive: { limitations: [] } };
  return { context, document, body, reportRoot, evaluatorField, evaluator, reviewControls, list, renders, view };
}

test('a página nasce com o campo do nome e os botões ocultos, em blocos separados', async () => {
  const html = await read('src/review/index.html');
  const field = /<div class="review-evaluator" data-review-evaluator-field hidden>([\s\S]*?)<\/div>/u.exec(html);
  assert.ok(field, 'o campo tem bloco próprio, oculto até o relatório ser montado');
  assert.match(field[1], /<label for="review-evaluator">Nome da pessoa avaliadora<\/label>/u);
  assert.match(field[1], /<input id="review-evaluator"[^>]*aria-describedby="review-evaluator-hint"/u);
  assert.match(html, /<div class="review-controls" hidden>/u);
  const controls = html.slice(html.indexOf('<div class="review-controls" hidden>'), html.indexOf('<div id="review-list"'));
  assert.doesNotMatch(controls, /review-evaluator/u, 'o nome não fica mais junto dos botões');
  for (const id of ['return-to-page', 'regenerate-report', 'delete-audit']) assert.match(controls, new RegExp(`id="${id}"`, 'u'));
  assert.match(controls, /href="#report-root"/u);
  // O CSS não pode vencer o `hidden` (os dois blocos têm `display: grid`).
  const css = await read('src/review/review.css');
  assert.match(css, /\.review-controls\[hidden\], \.review-evaluator\[hidden\] \{ display: none; \}/u);
});

test('montado o relatório, o campo fica acima de “Baixar relatório” e os dois blocos aparecem', () => {
  const { context, reportRoot, evaluatorField, reviewControls, list, view } = fixture();
  context.mountReportView(view);
  const [report] = reportRoot.children;
  assert.deepEqual(report.children.map(node => node.name), ['header', 'evaluator-field', 'actions', 'nav', 'section-4']);
  assert.equal(evaluatorField.hidden, false);
  assert.equal(reviewControls.hidden, false);
  // Os botões continuam antes da verificação guiada, e a lista dentro dela.
  const section = report.children.at(-1);
  assert.deepEqual(section.children.map(node => node.name), ['review-controls', 'details']);
  assert.equal(list.parentElement, section.children[1]);
});

test('sem montagem (carregando ou erro), nada aparece', () => {
  const { evaluatorField, reviewControls } = fixture();
  assert.equal(evaluatorField.hidden, true);
  assert.equal(reviewControls.hidden, true);
  // Os estados de erro do carregamento só escrevem a mensagem; nenhum deles mostra os controles.
  const start = source.slice(source.indexOf('async function start()'), source.indexOf('\nfunction reportStatusLine('));
  for (const message of ['Auditoria não identificada.', 'Relatório não autorizado.', 'Auditoria não encontrada.']) {
    assert.ok(start.includes(`status.textContent = '${message}'; return;`), message);
  }
  assert.ok(start.indexOf('mountReportView(view)') > start.indexOf("'Auditoria não encontrada.'"));
  assert.equal((source.match(/evaluatorField\.hidden = false/gu) ?? []).length, 1, 'só a montagem mostra o campo');
  assert.equal((source.match(/reviewControls\.hidden = false/gu) ?? []).length, 1, 'só a montagem mostra os botões');
});

test('a remontagem depois de uma resposta mantém o MESMO campo, o nome, o foco e o cursor', () => {
  const { context, document, reportRoot, evaluatorField, evaluator, view, renders } = fixture();
  context.mountReportView(view);
  evaluator.value = 'Fiscal Ana';
  evaluator.focus();
  evaluator.selectionStart = 3; evaluator.selectionEnd = 6; evaluator.selectionDirection = 'forward';
  context.mountReportView(view);
  assert.equal(renders.length, 2);
  const [report] = reportRoot.children;
  assert.equal(report, renders[1]);
  assert.equal(report.children[1], evaluatorField, 'o mesmo nó, na mesma posição');
  assert.equal(evaluatorField.children[2], evaluator);
  assert.equal(evaluator.value, 'Fiscal Ana');
  assert.equal(document.activeElement, evaluator, 'o foco volta ao campo');
  assert.deepEqual(evaluator.selections.at(-1), [3, 6, 'forward']);
});

test('quem tenta responder sem nome é levado ao campo, agora no topo', () => {
  for (const name of ['saveDecision', 'saveDecisionBatch', 'evaluatorNameOrWarn']) {
    const start = source.indexOf(`function ${name}(`);
    const body = source.slice(start, source.indexOf('\n}\n', start));
    assert.match(body, /if \(!(evaluatorName|name)\) \{\s*status\.textContent = '[^']+';\s*evaluator\.focus\(\);/u, name);
  }
  assert.ok(source.includes("'Informe o nome da pessoa avaliadora antes de responder.'"));
});
