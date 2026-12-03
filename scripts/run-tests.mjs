import { spawn } from 'node:child_process';
import { mkdir, readdir } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REAL_CHROME_E2E = new Set([
  'test/e2e/tab-reading-mv3.test.mjs',
  'test/e2e/tab-reading-guided-mv3.test.mjs',
  'test/e2e/tab-reading-map-mv3.test.mjs',
  'test/e2e/axe-mv3-csp.test.mjs',
  'test/e2e/batch-audit-mv3.test.mjs',
  'test/e2e/batch-pixel-consent-mv3.test.mjs',
  'test/e2e/capture-visible-element.test.mjs',
  'test/e2e/contrast-ancestor-opacity.test.mjs',
  'test/e2e/credential-false-positives-mv3.test.mjs',
  'test/e2e/product-surface-axe-mv3.test.mjs',
  'test/e2e/form-required-and-purpose-mv3.test.mjs',
  'test/e2e/custom-field-name-mv3.test.mjs',
  'test/e2e/credential-shapes-mv3.test.mjs',
  'test/e2e/current-page-export-mv3.test.mjs',
  'test/e2e/current-page-pixel-abort-mv3.test.mjs',
  'test/e2e/current-page-pixel-consent-free-mv3.test.mjs',
  'test/e2e/current-page-pixel-consent-mv3.test.mjs',
  'test/e2e/current-page-pixel-direct-retire-mv3.test.mjs',
  'test/e2e/download-no-destination-mv3.test.mjs',
  'test/e2e/engine-false-positives-observation.test.mjs',
  'test/e2e/download-uniquify-mv3.test.mjs',
  'test/e2e/export-download-prompt-mv3.test.mjs',
  'test/e2e/export-format-buttons-mv3.test.mjs',
  'test/e2e/export-print-tab-cleanup-mv3.test.mjs',
  'test/e2e/field-label-review.test.mjs',
  'test/e2e/findings-citation-text-mv3.test.mjs',
  'test/e2e/input-purpose-observation.test.mjs',
  'test/e2e/lazy-iframe-current-page-mv3.test.mjs',
  'test/e2e/focus-observation-contract.test.mjs',
  'test/e2e/form-association-observation.test.mjs',
  'test/e2e/graphic-visibility-observation.test.mjs',
  'test/e2e/highlight-marking-mv3.test.mjs',
  'test/e2e/hostile-pages-mv3.test.mjs',
  'test/e2e/hover-only-content-mv3.test.mjs',
  'test/e2e/hover-script-menu-mv3.test.mjs',
  'test/e2e/identifier-credential-mv3.test.mjs',
  'test/e2e/keyboard-map-cresce-mv3.test.mjs',
  'test/e2e/keyboard-map-mv3.test.mjs',
  'test/e2e/link-role-observation.test.mjs',
  'test/e2e/mandatory-journey-mv3.test.mjs',
  'test/e2e/mhtml-state-characterization.test.mjs',
  'test/e2e/native-disabled-collector.test.mjs',
  'test/e2e/navigation-freeze-mv3.test.mjs',
  'test/e2e/offscreen-highlight-scroll-mv3.test.mjs',
  'test/e2e/page-markers-label-perf-mv3.test.mjs',
  'test/e2e/page-markers-reload-mv3.test.mjs',
  'test/e2e/page-markers-signals-mv3.test.mjs',
  'test/e2e/passive-target-size.test.mjs',
  'test/e2e/personas-mv3-csp.test.mjs',
  'test/e2e/public-axe-map-mv3.test.mjs',
  'test/e2e/report-executive-print.test.mjs',
  'test/e2e/report-print-breaks.test.mjs',
  'test/e2e/report-print-layout.test.mjs',
  'test/e2e/report-version-provenance.test.mjs',
  'test/e2e/required-field-observation.test.mjs',
  'test/e2e/resource-url-privacy.test.mjs',
  'test/e2e/retention-indexeddb-mv3.test.mjs',
  'test/e2e/review-answers-export-mv3.test.mjs',
  'test/e2e/sidepanel-flow-mv3.test.mjs',
  'test/e2e/text-alignment-observation.test.mjs',
  'test/e2e/text-contrast-visibility.test.mjs',
  'test/e2e/text-width-observation.test.mjs',
  'test/e2e/url-audit-mv3.test.mjs',
  'test/e2e/url-pixel-consent-mv3.test.mjs',
]);
const PROCESS_SAFE_E2E = new Set([
  'test/e2e/axe-mv3-csp-decision.test.mjs',
  'test/e2e/support/real-chrome.test.mjs',
]);

function fixed(code) {
  return Object.assign(new Error(code), { code });
}

function normalizedTestPath(value) {
  if (typeof value !== 'string' || !value || value.includes('\0')) throw fixed('TEST_PLAN_INVALID');
  return value.split(sep).join('/');
}

export function createTestPlan(files) {
  if (!Array.isArray(files)) throw fixed('TEST_PLAN_INVALID');
  const normalized = files.map(normalizedTestPath).sort();
  if (new Set(normalized).size !== normalized.length) throw fixed('TEST_PLAN_INVALID');
  const unclassified = normalized.filter(file => file.startsWith('test/e2e/') &&
    /\.test\.m?js$/u.test(file) && !REAL_CHROME_E2E.has(file) && !PROCESS_SAFE_E2E.has(file));
  if (unclassified.length) throw fixed('TEST_PLAN_UNCLASSIFIED_E2E');
  return Object.freeze({
    parallel: Object.freeze(normalized.filter(file => !REAL_CHROME_E2E.has(file))),
    serial: Object.freeze(normalized.filter(file => REAL_CHROME_E2E.has(file))),
  });
}

async function discoverTests(directory, files = []) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await discoverTests(path, files);
    else if (entry.isFile() && /\.test\.m?js$/u.test(entry.name)) files.push(relative(workspaceRoot, path));
  }
  return files;
}

export function createNodeTestArgs(files, { serial = false } = {}) {
  if (!Array.isArray(files) || files.some(file => typeof file !== 'string' || !file)) throw fixed('TEST_PLAN_INVALID');
  return Object.freeze(['--test', ...(serial ? ['--test-concurrency=1'] : []), ...files]);
}

// Opções da linha de comando. A CI usa as mesmas opções que qualquer pessoa usa na própria máquina,
// para que a lista de testes do GitHub nunca seja diferente da lista que roda localmente:
//
//   node scripts/run-tests.mjs                          tudo: lógicos em paralelo, depois E2E em série
//   node scripts/run-tests.mjs --somente-logicos        só os testes que não abrem o Chrome
//   node scripts/run-tests.mjs --somente-e2e            só os E2E em Chrome real (em série)
//   node scripts/run-tests.mjs --somente-e2e --lote=2/4 só o 2º de 4 lotes dos E2E (a CI roda os lotes em paralelo)
//   node scripts/run-tests.mjs --listar [opções]        mostra os arquivos escolhidos, um por linha, sem rodar
//   --relatorio-junit=resultados/x.xml                   além da saída normal, grava o resultado em JUnit XML
//                                                        (com o arquivo e o tempo de cada teste); só com uma fase
export function parseRunnerOptions(argv) {
  if (!Array.isArray(argv) || argv.some(value => typeof value !== 'string')) throw fixed('TEST_RUNNER_OPTION_INVALID');
  let phase = 'todos';
  let batch = null;
  let list = false;
  let junit = null;
  for (const value of argv) {
    const batchMatch = /^--lote=([1-9][0-9]?)\/([1-9][0-9]?)$/u.exec(value);
    // Caminho relativo à raiz do projeto, sem subir de pasta (nada de "/" no começo nem "..").
    const junitMatch = /^--relatorio-junit=([A-Za-z0-9._-][A-Za-z0-9._/-]*\.xml)$/u.exec(value);
    if (value === '--somente-logicos' || value === '--somente-e2e') {
      const chosen = value === '--somente-logicos' ? 'logicos' : 'e2e';
      if (phase !== 'todos' && phase !== chosen) throw fixed('TEST_RUNNER_OPTION_INVALID');
      phase = chosen;
    } else if (batchMatch && batch === null) {
      const index = Number(batchMatch[1]);
      const total = Number(batchMatch[2]);
      if (index > total) throw fixed('TEST_RUNNER_OPTION_INVALID');
      batch = Object.freeze({ index, total });
    } else if (value === '--listar' && !list) list = true;
    else if (junitMatch && junit === null && !junitMatch[1].split('/').includes('..')) junit = junitMatch[1];
    else throw fixed('TEST_RUNNER_OPTION_INVALID');
  }
  // Lote só faz sentido para os E2E: os lógicos já rodam em paralelo num único processo.
  if (batch !== null && phase !== 'e2e') throw fixed('TEST_RUNNER_OPTION_INVALID');
  // O relatório JUnit é um arquivo por execução do node --test: com as duas fases, a segunda apagaria a primeira.
  if (junit !== null && phase === 'todos') throw fixed('TEST_RUNNER_OPTION_INVALID');
  return Object.freeze({ phase, batch, list, junit });
}

// Divide os E2E em lotes alternando os arquivos (1º arquivo no lote 1, 2º no lote 2, ...). A lista já
// vem em ordem alfabética, então a divisão é sempre a mesma, todo arquivo cai em exatamente um lote e
// um arquivo novo entra sozinho em algum lote, sem precisar mexer na CI.
export function selectBatch(files, batch) {
  if (!Array.isArray(files)) throw fixed('TEST_PLAN_INVALID');
  if (batch === null) return files;
  if (!Number.isSafeInteger(batch?.index) || !Number.isSafeInteger(batch?.total) || batch.index < 1 ||
    batch.index > batch.total) throw fixed('TEST_RUNNER_OPTION_INVALID');
  return Object.freeze(files.filter((_, position) => position % batch.total === batch.index - 1));
}

// Saída normal (spec) no terminal e, se pedido, uma cópia em JUnit XML num arquivo.
export function createReporterArgs(junit) {
  if (junit === null) return Object.freeze([]);
  return Object.freeze([
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    '--test-reporter=junit', `--test-reporter-destination=${resolve(workspaceRoot, junit)}`,
  ]);
}

async function runTests(files, { serial = false, junit = null } = {}) {
  if (!files.length) return 0;
  if (junit !== null) await mkdir(dirname(resolve(workspaceRoot, junit)), { recursive: true });
  const [flag, ...rest] = createNodeTestArgs(files, { serial });
  const args = [flag, ...createReporterArgs(junit), ...rest];
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, args, { cwd: workspaceRoot, env: process.env, shell: false, stdio: 'inherit' });
    child.once('error', rejectPromise);
    child.once('exit', (code, signal) => resolvePromise(Number.isInteger(code) ? code : signal ? 1 : 0));
  });
}

async function main(argv) {
  const options = parseRunnerOptions(argv);
  const plan = createTestPlan(await discoverTests(resolve(workspaceRoot, 'test')));
  const parallel = options.phase === 'e2e' ? [] : plan.parallel;
  const serial = options.phase === 'logicos' ? [] : selectBatch(plan.serial, options.batch);
  if (options.list) {
    for (const file of [...parallel, ...serial]) process.stdout.write(`${file}\n`);
    return 0;
  }
  // Um lote vazio indica divisão errada (mais lotes do que arquivos): falha em vez de passar sem testar nada.
  if (options.batch !== null && serial.length === 0) throw fixed('TEST_RUNNER_EMPTY_BATCH');
  // As duas fases sempre executam, e o pior resultado é o que sai. Uma falha na fase paralela
  // não pode esconder regressões nos testes reais de Chrome, incluindo o percurso obrigatório.
  const parallelStatus = await runTests(parallel, { junit: options.junit });
  const serialStatus = await runTests(serial, { serial: true, junit: options.junit });
  return parallelStatus !== 0 ? parallelStatus : serialStatus;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) {
    process.stderr.write(`${error?.code || 'TEST_RUNNER_FAILED'}\n`);
    if (error?.code === 'TEST_RUNNER_OPTION_INVALID') {
      process.stderr.write('Uso: node scripts/run-tests.mjs [--somente-logicos | --somente-e2e [--lote=N/TOTAL]] ' +
        '[--relatorio-junit=arquivo.xml] [--listar]\n');
    }
    process.exitCode = 1;
  }
}
