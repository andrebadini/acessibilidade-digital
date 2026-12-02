/**
 * Texto das constatações (TXT) e campo do nome da pessoa avaliadora, num Chrome de verdade (1.2.1).
 *
 * O que se prova aqui:
 * (i) enquanto a página do relatório diz “Carregando a auditoria.” (e nos estados de erro) o campo do
 *     nome e os botões não aparecem; montado o relatório, o campo aparece logo acima de “Baixar
 *     relatório”;
 * (ii) o botão “Baixar texto das constatações (TXT)” grava um arquivo .txt de verdade no diretório de
 *     downloads — Blob + âncora com `download` na própria página da extensão, sem afrouxar a CSP —, com a
 *     remissão “Conforme item 3.N” e a frase do CDC; e, depois de uma resposta gravada (a tela é
 *     remontada), o arquivo seguinte já traz a constatação nova, com “…”, ou similar.
 */
import assert from 'node:assert/strict';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  command, evaluate, launchUnpackedExtension, resolveRealChromeTestBinary, startFixtureServer, waitForValue,
} from './support/real-chrome.mjs';

const documentSource = await readFile(new URL('./fixtures/tab-reading-guided.html', import.meta.url), 'utf8');
const NOTA_LINK = 'Saiba mais, link.';
const CDC = 'art. 6º, III e parágrafo único; art. 7º, caput; e art. 39, VIII, da Lei nº 8.078/1990, c/c o item';
const TXT_NAME = /^audita-.+-\d{8}T\d{9}Z-constatacoes\.txt$/u;

// Linha do tempo do campo do nome, gravada desde o início do documento: a cada mudança do DOM, o texto
// do status, se o relatório já está montado e se o campo e os botões estão visíveis.
const TIMELINE_SCRIPT = `(() => {
  const log = [];
  window.__evaluatorTimeline = log;
  const snapshot = () => {
    const field = document.querySelector('[data-review-evaluator-field]');
    const controls = document.querySelector('.review-controls');
    if (!field || log.length > 5000) return;
    log.push({
      status: document.querySelector('#review-status')?.textContent ?? null,
      mounted: Boolean(document.querySelector('#report-root [data-report-executive-actions]')),
      field: field.checkVisibility(),
      controls: controls ? controls.checkVisibility() : null,
    });
  };
  new MutationObserver(snapshot).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });
  document.addEventListener('DOMContentLoaded', snapshot);
})();`;

/** Espera um arquivo novo `-constatacoes.txt`, já completo, no diretório de downloads. */
async function waitForTxt(extension, known) {
  const deadline = Date.now() + 60_000;
  do {
    const names = await readdir(extension.downloadDirectory).catch(() => []);
    const fresh = names.filter(name => !known.has(name) && !name.startsWith('.'));
    if (fresh.length && !fresh.some(name => name.endsWith('.crdownload'))) {
      assert.equal(fresh.length, 1, `um clique, um arquivo: ${fresh.join(', ')}`);
      const bytes = await readFile(join(extension.downloadDirectory, fresh[0]));
      if (bytes.length > 0) return { name: fresh[0], text: bytes.toString('utf8') };
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  } while (Date.now() < deadline);
  assert.fail('o texto das constatações precisa chegar ao diretório de downloads');
}

const placement = `(() => {
  const field = document.querySelector('[data-review-evaluator-field]');
  const actions = document.querySelector('[data-report-executive-actions]');
  const header = document.querySelector('[data-report-header]');
  return {
    visible: field?.checkVisibility() ?? null,
    controlsVisible: document.querySelector('.review-controls')?.checkVisibility() ?? null,
    nextIsActions: field?.nextElementSibling === actions,
    afterHeader: Boolean(header && field && (header.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING)),
    above: Boolean(field && actions && field.getBoundingClientRect().bottom <= actions.getBoundingClientRect().top),
    beforeActionsTitle: actions?.querySelector('h2')?.textContent ?? null,
    label: field?.querySelector('label')?.textContent ?? null,
  };
})()`;

test('o campo do nome só aparece com o relatório montado, acima de “Baixar relatório”, e o TXT chega ao disco', { timeout: 420_000 }, async t => {
  const chromeBinary = resolveRealChromeTestBinary();
  assert.ok(chromeBinary, 'AUDITA_E2E_CHROME ou CHROME_BIN é obrigatório para o E2E real do texto das constatações.');
  const fixture = await startFixtureServer(t, new Map([
    ['/constatacoes', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: documentSource }],
  ]));
  const fixtureUrl = `${fixture.origin}/constatacoes`;
  const extension = await launchUnpackedExtension(t, {
    extensionPath: await realpath(fileURLToPath(new URL('../../', import.meta.url))),
    startUrl: fixtureUrl, chromeBinary, expectedMajor: 152, downloadMode: 'profile',
    viewport: { width: 1280, height: 900 },
  });

  // Estado de erro: um relatório que não existe não mostra o campo nem os botões.
  const missing = await extension.openExtensionPage({ path: '/src/review/index.html', query: { auditId: 'auditoria-inexistente' } });
  const missingState = await waitForValue(missing, `(() => ({
    status: document.querySelector('#review-status')?.textContent ?? '',
    field: document.querySelector('[data-review-evaluator-field]')?.checkVisibility() ?? null,
    controls: document.querySelector('.review-controls')?.checkVisibility() ?? null,
  }))()`, value => value?.status && value.status !== 'Carregando a auditoria.', { timeoutMs: 30_000, intervalMs: 50 });
  t.diagnostic(`relatório inexistente: ${JSON.stringify(missingState)}`);
  assert.match(missingState.status, /^(Relatório não autorizado|Auditoria não encontrada|Auditoria não identificada|Não foi possível carregar a revisão)\.$/u);
  assert.equal(missingState.field, false, 'sem relatório, o campo do nome fica oculto');
  assert.equal(missingState.controls, false, 'sem relatório, os botões ficam ocultos');

  // Auditoria por URL com captura integral (é ela que produz a leitura por Tab usada no fim).
  const panel = await extension.openSidePanelFromAction();
  await waitForValue(panel, `document.querySelector('[data-screen]')?.dataset.screen`, value => value === 'initial');
  await extension.click(panel, 'button[data-focus-id="open-url-form"][data-intent="OPEN_URL_FORM"]');
  await extension.click(panel, '[name="capture-mode"][value="full-evidence"]');
  await extension.evaluate(panel, `(() => {
    const input=document.querySelector('#audit-url, input[name="audit-url"]');
    input.value=${JSON.stringify(fixtureUrl)};
    input.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  })()`);
  await extension.click(panel, '[data-action="start-url-audit"]');
  const terminal = await waitForValue(panel, `(() => ({
    screen:document.querySelector('[data-screen]')?.dataset.screen??null,
    auditId:document.querySelector('[data-screen="result"]')?.dataset.auditId??null,
  }))()`, value => ['result', 'unavailable'].includes(value?.screen), { timeoutMs: 180_000, intervalMs: 50 });
  assert.equal(terminal.screen, 'result', 'a auditoria precisa concluir');
  const auditId = terminal.auditId;
  await extension.click(panel, '[data-action="open-report"], button[data-focus-id="open-report"]');
  const report = await extension.waitForReport({ auditId });
  await waitForValue(report, `Boolean(document.querySelector('button[data-report-citation-text-download]'))`, Boolean,
    { timeoutMs: 90_000, intervalMs: 50 });

  // (i) Recarrega o relatório com a linha do tempo gravada desde o primeiro byte do documento.
  await command(report, 'Page.enable');
  await command(report, 'Page.addScriptToEvaluateOnNewDocument', { source: TIMELINE_SCRIPT });
  await command(report, 'Page.reload', { ignoreCache: true });
  await waitForValue(report, `(() => document.readyState === 'complete' &&
    Boolean(document.querySelector('#report-root [data-report-executive-actions]')) &&
    Array.isArray(window.__evaluatorTimeline))()`, Boolean, { timeoutMs: 90_000, intervalMs: 50 });
  const timeline = await evaluate(report, 'window.__evaluatorTimeline');
  const before = timeline.filter(entry => !entry.mounted);
  t.diagnostic(`linha do tempo: ${timeline.length} instantes, ${before.length} antes da montagem`);
  assert.ok(before.some(entry => entry.status === 'Carregando a auditoria.'), 'a gravação pega o estado “Carregando a auditoria.”');
  assert.deepEqual(before.filter(entry => entry.field || entry.controls), [],
    'antes da montagem, nem o campo do nome nem os botões aparecem');
  assert.ok(timeline.some(entry => entry.mounted && entry.field && entry.controls), 'montado o relatório, os dois aparecem');
  const placed = await evaluate(report, placement);
  assert.deepEqual(placed, {
    visible: true, controlsVisible: true, nextIsActions: true, afterHeader: true, above: true,
    beforeActionsTitle: 'Baixar relatório', label: 'Nome da pessoa avaliadora',
  });
  await extension.evaluate(report, `document.querySelector('[data-report-header]').scrollIntoView({ behavior:'instant', block:'start' })`);
  await extension.captureJourney('report-evaluator-and-txt', report, { captureBeyondViewport: false });

  // (ii) Primeiro TXT: um parágrafo por cartão com texto para citação, na ordem e com o número do cartão.
  const option = await evaluate(report, `(() => {
    const button = document.querySelector('button[data-report-citation-text-download]');
    const help = document.getElementById((button.getAttribute('aria-describedby') ?? '').split(' ')[0]);
    const cards = [...document.querySelectorAll('[data-report-findings] [data-report-item-card]')]
      .filter(card => card.querySelector('[data-findings-citation]'))
      .map(card => ({ ref: card.querySelector('[data-report-item-ref]')?.getAttribute('data-report-item-ref') ?? null,
        pill: card.querySelector('[data-report-card-pills] > :first-child')?.textContent ?? null,
        citation: card.querySelector('[data-findings-citation]').textContent }));
    return { label: button.textContent, disabled: button.disabled, help: help?.textContent ?? null,
      inGroup: Boolean(button.closest('[data-report-export-formats]')), cards };
  })()`);
  assert.equal(option.label, 'Baixar texto das constatações (TXT)');
  assert.equal(option.disabled, false);
  assert.equal(option.inGroup, true, 'o botão fica na seção “Baixar relatório”');
  assert.equal(option.help, 'Texto para citação de cada desconformidade, para colar em ofício, notificação ou auto.');
  assert.ok(option.cards.length > 0, 'a fixture tem desconformidade automática com texto para citação');
  for (const card of option.cards) {
    assert.match(card.ref ?? '', /^3\.\d+$/u);
    assert.equal(card.pill, `Item ${card.ref} do relatório`);
  }
  const known = new Set(await readdir(extension.downloadDirectory).catch(() => []));
  await extension.click(report, 'button[data-report-citation-text-download]');
  const first = await waitForTxt(extension, known);
  known.add(first.name);
  t.diagnostic(`arquivo: ${first.name} (${Buffer.byteLength(first.text)} bytes)`);
  assert.match(first.name, TXT_NAME);
  const lines = first.text.split('\n');
  assert.equal(lines[0], 'Constatações de desconformidade — texto para citação');
  assert.match(lines[1], /^Relatório de acessibilidade digital — Audita Acessibilidade \d+\.\d+\.\d+$/u);
  assert.equal(lines[2], `Página avaliada: ${fixtureUrl}`);
  assert.match(lines[3], /^Data da auditoria: \d{2}\/\d{2}\/\d{4}/u);
  assert.match(lines[4], /seção 3 do relatório \(HTML ou PDF\) baixado desta mesma auditoria\. Quem usa o texto confere e adapta\.$/u);
  const paragraphs = first.text.trimEnd().split('\n\n').slice(1);
  assert.deepEqual(paragraphs, option.cards.map(card =>
    `Conforme item ${card.ref} do Relatório de acessibilidade digital gerado pela ferramenta Audita Acessibilidade, ${card.citation.charAt(0).toLocaleLowerCase('pt-BR')}${card.citation.slice(1)}`),
  'o arquivo repete, cartão a cartão, o texto para citação da tela');
  assert.ok(paragraphs.every(paragraph => paragraph.startsWith('Conforme item 3.') && paragraph.includes(CDC)),
    'cada parágrafo traz a remissão ao relatório e a frase do CDC');
  assert.doesNotMatch(first.text, /SHA-256|sha256/iu, 'sem hash no texto');
  assert.ok(!first.text.includes(auditId), 'sem o ID interno da auditoria no texto');
  const result = await waitForValue(report, `document.querySelector('[data-report-citation-text-result]')?.textContent ?? ''`,
    value => value.length > 0, { timeoutMs: 10_000, intervalMs: 50 });
  assert.match(result, /^Download do texto iniciado, com \d+ constataç(ão|ões)\. Confira a pasta de downloads do navegador\.$/u);

  // Uma resposta gravada remonta a tela; o TXT seguinte já reflete a visão nova.
  await evaluate(report, `(() => {
    const field=document.querySelector('#review-evaluator');
    field.value='Fiscal de teste';
    field.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  })()`);
  await waitForValue(report, `document.querySelectorAll('[data-tab-reading-row]').length`, value => value > 0, { timeoutMs: 60_000, intervalMs: 50 });
  const linkRow = await evaluate(report, `[...document.querySelectorAll('[data-tab-reading-row]')]
    .find(row => row.querySelector('.lay-tab-selector')?.textContent === 'a#tab-link')?.getAttribute('data-tab-reading-row') ?? null`);
  assert.ok(linkRow, 'a parada do link existe na leitura por Tab');
  const revisionBefore = await evaluate(report, `document.querySelector('[data-report-model-revision]')?.getAttribute('data-report-model-revision')`);
  await extension.click(report, `[data-tab-reading-row="${linkRow}"] [data-tab-reading-answer="não conforme"]`);
  await waitForValue(report, `Boolean(document.querySelector('[data-tab-reading-row="${linkRow}"] textarea'))`, Boolean, { timeoutMs: 10_000, intervalMs: 25 });
  await extension.evaluate(report, `(() => {
    const textarea=document.querySelector('[data-tab-reading-row="${linkRow}"] textarea');
    textarea.value=${JSON.stringify(NOTA_LINK)};
    textarea.dispatchEvent(new Event('input',{bubbles:true}));
    return true;
  })()`);
  await extension.click(report, `[data-tab-reading-row="${linkRow}"] .lay-confirm-fail`);
  await waitForValue(report, `document.querySelector('[data-report-model-revision]')?.getAttribute('data-report-model-revision')`,
    value => value && value !== revisionBefore, { timeoutMs: 60_000, intervalMs: 50 });
  // A remontagem manteve o MESMO campo, com o nome, acima de “Baixar relatório”.
  assert.equal(await evaluate(report, `document.querySelector('#review-evaluator').value`), 'Fiscal de teste');
  assert.equal((await evaluate(report, placement)).nextIsActions, true);
  await extension.click(report, 'button[data-report-citation-text-download]');
  const second = await waitForTxt(extension, known);
  t.diagnostic(`segundo arquivo: ${second.name}`);
  assert.match(second.name, TXT_NAME);
  // O ponto final da sugestão sai de dentro das aspas.
  assert.ok(second.text.includes('O que deveria dizer: “Saiba mais, link”, ou similar.'), 'a constatação nova entra no arquivo seguinte');
  assert.ok(!first.text.includes('ou similar'), 'o primeiro arquivo era o da tela antes da resposta');
  const secondParagraphs = second.text.trimEnd().split('\n\n').slice(1);
  assert.ok(secondParagraphs.every(paragraph => /^Conforme item 3\.\d+ do Relatório/u.test(paragraph) && paragraph.includes(CDC)));
});
