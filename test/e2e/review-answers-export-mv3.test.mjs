/**
 * Responder verificações manuais e depois baixar o relatório, num Chrome de verdade (defeito da 1.2.0).
 *
 * O dono do projeto auditava a página atual, abria o relatório completo, respondia algumas verificações
 * (Sim, Não com descrição, Não sei, finalidade de imagem, leitura por Tab, revisão de resposta) e então
 * nenhum formato baixava; a tela dizia só "Não foi possível gerar o relatório atualizado.". A causa: a
 * resposta ainda estava sendo gravada quando o download era pedido. A gravação mudava a revisão entre a
 * leitura do snapshot e a reserva da exportação, a reserva rejeitava com AUDIT_REVISION_CONFLICT e o
 * worker devolvia WORKER_UNAVAILABLE. Uma resposta gravada no meio da geração também matava o download
 * em silêncio: a tela esperava 5 minutos e dizia só que a geração "não foi confirmada".
 *
 * O primeiro teste responde e pede o PDF no MESMO instante em que a última resposta é gravada, depois
 * baixa HTML, CSV e JSON um a um e os quatro juntos, conferindo os arquivos na pasta de downloads e o
 * recibo durável. O segundo grava uma resposta durante a geração e exige que a tela diga, em pouco
 * tempo, qual formato não saiu, em que etapa e o que fazer — e que o pedido seguinte baixe.
 */
import assert from 'node:assert/strict';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  evaluate, launchUnpackedExtension, readLatestExportState, resolveRealChromeTestBinary, startFixtureServer,
  waitForDownloads, waitForFourDownloads, waitForValue,
} from './support/real-chrome.mjs';

const FIXTURE_DIRECTORY = fileURLToPath(new URL('./fixtures/visual-qa/', import.meta.url));
const LABELS = Object.freeze({ pdf: 'PDF', html: 'HTML', csv: 'CSV', json: 'JSON' });
// Descrição com o que costuma vir de quem digita ou cola texto: aspas, apóstrofo, sinais de marcação,
// quebra de linha e emoji. Ela precisa chegar intacta ao documento entregue.
const NOTA = 'Botão “Entrar” sem nome: o leitor diz só "botão" <sem texto> & pula o ícone.\nSegunda linha 😀';
const NOTA_TAB = 'Deveria dizer “Serviços, link”';
const GENERIC = 'Não foi possível gerar o relatório atualizado.';

async function fixtureRoutes() {
  const routes = new Map();
  const file = async (path, name, contentType, directory = FIXTURE_DIRECTORY) => routes.set(path, {
    status: 200, headers: { 'content-type': contentType, 'cache-control': 'no-store' },
    body: await readFile(join(directory, name), 'utf8'),
  });
  await file('/marcacao.html', 'marcacao.html', 'text/html; charset=utf-8');
  await file('/marcacao.css', 'marcacao.css', 'text/css; charset=utf-8');
  await file('/marcacao.js', 'marcacao.js', 'text/javascript; charset=utf-8');
  const images = join(FIXTURE_DIRECTORY, 'img');
  for (const name of await readdir(images)) {
    if (/^[A-Za-z0-9._-]+\.svg$/u.test(name)) await file(`/img/${name}`, name, 'image/svg+xml; charset=utf-8', images);
  }
  return routes;
}

async function openAnsweredReport(t) {
  const chromeBinary = resolveRealChromeTestBinary();
  assert.ok(chromeBinary, 'AUDITA_E2E_CHROME ou CHROME_BIN é obrigatório para o E2E real de respostas e exportação.');
  const fixture = await startFixtureServer(t, await fixtureRoutes());
  const extension = await launchUnpackedExtension(t, {
    extensionPath: await realpath(fileURLToPath(new URL('../../', import.meta.url))),
    startUrl: `${fixture.origin}/marcacao.html`, chromeBinary, expectedMajor: 152,
    viewport: { width: 1280, height: 900 }, downloadMode: 'profile',
  });
  const panel = await extension.openSidePanelFromAction();
  await waitForValue(panel, `(() => {
    const input=document.querySelector('input[data-capture-mode="full-evidence"]');
    const button=document.querySelector('button[data-intent="START_ATTACHED"]');
    return Boolean(input && !input.disabled && button && !button.disabled);
  })()`, Boolean, { timeoutMs: 60_000, intervalMs: 50 });
  // "Auditar página atual", com captura integral: é o caminho do relato e o que produz recortes, mapa do
  // teclado e a leitura por Tab.
  await extension.click(panel, 'input[data-capture-mode="full-evidence"]');
  await extension.click(panel, 'button[data-intent="START_ATTACHED"]');
  const summary = await waitForValue(panel, `(() => ({
    screen: document.querySelector('[data-screen]')?.dataset.screen ?? null,
    auditId: document.querySelector('[data-screen="result"]')?.dataset.auditId ?? null,
  }))()`, value => ['result', 'unavailable'].includes(value?.screen), { timeoutMs: 180_000, intervalMs: 100 });
  assert.equal(summary.screen, 'result', 'a auditoria precisa concluir');
  const auditId = summary.auditId;
  assert.match(auditId ?? '', /^[A-Za-z0-9._:-]{1,160}$/u);
  await extension.click(panel, 'button[data-intent="OPEN_REPORT"]');
  const report = await extension.waitForReport({ auditId });
  await waitForValue(report, `(() => {
    const buttons=[...document.querySelectorAll('button[data-report-export-format]')];
    return buttons.length === 4 && buttons.every(button => !button.disabled) &&
      document.querySelectorAll('#review-list details.lay-card').length > 0 &&
      document.querySelectorAll('[data-tab-reading-row]').length > 0;
  })()`, value => value === true, { timeoutMs: 90_000, intervalMs: 100 });
  // Toda mensagem que a tela mostrar fica registrada: a frase genérica não pode aparecer nem por um instante.
  await evaluate(report, `(() => {
    window.__auditaStatusLog = [];
    const watched = () => [document.querySelector('#review-status'),
      ...document.querySelectorAll('[data-report-export-result]')].filter(Boolean);
    const record = () => { for (const node of watched()) window.__auditaStatusLog.push(node.textContent); };
    new MutationObserver(record).observe(document.body, { subtree: true, childList: true, characterData: true });
    const field=document.querySelector('#review-evaluator');
    field.value='Fiscal de teste';
    field.dispatchEvent(new Event('input',{bubbles:true}));
    // Responde o próximo cartão pendente da verificação guiada. Com "click" = seletor, o botão de
    // download é clicado no MESMO instante em que a resposta é registrada — a corrida do relato.
    window.__auditaAnswer = async (kind, note, click) => {
      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
      const cards=[...document.querySelectorAll('#review-list details.lay-card')].filter(card =>
        !card.classList.contains('answered') && !card.hasAttribute('data-lay-saving') && !card.dataset.e2eDone);
      const card = kind === 'imagem'
        ? cards.find(candidate => candidate.querySelector('.lay-purpose'))
        : cards.find(candidate => candidate.querySelector('.lay-answer-form [data-lay-answer="conforme"]'));
      if (!card) return null;
      const key=card.getAttribute('data-lay-card');
      const fresh=() => document.querySelector('[data-lay-card="'+CSS.escape(key)+'"]');
      card.dataset.e2eDone='1';
      card.open=true;
      if (kind === 'imagem') {
        // "Para que serve esta imagem?" → segunda finalidade; perguntas de acompanhamento com "Não".
        card.querySelectorAll('.lay-purpose')[1].click();
        await sleep(30);
        for (const row of fresh().querySelectorAll('.lay-image-plan li')) {
          [...row.querySelectorAll('button.lay-answer')][1]?.click();
          await sleep(10);
        }
        const text=fresh().querySelector('.lay-image-plan textarea');
        if (text) text.value=note;
        fresh().querySelector('.lay-image-plan .lay-confirm').click();
      } else {
        const form=card.querySelector('.lay-answer-form');
        if (kind === 'não conforme') {
          form.querySelector('[data-lay-answer="não conforme"]').click();
          form.querySelector('.lay-finding textarea').value=note;
          form.querySelector('.lay-confirm-fail').click();
        } else form.querySelector('[data-lay-answer="'+kind+'"]').click();
      }
      if (click) document.querySelector(click).click();
      const deadline=Date.now()+60000;
      while (Date.now()<deadline) {
        await sleep(50);
        const node=fresh();
        if (node && !node.hasAttribute('aria-busy') && !node.hasAttribute('data-lay-saving')) break;
      }
      if (fresh()) fresh().dataset.e2eDone='1';
      return { key, status: document.querySelector('#review-status')?.textContent ?? '' };
    };
    return true;
  })()`);
  return { extension, report, auditId };
}

async function answer(report, kind, note = '', click = null) {
  const result = await evaluate(report,
    `window.__auditaAnswer(${JSON.stringify(kind)}, ${JSON.stringify(note)}, ${JSON.stringify(click)})`,
    { awaitPromise: true });
  assert.ok(result, `precisa haver um cartão pendente para a resposta ${kind}`);
  return result;
}

async function answerTabReading(report) {
  const rows = await evaluate(report, `[...document.querySelectorAll('[data-tab-reading-row]')].slice(0, 2)
    .map(row => row.getAttribute('data-tab-reading-row'))`);
  assert.equal(rows.length, 2);
  const row = id => `[data-tab-reading-row="${id}"]`;
  // Ponto 1: "Não" com o campo "O que deveria dizer?". Ponto 2: "Sim".
  await evaluate(report, `(document.querySelector('${row(rows[0])} [data-tab-reading-answer="não conforme"]').click(), true)`);
  await waitForValue(report, `Boolean(document.querySelector('${row(rows[0])} textarea'))`, Boolean, { timeoutMs: 10_000, intervalMs: 25 });
  await evaluate(report, `(() => {
    const textarea=document.querySelector('${row(rows[0])} textarea');
    textarea.value=${JSON.stringify(NOTA_TAB)};
    textarea.dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelector('${row(rows[0])} .lay-confirm-fail').click();
    return true;
  })()`);
  await waitForValue(report, `document.querySelector('${row(rows[0])}')?.getAttribute('data-tab-reading-state') ?? null`,
    value => value === 'nao', { timeoutMs: 30_000, intervalMs: 50 });
  await evaluate(report, `(document.querySelector('${row(rows[1])} [data-tab-reading-answer="conforme"]').click(), true)`);
  await waitForValue(report, `document.querySelector('${row(rows[1])}')?.getAttribute('data-tab-reading-state') ?? null`,
    value => value === 'sim', { timeoutMs: 30_000, intervalMs: 50 });
}

async function reviseFirstAnswer(report) {
  const revised = await evaluate(report, `(async () => {
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const card=[...document.querySelectorAll('#review-list details.lay-card')].find(node => node.querySelector('.lay-revise'));
    if (!card) return null;
    const key=card.getAttribute('data-lay-card');
    const fresh=() => document.querySelector('[data-lay-card="'+CSS.escape(key)+'"]');
    card.open=true;
    card.querySelector('.lay-revise').click();
    await sleep(30);
    fresh().open=true;
    fresh().querySelector('.lay-answer-form [data-lay-answer="não foi possível determinar"]').click();
    const deadline=Date.now()+60000;
    while (Date.now()<deadline) {
      await sleep(50);
      if (fresh()?.querySelector('.lay-answered')?.textContent.includes('revista 1 vez')) return true;
    }
    return false;
  })()`, { awaitPromise: true });
  assert.equal(revised, true, '"Rever resposta" grava a nova resposta e guarda a anterior no histórico');
}

async function directoryFiles(extension) {
  return new Set((await readdir(extension.downloadDirectory)).filter(name => !name.startsWith('.')));
}

async function expectFormatDownloaded({ extension, report, auditId }, format, before) {
  const downloads = await extension.waitForDownloads({ auditId, formats: [format], timeoutMs: 180_000, intervalMs: 250 });
  assert.deepEqual(downloads.map(row => row.format), [format]);
  assert.equal(downloads[0].state, 'complete');
  assert.ok(downloads[0].byteLength > 0);
  await waitForValue(report, `document.querySelector('[data-report-export-result="${format}"]')?.textContent ?? ''`,
    value => value === `${LABELS[format]} baixado.`, { timeoutMs: 90_000, intervalMs: 100 });
  const added = [...await directoryFiles(extension)].filter(name => !before.has(name));
  assert.equal(added.length, 1, `um pedido de ${format} acrescenta exatamente um arquivo: ${added.join(', ')}`);
  assert.ok(added[0].toLowerCase().endsWith(`.${format}`), added[0]);
  const latest = await readLatestExportState(extension, auditId);
  assert.deepEqual(latest?.deliveryReceipt?.formats?.map(row => row.format), [format], 'o recibo durável descreve só este pedido');
  return downloads[0];
}

async function waitForExportTabsClosed(extension, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const open = (await extension.runtimeContexts({ contextTypes: ['TAB'] }))
      .filter(context => context.documentUrl?.includes('/src/export/index.html'));
    if (open.length === 0 || Date.now() >= deadline) return open;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

async function statusLog(report) {
  return evaluate(report, 'window.__auditaStatusLog.slice()');
}

test('responder verificações manuais e depois baixar PDF, HTML, CSV e JSON', { timeout: 900_000 }, async t => {
  const context = await openAnsweredReport(t);
  const { extension, report, auditId } = context;

  // Respostas de vários tipos, como no relato.
  assert.match((await answer(report, 'conforme')).status, /Resposta salva/u);
  assert.match((await answer(report, 'não conforme', NOTA)).status, /Resposta salva/u);
  assert.match((await answer(report, 'não foi possível determinar')).status, /Resposta salva/u);
  assert.match((await answer(report, 'imagem', NOTA)).status, /Resposta salva/u);
  await answerTabReading(report);
  await reviseFirstAnswer(report);

  // A corrida do relato: a última resposta e o pedido do PDF no mesmo instante. Antes da correção o
  // worker respondia WORKER_UNAVAILABLE e a tela mostrava a frase genérica.
  let before = await directoryFiles(extension);
  await answer(report, 'não conforme', `${NOTA} (última)`, 'button[data-report-export-format="pdf"]');
  const pdf = await expectFormatDownloaded(context, 'pdf', before);
  const pdfBytes = await readFile(join(extension.downloadDirectory, pdf.filename));
  assert.equal(pdfBytes.subarray(0, 5).toString('latin1'), '%PDF-');

  // Os outros três formatos, um a um, logo depois de mais uma resposta.
  for (const format of ['html', 'csv', 'json']) {
    before = await directoryFiles(extension);
    await answer(report, 'conforme', '', `button[data-report-export-format="${format}"]`);
    await expectFormatDownloaded(context, format, before);
  }

  // E os quatro juntos: o recibo durável completo prova cada arquivo pelo tamanho e pelo hash.
  // A aba "Gerando relatório" do JSON ainda confirma o recibo e se fecha depois de a tela dizer "JSON
  // baixado."; um pedido nesse intervalo é recusado como "geração em andamento" (uma exportação por vez).
  await waitForExportTabsClosed(extension, 30_000);
  await extension.click(report, 'button[data-report-export]');
  const all = await waitForFourDownloads(extension, { auditId, timeoutMs: 300_000, intervalMs: 250 }).catch(async error => {
    // Sem isto, um pedido recusado aparecia só como prazo esgotado, sem dizer o que a tela mostrava.
    t.diagnostic(`tela no prazo esgotado: ${JSON.stringify({
      status: await evaluate(report, `document.querySelector('#review-status')?.textContent ?? ''`).catch(() => null),
      formatos: await evaluate(report, `[...document.querySelectorAll('[data-report-export-result]')].map(node => node.textContent)`).catch(() => null),
    })}`);
    throw error;
  });
  assert.deepEqual(all.map(row => row.format), ['html', 'pdf', 'csv', 'json']);
  const latest = await readLatestExportState(extension, auditId);
  assert.equal(latest.exportStatus, 'complete', JSON.stringify(latest?.deliveryReceipt?.limitations ?? []));
  await waitForValue(report, `document.querySelector('#review-status')?.textContent ?? ''`,
    value => /quatro arquivos foram baixados/u.test(value), { timeoutMs: 30_000, intervalMs: 100 });

  // O documento entregue traz as respostas, com a descrição intacta (escapada no HTML).
  const json = JSON.parse((await readFile(join(extension.downloadDirectory, all.find(row => row.format === 'json').filename), 'utf8'))
    .replace(/^﻿/u, ''));
  const decisions = json.audit.reviewDecisions;
  assert.ok(decisions.length >= 9, `as respostas chegam ao JSON técnico: ${decisions.length}`);
  assert.ok(decisions.some(decision => decision.note === `${NOTA} (última)`), 'a descrição com aspas, quebra de linha e emoji chega intacta');
  assert.ok(decisions.some(decision => decision.note === NOTA_TAB), 'o que deveria dizer na leitura por Tab chega ao JSON');
  assert.ok(decisions.some(decision => decision.revisions?.length === 1), 'a resposta revista leva a anterior no histórico');
  const html = await readFile(join(extension.downloadDirectory, all.find(row => row.format === 'html').filename), 'utf8');
  assert.match(html, /Segunda linha 😀/u);
  assert.doesNotMatch(html, /<sem texto>/u, 'o texto digitado nunca vira marcação no documento entregue');

  const log = await statusLog(report);
  assert.equal(log.some(text => text.includes(GENERIC)), false, 'a frase genérica sozinha não aparece');
  assert.equal(log.some(text => /não foi pedido|não foi baixado|não foi confirmada/u.test(text)), false,
    `nenhum formato pode falhar: ${log.filter(text => /não foi/u.test(text)).join(' | ')}`);
  t.diagnostic(`audit=${auditId}; respostas=${decisions.length}; arquivos=${(await directoryFiles(extension)).size}`);
});

test('resposta gravada durante a geração: a tela diz qual formato, em que etapa e o que fazer', { timeout: 600_000 }, async t => {
  const context = await openAnsweredReport(t);
  const { extension, report, auditId } = context;
  assert.match((await answer(report, 'não conforme', NOTA)).status, /Resposta salva/u);

  // Pede o PDF e responde logo em seguida, enquanto a aba "Gerando relatório" trabalha.
  await extension.click(report, 'button[data-report-export-format="pdf"]');
  await waitForValue(report, `Boolean(window.__auditaStatusLog.some(text => text === 'Relatório atualizado na fila de geração.'))`,
    Boolean, { timeoutMs: 30_000, intervalMs: 20 });
  await answer(report, 'conforme');

  // Desfecho em segundos (não nos 5 minutos do prazo): ou o PDF saiu antes da resposta, ou a tela nomeia o
  // formato, a etapa e o que fazer.
  const outcome = await waitForValue(report, `(() => ({
    result: document.querySelector('[data-report-export-result="pdf"]')?.textContent ?? '',
    status: document.querySelector('#review-status')?.textContent ?? '',
  }))()`, value => /PDF baixado\.|PDF não foi baixado/u.test(value.result), { timeoutMs: 90_000, intervalMs: 100 });
  t.diagnostic(`desfecho: ${outcome.result}`);
  if (/não foi baixado/u.test(outcome.result)) {
    assert.match(outcome.result, /uma resposta da verificação foi gravada/u);
    assert.match(outcome.status, /^O PDF não foi baixado\. Etapa: /u);
    assert.match(outcome.status, /Peça o download de novo/u);
    assert.doesNotMatch(outcome.status, /não foi confirmada|espaço livre no disco/u);
  }

  // O pedido seguinte baixa, já com a resposta nova.
  const before = await directoryFiles(extension);
  await extension.click(report, 'button[data-report-export-format="json"]');
  const [json] = await waitForDownloads(extension, { auditId, formats: ['json'], timeoutMs: 180_000, intervalMs: 250 });
  assert.equal([...await directoryFiles(extension)].filter(name => !before.has(name)).length, 1);
  const technical = JSON.parse((await readFile(join(extension.downloadDirectory, json.filename), 'utf8')).replace(/^﻿/u, ''));
  assert.equal(technical.audit.reviewDecisions.length >= 2, true, 'o arquivo seguinte traz as duas respostas');
  const log = await statusLog(report);
  assert.equal(log.some(text => text.includes(GENERIC)), false, 'a frase genérica sozinha não aparece');
});
