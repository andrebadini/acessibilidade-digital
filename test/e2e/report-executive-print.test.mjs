import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { SAMPLE_AUDIT } from '../../fixtures/audits/sample-audit.js';
import { enrichAuditForReport } from '../../src/core/report/enrich-audit.js';
import { renderHtmlReport } from '../../src/core/report/html.js';
import { createInstalledCoreRuleInventory } from '../../src/core/rules/core-rule-inventory.js';
import { buildCompleteReportSummary } from '../../src/panel/panel-summary.js';
import { buildReportView } from '../../src/review/report-view.js';
import { applyReviewDecisions, createReviewDecision } from '../../src/core/review/decisions.js';
import { createCdpPipeTransport, resolveRealChromeTestBinary, startFixtureServer, terminateChromeProcess } from './support/real-chrome.mjs';

test('printing the live and downloaded reports keeps the essentials visible and leaves the screen-only parts out', { timeout: 90_000 }, async t => {
  const binary = resolveRealChromeTestBinary();
  assert.ok(binary, 'Configure AUDITA_E2E_CHROME for native PDF verification.');
  const inventory = await createInstalledCoreRuleInventory();
  const longNote = 'INICIO-REVISAO\n' + 'x'.repeat(3950) + '\nFIM-REVISAO-NATIVA';
  const reviewed = applyReviewDecisions(SAMPLE_AUDIT, [
    createReviewDecision({ auditId: SAMPLE_AUDIT.auditId, itemId: '5.1.4', occurrenceId: 'occ-focus-review',
      answer: 'não conforme', evaluator: 'Avaliadora QA do histórico', decidedAt: '2026-09-06T11:00:00.000Z',
      mode: 'assisted', note: longNote }),
    createReviewDecision({ auditId: SAMPLE_AUDIT.auditId, itemId: '5.7.5', occurrenceId: 'occ-cross-page',
      answer: 'conforme', evaluator: 'Pessoa QA <script>literal</script>', decidedAt: '2026-09-06T11:05:00.000Z',
      mode: 'manual', note: 'Verificação concluída no escopo observado.' }),
  ]);
  const model = await enrichAuditForReport(reviewed, {
    now: () => '2026-09-06T12:00:00.000Z', timezone: 'America/Cuiaba',
    manifestVersion: '1.1.1', rulesVersion: inventory.rulesVersion, browserVersion: 'Chrome/152.0.7977.64',
  });
  const checkpoint = { version: 1, auditId: model.auditId, pages: model.pages.map(page => ({
    pageId: page.pageId, attempted: page.attempted, startedAt: page.attempted ? page.timestamps.startedAt : null,
    rulesVersion: inventory.rulesVersion, inventoryVersion: inventory.inventoryVersion, inventoryHash: inventory.sha256,
    outcomes: [{ ruleId: 'focus-fully-visible', outcome: 'passed' }, { ruleId: 'keyboard-focus-trap', outcome: 'untested' }],
  })) };
  const summary = await buildCompleteReportSummary({ model, executionCheckpoint: checkpoint, inventory });
  const view = buildReportView({ model, summary, modelRevision: 1, modelHash: model.integrity.canonicalModelHash });
  const routes = new Map([
    ['/downloaded', { status: 200, headers: { 'content-type': 'text/html;charset=utf-8' }, body: renderHtmlReport(model, { reportView: view }) }],
    ['/print', { status: 200, headers: { 'content-type': 'text/html;charset=utf-8' }, body: renderHtmlReport(model, { reportView: view, forPrint: true }) }],
  ]);
  for (const path of await readdir(new URL('../../src/', import.meta.url), { recursive: true })) {
    if (!/\.(?:js|css)$/u.test(path)) continue;
    routes.set(`/src/${path}`, { status: 200, headers: { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'text/css' },
      body: await readFile(new URL(`../../src/${path}`, import.meta.url), 'utf8') });
  }
  routes.set('/live', { status: 200, headers: { 'content-type': 'text/html;charset=utf-8' }, body: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="/src/review/review.css"></head><body><main><h1>Relatório de auditoria de acessibilidade</h1><div id="report-root"></div></main><script type="module">import {renderReportView} from '/src/review/report-view.js';document.querySelector('#report-root').append(renderReportView({view:${JSON.stringify(view).replace(/</gu, '\\u003c')},document,onExport(){throw Error('EXPORT_NOT_ALLOWED')}}));</script></body></html>` });
  const server = await startFixtureServer(t, routes);
  const directory = await mkdtemp(join(tmpdir(), 'audita-executive-print-'));
  const child = spawn(binary, ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--password-store=basic', '--use-mock-keychain', `--user-data-dir=${join(directory, 'profile')}`,
    '--no-proxy-server', '--remote-debugging-pipe', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const browser = createCdpPipeTransport({ readable: child.stdio[4], writable: child.stdio[3] });
  t.after(async () => { browser.close(); await terminateChromeProcess(child); await rm(directory, { recursive: true, force: true }); });
  const { targetId } = await browser.command('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.command('Target.attachToTarget', { targetId, flatten: true });
  const command = (method, params = {}) => browser.command(method, params, { sessionId });
  const evaluate = async expression => {
    const result = await command('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    assert.equal(result.exceptionDetails, undefined, JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitReady = () => evaluate(`new Promise((resolve,reject)=>{let tries=0;const check=()=>{if(document.querySelector('[data-report-section="7"]'))resolve(true);else if(++tries>200)reject(Error('REPORT_NOT_READY'));else setTimeout(check,25)};check()})`);
  const print = async name => {
    const result = await command('Page.printToPDF', { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false, generateTaggedPDF: true });
    const pdf = Buffer.from(result.data, 'base64');
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    if (process.env.AUDITA_PRINT_QA_DIR) await writeFile(join(process.env.AUDITA_PRINT_QA_DIR, `${name}.pdf`), pdf, { flag: 'wx' });
    return [...pdf.toString('latin1').matchAll(/\/Type\s*\/Page\b/gu)].length;
  };
  const pages = {};
  for (const mode of ['downloaded', 'live', 'print']) {
    await command('Page.navigate', { url: `${server.origin}/${mode}` });
    await waitReady();
    await evaluate('document.fonts.ready.then(()=>true)');
    const screenHistory = await evaluate(`(() => {
      const history=document.querySelector('[data-review-history]');
      return {table:history?.tagName,records:history?.querySelectorAll('[data-review-record]').length,
        scripts:history?.querySelectorAll('script').length};
    })()`);
    assert.deepEqual(screenHistory, { table: 'TABLE', records: 2, scripts: 0 }, mode);
    await command('Emulation.setEmulatedMedia', { media: 'print' });
    const printed = await evaluate(`(() => {
      const visible=node=>{for(let p=node;p;p=p.parentElement)if(getComputedStyle(p).display==='none')return false;return true};
      const history=document.querySelector('[data-review-history]');
      const note=[...history.querySelectorAll('.answer__note')].find(node=>node.textContent.startsWith('INICIO-REVISAO'));
      const text=document.body.innerText;
      return {history:visible(history),allNotes:note?.textContent===${JSON.stringify(longNote)},
        end:text.includes('FIM-REVISAO-NATIVA'),
        reviewer:text.includes('Avaliadora QA do histórico'),
        producer:/Versão da extensão que realizou a auditoria\\s+0\\.1\\.0/iu.test(text),
        noHorizontalClip:note.scrollWidth<=note.clientWidth+1,
        screenOnlyHidden:[...document.querySelectorAll('[data-screen-only]')].every(node=>!visible(node)),
        buttonsHidden:[...document.querySelectorAll('button')].every(node=>!visible(node)),
        sections:[...document.querySelectorAll('[data-report-section]')].every(visible),
        noFingerprint:!/hash|sha-256/iu.test(text) && !text.includes(${JSON.stringify(view.modelHash)})};
    })()`);
    for (const [key, value] of Object.entries(printed)) assert.equal(value, true, `${mode}: ${key}`);
    pages[mode] = await print(`${mode}-full`);
    await command('Emulation.setEmulatedMedia', { media: '' });
  }
  // A impressão da tela, a do HTML baixado e a do PDF entregue são a mesma folha enxuta.
  // A amostra traz uma nota humana de ~4 mil caracteres, que aparece inteira na tabela e na citação.
  assert.ok(pages.print <= 12, `PDF entregue curto: ${pages.print} páginas`);
  assert.ok(pages.downloaded <= pages.print + 1, JSON.stringify(pages));
  t.diagnostic(`páginas: ${JSON.stringify(pages)}`);
});
