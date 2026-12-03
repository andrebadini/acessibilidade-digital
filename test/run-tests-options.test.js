import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { createReporterArgs, createTestPlan, parseRunnerOptions, selectBatch } from '../scripts/run-tests.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function list(args) {
  const result = spawnSync(process.execPath, ['scripts/run-tests.mjs', '--listar', ...args], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.split('\n').filter(Boolean);
}

test('as opções do executor escolhem a fase e o lote sem ambiguidade', () => {
  assert.deepEqual(parseRunnerOptions([]), { phase: 'todos', batch: null, list: false, junit: null });
  assert.deepEqual(parseRunnerOptions(['--somente-logicos', '--relatorio-junit=resultados/logicos.xml']),
    { phase: 'logicos', batch: null, list: false, junit: 'resultados/logicos.xml' });
  assert.deepEqual(parseRunnerOptions(['--somente-e2e', '--lote=2/4', '--listar']),
    { phase: 'e2e', batch: { index: 2, total: 4 }, list: true, junit: null });
  for (const invalid of [
    ['--somente-logicos', '--somente-e2e'], ['--lote=1/2'], ['--somente-logicos', '--lote=1/2'],
    ['--somente-e2e', '--lote=3/2'], ['--somente-e2e', '--lote=0/2'], ['--somente-e2e', '--lote=1/2', '--lote=2/2'],
    ['--qualquer-coisa'], ['--somente-e2e', '--lote=1/'],
    ['--relatorio-junit=x.xml'], ['--somente-e2e', '--relatorio-junit=../fora.xml'],
    ['--somente-e2e', '--relatorio-junit=x.txt'], ['--somente-e2e', '--relatorio-junit='],
    ['--somente-e2e', '--relatorio-junit=/tmp/fora.xml'],
  ]) {
    assert.throws(() => parseRunnerOptions(invalid), error => error.code === 'TEST_RUNNER_OPTION_INVALID', invalid.join(' '));
  }
});

test('o relatório JUnit é uma cópia: a saída normal continua no terminal', () => {
  assert.deepEqual(createReporterArgs(null), []);
  const args = createReporterArgs('resultados/e2e.xml');
  assert.deepEqual(args.slice(0, 3), ['--test-reporter=spec', '--test-reporter-destination=stdout', '--test-reporter=junit']);
  assert.equal(args[3], `--test-reporter-destination=${root}resultados/e2e.xml`);
});

test('os lotes dos E2E cobrem cada arquivo exatamente uma vez', () => {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  for (const total of [1, 2, 3, 4, 7]) {
    const batches = Array.from({ length: total }, (_, index) => selectBatch(files, { index: index + 1, total }));
    assert.deepEqual(batches.flat().sort(), files, `${total} lotes`);
    assert.ok(batches.every(batch => batch.length >= Math.floor(files.length / total)), `${total} lotes equilibrados`);
  }
  assert.equal(selectBatch(files, null), files);
});

test('a lista que a CI roda é a mesma do plano local, sem sobra nem falta', () => {
  const all = list([]);
  const logical = list(['--somente-logicos']);
  const e2e = list(['--somente-e2e']);
  assert.deepEqual([...logical, ...e2e], all);
  assert.ok(logical.length > 0 && e2e.length > 0);
  const plan = createTestPlan(all);
  assert.deepEqual(logical, plan.parallel);
  assert.deepEqual(e2e, plan.serial);
  const batches = [1, 2, 3, 4].map(index => list(['--somente-e2e', `--lote=${index}/4`]));
  assert.deepEqual(batches.flat().sort(), [...e2e].sort());
  assert.ok(logical.includes('test/run-tests-options.test.js'), 'este próprio teste roda entre os lógicos');
});
