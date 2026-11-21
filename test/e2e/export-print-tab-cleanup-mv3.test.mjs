import assert from 'node:assert/strict';
import test from 'node:test';
import { readdir, readFile, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { startFixtureServer, launchUnpackedExtension, resolveRealChromeTestBinary, evaluate, waitForValue, waitForFourDownloads } from './support/real-chrome.mjs';

// The current-page audit stores a review-ready model whose artifact is still pending, so its
// export takes the immutable revision path. That path must accept an honest partial receipt
// and deliver the four artifacts for real: this is the exact journey that used to fail with
// "Recibo completo da revisão imutável inválido." while closing the export tab silently.
//
// The page also carries credential-shaped content of its own, in text, in a value in ANOTHER node
// (inline element, table cell, JSON inside pre, after a void element, split across nodes, behind HTML
// entities), in an attribute value and in the URL — including a credential key in the query and in the
// fragment. Every one of these shapes was measured leaking by an independent review at some point. The sweep at the end of this test is only worth something if the material it sweeps
// exists, so the fixture makes it exist: without it the label scan was vacuously green (any list,
// including an empty one, cleared the homepage), and measuring non-vacuously is what found the
// snippet sanitizer shipping `senha: …` and `cartão: 4111 1111 1111 1111` into the delivered HTML
// and JSON.
const CREDENTIAL = 'S3GR3D0XYZQ';
const DOCUMENT = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Exportação da página atual</title></head>
<body><main><h1>Página avaliada</h1>
<p id="credential-text">senha: ${CREDENTIAL}</p>
<p id="credential-nested">token: <code>${CREDENTIAL}</code></p>
<table><tbody><tr><th scope="row">chave:</th><td>${CREDENTIAL}</td></tr></tbody></table>
<pre id="credential-json">{"senha": "${CREDENTIAL}"}</pre>
<p id="credential-multi">cartão: 4111 1111 1111 1111</p>
<p id="credential-br">token:<br>${CREDENTIAL}</p>
<p id="credential-newline">senha: ${CREDENTIAL.slice(0, 4)}
${CREDENTIAL.slice(4)}</p>
<p id="credential-suffix">senhaAtual: ${CREDENTIAL}</p>
<p id="credential-split"><span>chave</span>: <span>${CREDENTIAL}</span></p>
<pre id="credential-entity">{&quot;senha&quot;: &quot;${CREDENTIAL}&quot;}</pre>
<div id="credential-attribute" data-note="chave: ${CREDENTIAL}">Nota do autor</div>
<p id="adv-a1"><b>senha</b>: ${CREDENTIAL}</p>
<p id="adv-idioma">Cartão de crédito: ${CREDENTIAL}</p>
<p id="adv-janela">Número do cartão de crédito do titular: 4111 1111 1111 1111</p>
<p id="adv-parenteses">Senha (provisória): ${CREDENTIAL}</p>
<p id="adv-qualificado">Código de verificação: ${CREDENTIAL}</p>
<p id="adv-recuperacao">frase de recuperação: ${CREDENTIAL}</p>
<p id="adv-cauda">cartão de crédito ${CREDENTIAL}</p>
<input id="adv-seletor" title="senha ${CREDENTIAL}">
<p id="adv-a2">senha<!-- nota -->: ${CREDENTIAL}</p>
<p id="adv-a3">senha:<img alt="i">${CREDENTIAL}</p>
<p id="adv-a4">senha:<span></span>${CREDENTIAL}</p>
<p id="adv-a5">senha&nbsp;: ${CREDENTIAL}</p>
<p id="adv-a6">Senha atual: ${CREDENTIAL}</p>
<pre id="adv-a7">{&amp;quot;senha&amp;quot;: &amp;quot;${CREDENTIAL}&amp;quot;}</pre>
<p id="adv-a9"><b>senha</b> ${CREDENTIAL}</p>
<table><tbody><tr><th scope="row">senha:</th><td></td><td>${CREDENTIAL}</td></tr></tbody></table>
<pre id="adv-a11">{"code": "${CREDENTIAL}"}</pre>
<pre id="adv-a12">{"assertion": "${CREDENTIAL}"}</pre>
<p id="adv-a13">senha:<svg></svg>${CREDENTIAL}</p>
<a id="credential-query" href="/current?code=${CREDENTIAL}">código</a>
<a id="credential-hash" href="/current#assertion=${CREDENTIAL}">afirmação</a>
<a id="credential-encoded" href="/current?co%64e=${CREDENTIAL}">codificado</a>
<div id="credential-title" title="chave ${CREDENTIAL}">Título do autor</div>
<input id="credential-placeholder" placeholder="senha ${CREDENTIAL}" aria-label="Campo">
<img id="missing-alt" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
<button id="missing-name"></button><input id="missing-label" type="text">
<a href="/current">clique aqui</a></main></body></html>`;

// Fechar a aba de exportação durante a impressão do PDF não pode deixar a aba de impressão órfã: a página
// de exportação fecha a aba de impressão no `pagehide` (src/export/report-export.js). Sem isso, a aba blob:
// com o relatório ficava aberta. A mesma fixture e o mesmo percurso do teste de exportação da página atual.
test('fechar a aba de exportação durante o PDF fecha também a aba de impressão', { timeout: 420_000 }, async t => {
  const fixture = await startFixtureServer(t, new Map([
    ['/current', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: DOCUMENT }],
  ]));
  const extension = await launchUnpackedExtension(t, {
    extensionPath: await realpath(fileURLToPath(new URL('../../', import.meta.url))),
    startUrl: `${fixture.origin}/current?senha=${CREDENTIAL}&cpf=12345678900&id=7`, chromeBinary: resolveRealChromeTestBinary(), expectedMajor: 152,
    viewport: { width: 1280, height: 900 }, downloadMode: 'profile',
  });
  const panel = await extension.openSidePanelFromAction();
  await panel.command('Page.bringToFront');
  await waitForValue(panel, 'document.visibilityState', value => value === 'visible', { timeoutMs: 10_000 });
  await waitForValue(panel, `(() => {
    const input=document.querySelector('input[data-capture-mode="no-pixels"]');
    const button=document.querySelector('button[data-intent="START_ATTACHED"]');
    return Boolean(input&&!input.disabled&&button&&!button.disabled);
  })()`, value => value === true, { timeoutMs: 30_000, intervalMs: 50 });
  const sourceUrl = await evaluate(extension.startPage.page, 'location.href');
  await extension.click(panel, 'input[data-capture-mode="no-pixels"]');
  await extension.click(panel, 'button[data-intent="START_ATTACHED"]');
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const screen = await evaluate(panel, `document.querySelector('[data-screen]')?.dataset.screen ?? null`).catch(() => null);
    if (screen === 'result') break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  const auditId = await extension.readAttribute(panel, '[data-screen="result"]', 'data-audit-id');
  assert.match(auditId ?? '', /^[A-Za-z0-9._:-]{1,160}$/u);

  // Ask for one live marking before exporting. Besides being part of the required journey, this is
  // what makes the audit mint the highlight nonce — the value that binds one marking to one document.
  // Without it the nonce sweep below would have nothing to sweep and would pass vacuously.
  // A tela de resultado aparece antes de os cartões serem renderizados: ler a lista uma única vez já
  // falhou por corrida numa execução sob carga. A espera não afrouxa a asserção — ela continua exigindo
  // ao menos um achado confirmado —, só não confunde renderização com ausência.
  await waitForValue(panel,
    `document.querySelectorAll('[data-result-card][data-classification="failed"] button[data-intent="SELECT_OCCURRENCE"]').length`,
    value => typeof value === 'number' && value > 0, { timeoutMs: 30_000, intervalMs: 50 });
  const candidates = await evaluate(panel,
    `Array.from(document.querySelectorAll('[data-result-card][data-classification="failed"] button[data-intent="SELECT_OCCURRENCE"]'), element => element.dataset.focusId)`);
  assert.ok(candidates.length > 0, 'a fixture precisa produzir um achado confirmado para o destaque');
  let highlighted = false;
  for (const focusId of candidates) {
    await evaluate(panel, `(() => {
      const button = [...document.querySelectorAll('button[data-focus-id]')].find(node => node.dataset.focusId === ${JSON.stringify(focusId)});
      const group = button?.closest('details[data-abnt-group]');
      if (group && !group.open) group.querySelector('summary').click();
      return Boolean(button);
    })()`);
    await extension.click(panel, `button[data-focus-id="${focusId}"]`);
    // The action starts as `highlight-checking` while the worker proves the binding, exactly as in
    // the mandatory journey; reading it immediately would sample that transient state.
    const action = await waitForValue(panel,
      `document.querySelector('[data-result-detail] .detail-actions [data-action]')?.dataset.action ?? null`,
      value => value !== null && value !== 'highlight-checking', { timeoutMs: 5_000, intervalMs: 25 })
      .catch(() => null);
    if (action !== 'highlight-occurrence') continue;
    await extension.click(panel, '[data-result-detail] .detail-actions [data-action="highlight-occurrence"]');
    await waitForValue(extension.startPage.page,
      `Boolean(document.querySelector('[data-audita-highlight-root]'))`, value => value === true,
      { timeoutMs: 10_000, intervalMs: 50 });
    highlighted = true;
    break;
  }
  assert.equal(highlighted, true, 'o percurso precisa oferecer "Destacar elemento" em um achado confirmado');

  await extension.click(panel, 'button[data-intent="OPEN_REPORT"]');
  const report = await extension.waitForReport({ auditId });
  await waitForValue(report, `Boolean(document.querySelector('button[data-report-export]'))`, value => value === true, { timeoutMs: 30_000 });
  await extension.click(report, 'button[data-report-export]');


  let printTarget = null; let exportTarget = null;
  const deadline = Date.now() + 120_000;
  while (!printTarget && Date.now() < deadline) {
    const infos = (await extension.browser.command('Target.getTargets')).targetInfos;
    printTarget = infos.find(t => t.type === 'page' && t.url.startsWith('blob:chrome-extension://'));
    exportTarget = infos.find(t => t.url.includes('/src/export/index.html'));
    if (!printTarget) await new Promise(r => setTimeout(r, 30));
  }
  assert.ok(printTarget && exportTarget, 'a impressão do PDF precisa ter começado');
  await extension.browser.command('Target.closeTarget', { targetId: exportTarget.targetId });
  let gone = false;
  for (let i = 0; i < 100 && !gone; i += 1) {
    await new Promise(r => setTimeout(r, 100));
    const infos = (await extension.browser.command('Target.getTargets')).targetInfos;
    gone = !infos.some(t => t.targetId === printTarget.targetId);
  }
  assert.equal(gone, true);
});
