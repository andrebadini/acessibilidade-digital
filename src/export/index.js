import {
  advancePendingDownloadOwnership,
  createDownloadsAdapter,
  reconcileStaleDownloads,
} from '../browser/download-artifacts.js';
import { createInstalledCoreRuleInventory } from '../core/rules/core-rule-inventory.js';
import { createAuditModel } from '../core/report/audit-model.js';
import { verifyAuditIntegritySnapshot } from '../core/report/integrity.js';
import { buildCompleteReportSummary } from '../panel/panel-summary.js';
import { buildReportView } from '../review/report-view.js';
import { normalizeReviewAuditId } from '../review/review-state.js';
import { createAuditStore, isAuditExportLeaseConflict, isAuditRevisionConflict } from '../storage/audit-store.js';
import { deriveExportLeaseOwner } from '../background/export-launch.js';
import { createExportBlobUrlClientV1 } from './blob-url-client.js';
import { createExportTabAdapter } from './chrome-export-adapter.js';
import { canonicalExportFormatsV1, EXPORT_FORMATS_V1 } from './export-formats.js';
import {
  createExportFailureRequest,
  createExportSuccessRequest,
  persistExportFailure,
  persistExportSuccess,
} from './export-controller.js';
import {
  advancePendingExportCleanup,
  shouldPreserveExportTabAndLease,
} from './export-page-failure-policy.js';
import { awaitExportCompletionAcknowledgement } from './export-completion.js';
import { describeExportDelivery, describeExportPageFailure } from './export-outcome-message.js';
import {
  advancePendingReportReservation,
  isPendingReportReservationError,
  runReportExport,
} from './report-export.js';

const status = document.querySelector('#export-status');
const details = document.querySelector('#export-details');
const closeRow = document.querySelector('#export-close-row');
const closeButton = document.querySelector('#export-close');
const page = document.querySelector('#export-main');
const formatList = document.querySelector('#export-formats');
const DOWNLOAD_CLEANUP_RECOVERY_TIMEOUT_MS = 30_000;
// A exclusividade precisa durar mais que a entrega mais lenta possível: com "Perguntar onde salvar cada
// arquivo" ligado, cada um dos quatro formatos pode esperar a pessoa por até 3 minutos (12 minutos no
// total), além do tempo de gerar o PDF. Com 10 minutos, a exportação caía no último arquivo.
const EXPORT_LEASE_TTL_MS = 20 * 60 * 1000;
const store = createAuditStore();
const downloadsAdapter = createDownloadsAdapter(chrome);
const auditId = normalizeReviewAuditId(new URL(location.href).searchParams.get('auditId'));
let sourceModel = null;
let sourceRevision = null;
let sourceSnapshotCapability = null;
let exportAttempt = null;
let leaseOwnerId = null;
let latestState = null;
let leaseClaimed = false;
let completionPending = false;
let blobLifecycle = null;
let requestedFormats = EXPORT_FORMATS_V1;
// Etapa em que a aba está. Uma falha diz à pessoa (aqui e na aba do relatório) qual formato não saiu e
// onde parou; antes toda falha virava "Não foi possível preparar os arquivos do relatório".
let stage = 'connect';

function sendWorkerRequest(message) {
  return new Promise(resolve => {
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish({ ok: false }), 5_000);
    try { chrome.runtime.sendMessage(message, response => finish(chrome.runtime.lastError ? { ok: false } : response)); }
    catch { finish({ ok: false }); }
  });
}

closeButton?.addEventListener?.('click', () => { void closeOwnTab(); });
void start().catch(error => fail(error));

function showOutcome(outcome) {
  document.title = `${outcome.headline} — Audita Acessibilidade`;
  status.setAttribute?.('role', outcome.tone === 'error' ? 'alert' : 'status');
  status.textContent = outcome.headline;
  if (page?.dataset) page.dataset.tone = ['info', 'warning', 'error'].includes(outcome.tone) ? outcome.tone : 'error';
  showFormatResults(outcome.results);
  if (details) {
    details.textContent = [...(outcome.lines ?? []), outcome.guidance]
      .filter(value => typeof value === 'string' && value.trim()).join(' ');
    details.hidden = false;
  }
  const closeControl = closeRow ?? closeButton;
  if (closeControl) closeControl.hidden = false;
  closeButton?.focus?.();
}

// Uma linha por arquivo pedido (baixado ou não, com o motivo), com ícone e texto.
function showFormatResults(results) {
  if (!formatList || typeof document.createElement !== 'function') return;
  const rows = Array.isArray(results) ? results : [];
  formatList.replaceChildren(...rows.map(result => {
    const item = document.createElement('li');
    item.dataset.ok = String(result.ok === true);
    item.textContent = result.text;
    return item;
  }));
  formatList.hidden = rows.length === 0;
}

async function start() {
  if (!auditId) throw new TypeError('Auditoria não identificada.');
  const connected = await sendWorkerRequest({ type: 'EXPORT_CONNECT', auditId });
  if (!connected?.ok || connected.auditId !== auditId || !Number.isSafeInteger(connected.expectedRevision) ||
    !/^[1-9][0-9]*$/u.test(connected.attemptId ?? '')) throw new TypeError('Exportação não autorizada.');
  exportAttempt = Number(connected.attemptId);
  if (connected.formats !== undefined) requestedFormats = canonicalExportFormatsV1(connected.formats);
  stage = 'revision';
  leaseOwnerId = deriveExportLeaseOwner(auditId, connected.attemptId);
  const blobClient = createExportBlobUrlClientV1({
    runtime: chrome.runtime, urlApi: globalThis.URL, auditId, sessionCapabilityId: connected.sessionCapabilityId,
  });
  blobLifecycle = blobClient.blobLifecycle;
  globalThis.addEventListener('pagehide', () => blobClient.dispose(), { once: true });
  await generate(connected);
}

async function generate(connected) {
  const [snapshot, storedRevision, inventory] = await Promise.all([
    store.getAuditSnapshot(auditId), store.getReportRevision(auditId), createInstalledCoreRuleInventory(),
  ]);
  if (!snapshot?.model || snapshot.revision !== connected.expectedRevision || storedRevision?.modelRevision !== connected.expectedRevision) {
    throw new Error('A revisão autorizada não está mais disponível.');
  }
  stage = 'integrity';
  const verified = await verifyAuditIntegritySnapshot(createAuditModel(storedRevision.model));
  if (verified.integrity.canonicalModelHash !== storedRevision.modelHash || verified.auditId !== auditId) throw new Error('Integridade da revisão negada.');
  stage = 'prepare';
  const summary = await buildCompleteReportSummary({
    model: verified, executionCheckpoint: storedRevision.checkpoint, inventory,
  });
  const reportView = buildReportView({ model: verified, summary, modelRevision: storedRevision.modelRevision, modelHash: storedRevision.modelHash });
  sourceModel = verified;
  sourceRevision = snapshot.revision;
  sourceSnapshotCapability = snapshot.capability;
  stage = 'claim';
  const latest = await store.getLatest();
  latestState = { ...(latest?.auditId === auditId ? latest : {}), auditId, exportStatus: 'running', exportRevision: sourceRevision,
    exportAttempt, leaseOwnerId, message: 'Gerando os arquivos do relatório.' };
  await store.claimExportLease(auditId, sourceSnapshotCapability, {
    ownerId: leaseOwnerId, exportAttempt, now: new Date().toISOString(), ttlMs: EXPORT_LEASE_TTL_MS, latestState,
  });
  leaseClaimed = true;
  stage = 'previous-downloads';
  await reconcileStaleDownloads(await store.getExportDeliveryJournal(auditId), downloadsAdapter,
    (entry, outcome) => store.resolveExportDelivery(auditId, { ...entry, now: new Date().toISOString(), outcome }),
    { auditId });
  await store.beginExportDelivery(auditId, sourceSnapshotCapability, {
    ownerId: leaseOwnerId, exportAttempt, now: new Date().toISOString(), ttlMs: EXPORT_LEASE_TTL_MS,
    latestState: { ...latestState, exportStatus: 'delivering', message: 'Transferindo os arquivos do relatório.' },
  });
  stage = 'generate';
  const formatNames = requestedFormats.map(format => format.toUpperCase()).join(', ');
  status.textContent = `Gerando os arquivos pedidos (${formatNames}). Isso pode levar alguns minutos.`;
  const result = await runReportExport({
    auditSnapshotCapability: sourceSnapshotCapability, exportLeaseOwnerId: leaseOwnerId, exportAttempt,
    manifestVersion: chrome.runtime.getManifest().version, browserVersion: verified.environment?.chromeVersion || navigator.userAgent,
    timezone: verified.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
    formats: requestedFormats,
  }, {
    reportView, urlApi: globalThis.URL, tabAdapter: createExportTabAdapter(chrome), downloadsAdapter, blobLifecycle,
    assertDelivery({ snapshotCapability, exportLeaseOwnerId }) {
      if (exportLeaseOwnerId !== leaseOwnerId) throw new TypeError('Exclusividade divergente.');
      return store.assertExportLease(auditId, snapshotCapability,
        { ownerId: leaseOwnerId, exportAttempt, now: new Date().toISOString(), phase: 'delivering' });
    },
    recordDelivery({ snapshotCapability, exportLeaseOwnerId, state, format, requestedFilename, filename, downloadId, mimeType, byteSize, sha256 }) {
      if (exportLeaseOwnerId !== leaseOwnerId) throw new TypeError('Journal divergente.');
      if (state === 'cleaned' || state === 'cleanup-failed') return store.resolveExportDelivery(auditId,
        { ownerId: leaseOwnerId, exportAttempt, now: new Date().toISOString(), format, filename,
          ...(downloadId === undefined ? {} : { downloadId }), outcome: state });
      return store.recordExportDelivery(auditId, snapshotCapability,
        { ownerId: leaseOwnerId, exportAttempt, now: new Date().toISOString(), format, filename,
          ...(requestedFilename === undefined ? {} : { requestedFilename }),
          ...(downloadId === undefined ? {} : { downloadId }), mimeType, byteSize, sha256, state });
    },
  });
  stage = 'record';
  const persisted = await persistExportSuccess(createExportSuccessRequest({ auditId, result, latest: latestState }), store);
  leaseClaimed = false;
  completionPending = true;
  const deliveredEverything = hasDeliveredFormats(persisted?.latest, requestedFormats);
  status.textContent = deliveredEverything
    ? 'Os arquivos pedidos foram baixados; confirmando o recibo local.'
    : 'A exportação terminou; confirmando o recibo local.';
  await confirmExportCompletion(connected);
  completionPending = false;
  if (deliveredEverything) {
    const delivered = describeExportDelivery(persisted?.latest, requestedFormats);
    if (page?.dataset) page.dataset.tone = 'info';
    showFormatResults(delivered.results);
    status.textContent = delivered.headline;
    await closeOwnTab();
    return;
  }
  // Entrega parcial ou sem arquivos: a aba continua aberta com o motivo em português
  // simples e uma saída. Fechá-la em silêncio era o que deixava só uma aba "inválida".
  showOutcome(describeExportDelivery(persisted?.latest, requestedFormats));
}

function hasDeliveredFormats(latest, formats) {
  const entries = latest?.deliveryReceipt?.formats;
  return Array.isArray(entries) && formats.every(format =>
    entries.some(entry => entry?.format === format && entry?.status === 'complete'));
}

async function confirmExportCompletion(connected) {
  return awaitExportCompletionAcknowledgement({
    sessionCapabilityId: connected.sessionCapabilityId,
    auditId,
    attemptId: connected.attemptId,
  }, {
    send: sendWorkerRequest,
    wait: delay => new Promise(resolve => setTimeout(resolve, delay)),
  });
}

async function fail(error) {
  if (completionPending) {
    status.textContent = 'Os arquivos pedidos foram baixados; a confirmação local continua pendente nesta aba.';
    return;
  }
  if (isPendingReportReservationError(error)) {
    status.textContent = 'A reserva local do relatório continua pendente; esta aba e sua exclusividade foram preservadas.';
    const reservation = await recoverPendingReportReservation(error);
    if (reservation === 'superseded') leaseClaimed = false;
  } else if (shouldPreserveExportTabAndLease(error)) {
    status.textContent = 'A limpeza de um download anterior continua pendente; esta aba e sua exclusividade foram preservadas.';
    const recovered = await recoverPendingDownloadCleanup(error);
    if (!recovered) {
      notifyReportOfFailure('previous-downloads');
      showOutcome({
        tone: 'error',
        headline: 'A limpeza de um download anterior não terminou.',
        lines: ['O navegador ainda não confirmou a remoção de um arquivo obsoleto da exportação.'],
        guidance: 'Feche esta aba, aguarde alguns minutos e exporte novamente. '
          + 'Se o problema continuar, reinicie o navegador.',
      });
      return;
    }
  }
  await persistFailureOutcome(error);
}

async function persistFailureOutcome(error) {
  const busy = isAuditExportLeaseConflict(error);
  const invalidated = isAuditRevisionConflict(error);
  if (leaseClaimed && sourceModel && sourceSnapshotCapability) {
    try {
      await persistExportFailure(createExportFailureRequest({
        snapshotCapability: sourceSnapshotCapability, leaseOwnerId, exportAttempt, latest: latestState,
      }), store);
    } catch { /* o recibo de falha é melhor esforço; a tela abaixo diz a etapa de qualquer forma */ }
  }
  // Uma revisão superada antes de a geração começar é a resposta gravada depois do pedido; durante a
  // geração, é a resposta gravada enquanto o arquivo era produzido. As duas pedem só um novo pedido.
  const failedStage = busy ? 'busy'
    : invalidated ? (['revision', 'integrity', 'prepare', 'claim'].includes(stage) ? 'revision' : 'interrupted')
      : stage;
  notifyReportOfFailure(failedStage);
  showOutcome(describeExportPageFailure({ stage: failedStage, requestedFormats }));
}

// A aba do relatório só lia o recibo durável, e uma falha antes da reserva (ou com o recibo apagado por
// uma resposta gravada no meio) nunca chegava lá: a tela esperava 5 minutos e dizia só que a geração
// "não foi confirmada". O aviso leva apenas a auditoria, a tentativa e a etapa — sem dado da página.
function notifyReportOfFailure(failedStage) {
  if (!auditId) return;
  try {
    // Sem tentativa (a autorização da aba falhou), o relatório só aceita o aviso enquanto espera um pedido.
    chrome.runtime.sendMessage({
      type: 'AUDITA_EXPORT_PAGE_FAILED', auditId,
      attemptId: Number.isSafeInteger(exportAttempt) ? String(exportAttempt) : null, stage: failedStage,
      formats: requestedFormats.join(','),
    }, () => { void chrome.runtime.lastError; });
  } catch { /* o recibo durável e o prazo da aba do relatório continuam valendo */ }
}

async function recoverPendingReportReservation(error) {
  for (;;) {
    const outcome = await advancePendingReportReservation(
      error,
      () => store.getAuditSnapshot(auditId),
      { timeoutMs: 5_000 },
    );
    if (outcome.status === 'reserved' || outcome.status === 'not-reserved') {
      sourceSnapshotCapability = outcome.snapshotCapability;
      sourceRevision = outcome.revision;
      return 'owned';
    }
    if (outcome.status === 'superseded') return 'superseded';
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}

async function recoverPendingDownloadCleanup(error) {
  // A aba não pode ficar presa para sempre esperando uma limpeza que o navegador não
  // confirma. Depois do prazo, a exclusividade e a aba continuam preservadas, mas a
  // pessoa vê o motivo e uma saída.
  const deadline = Date.now() + DOWNLOAD_CLEANUP_RECOVERY_TIMEOUT_MS;
  for (;;) {
    if (Date.now() >= deadline) return false;
    const pendingOwnership = await advancePendingDownloadOwnership(error, { timeoutMs: 5_000 });
    if (pendingOwnership === 'waiting') {
      await new Promise(resolve => setTimeout(resolve, 250));
      continue;
    }
    const outcome = await advancePendingExportCleanup({
      readJournal: () => store.getExportDeliveryJournal(auditId),
      reconcile: entries => reconcileStaleDownloads(entries, downloadsAdapter,
        (entry, resolution) => store.resolveExportDelivery(auditId, {
          ...entry, now: new Date().toISOString(), outcome: resolution,
        }), { auditId }),
    });
    if (outcome === 'resolved') return true;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
}

async function closeOwnTab() {
  try { const own = await chrome.tabs.getCurrent(); if (Number.isSafeInteger(own?.id)) await chrome.tabs.remove(own.id); }
  catch { /* owned tab may already be gone */ }
}
