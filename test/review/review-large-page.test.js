import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

// Duas mensagens medidas na revisão de páginas grandes (1.1.56): o segundo pedido de relatório durante uma
// exportação longa era recusado como se a geração tivesse falhado, e "Mostrar na página" era oferecido
// para elementos sem localização registrada, que só eram recusados depois do clique.
const source = await readFile(new URL('../../src/review/review.js', import.meta.url), 'utf8');

function functionSource(name) {
  const start = source.search(new RegExp(`(?:async )?function ${name}\\(`, 'u'));
  assert.ok(start >= 0, name);
  const end = source.indexOf('\n}\n', start);
  return source.slice(start, end + 2);
}

function functionSources(names) {
  return names.map(functionSource).join('\n');
}

test('um pedido de relatório durante outra geração diz que há uma em andamento', async () => {
  const { describeExportRequestFailure, exportDeliveryText } = await import('../../src/export/export-outcome-message.js');
  const describe = code => exportDeliveryText(describeExportRequestFailure(code));
  assert.match(describe('EXPORT_ALREADY_ACTIVE'), /já há uma geração do relatório em andamento/u);
  // A aba de exportação é criada em segundo plano e NÃO fecha sozinha: a frase diz onde ela está e o
  // que a pessoa faz, sem prometer um fechamento que não acontece.
  assert.doesNotMatch(describe('EXPORT_ALREADY_ACTIVE'), /fecha sozinha/u);
  assert.match(describe('EXPORT_ALREADY_ACTIVE'), /“Gerando relatório” aberta em segundo plano/u);
  assert.match(describe('EXPORT_ALREADY_ACTIVE'), /feche a aba “Gerando relatório” e peça o relatório outra vez/u);
  assert.match(describe('EXPORT_LEASE_DENIED'), /ainda está terminando/u);
  // 1.2.1: a frase genérica sozinha não aparece mais — código desconhecido ou sem resposta também dizem
  // a etapa e o que fazer.
  for (const code of ['REPORT_OPERATION_FAILED', undefined, null]) {
    const text = describe(code);
    assert.notEqual(text, 'Não foi possível gerar o relatório atualizado.');
    assert.match(text, /Etapa: no pedido do download/u);
    assert.match(text, /Recarregue esta aba do relatório/u);
  }
  // A tela do relatório usa esse texto em toda recusa do pedido.
  assert.match(source, /showExportOutcome\(describeExportRequestFailure\(response\?\.code \?\? null, requestedFormats \?\? undefined\)\)/u);
  assert.doesNotMatch(source, /'Não foi possível gerar o relatório atualizado\.'/u);
});

class Node {
  constructor(className = '') { this.className = className; this.hidden = false; this.isConnected = true; this.next = null; this.text = ''; }
  get classList() { return { contains: name => this.className.split(' ').includes(name) }; }
  get textContent() { return this.text; }
  set textContent(value) { this.text = value; }
  setAttribute(name) { this[name] = true; }
  hasAttribute(name) { return this[name] === true; }
  after(node) { this.next = node; }
}

function environment(availability, { crop = null } = {}) {
  const show = new Node('lay-show');
  const card = new Node('lay-card');
  card.querySelector = selector => {
    if (selector === 'button.lay-show') return show;
    if (selector === '.lay-locate-note') return show.next;
    if (selector === '.lay-crop') return crop;
    return null;
  };
  const requests = [];
  const context = {
    reportSessionState: 'result',
    highlightAvailability: new Map(),
    highlightableOccurrence: () => 'occ-1',
    el: (tag, text, className) => Object.assign(new Node(className), { tag, text }),
    async handleReportHighlightIntent(intent, options) {
      requests.push({ intent, options });
      context.highlightAvailability.set('occ-1', availability);
      return true;
    },
  };
  runInNewContext(
    `${functionSources(['locateSentence', 'cardHasImage', 'checkShowOnPage'])}\nthis.checkShowOnPage = checkShowOnPage;`, context);
  return { context, show, card, requests };
}

test('nenhuma mensagem manda procurar a captura em outro lugar', () => {
  assert.doesNotMatch(source, /captura registrada no cartão/u);
  assert.match(functionSource('locateSentence'), /no recorte acima, neste mesmo cartão/u);
  assert.match(functionSource('locateSentence'), /Esta auditoria não guardou imagem deste elemento\./u);
});

test('ao abrir o cartão, um elemento sem localização troca o botão por uma explicação', async () => {
  const env = environment({ state: 'unavailable', reason: 'no-binding' });
  await env.context.checkShowOnPage({}, env.card);
  assert.deepEqual(env.requests.map(request => request.intent.type), ['GET_HIGHLIGHT_AVAILABILITY']);
  assert.equal(env.requests[0].options.announce, false);
  assert.equal(env.show.hidden, true);
  assert.match(env.show.next.text, /não tem localização registrada nesta auditoria/u);
  assert.match(env.show.next.text, /Esta auditoria não guardou imagem deste elemento\./u);
  await env.context.checkShowOnPage({}, env.card);
  assert.equal(env.requests.length, 1, 'com o botão já trocado, não consulta de novo');
});

test('com o recorte no cartão, a explicação aponta para a imagem que está logo acima', async () => {
  const env = environment({ state: 'unavailable', reason: 'no-binding' }, { crop: new Node('lay-crop') });
  await env.context.checkShowOnPage({}, env.card);
  assert.match(env.show.next.text, /A imagem deste elemento está no recorte acima, neste mesmo cartão\./u);
  assert.doesNotMatch(env.show.next.text, /não guardou imagem/u);
});

test('sem imagem no cartão, a explicação diz o que procurar na página', async () => {
  const env = environment({ state: 'unavailable', reason: 'no-binding' });
  await env.context.checkShowOnPage({ element: { label: 'Botão “Buscar”' } }, env.card);
  assert.match(env.show.next.text, /Elemento desta pergunta: Botão “Buscar”\./u);
  assert.match(env.show.next.text, /não guardou imagem deste elemento/u);
});

test('um elemento com destaque disponível, ou indisponível por outro motivo, mantém o botão', async () => {
  for (const availability of [
    { state: 'available' },
    { state: 'unavailable', reason: 'expired' },
    { state: 'unavailable', reason: 'live-proof-failed' },
  ]) {
    const env = environment(availability);
    await env.context.checkShowOnPage({}, env.card);
    assert.equal(env.show.hidden, false, JSON.stringify(availability));
    assert.equal(env.show.next, null);
  }
  const viewOnly = environment({ state: 'unavailable', reason: 'no-binding' });
  viewOnly.context.reportSessionState = 'view-only';
  await viewOnly.context.checkShowOnPage({}, viewOnly.card);
  assert.equal(viewOnly.requests.length, 0, 'sem a página auditada, não há consulta');
});
