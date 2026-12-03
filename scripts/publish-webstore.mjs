#!/usr/bin/env node
// Envio do pacote à Chrome Web Store pela API de publicação (V2), sem passar pelo console.
//
//   node scripts/publish-webstore.mjs setup     grava o ID e o segredo do cliente OAuth no Chaveiro
//   node scripts/publish-webstore.mjs login     autoriza a conta da loja e grava o token de renovação
//   node scripts/publish-webstore.mjs status    mostra a versão publicada e a que está em revisão
//   node scripts/publish-webstore.mjs upload    envia release/audita-acessibilidade-<versão>.zip
//   node scripts/publish-webstore.mjs publish   envia o rascunho atual para revisão
//   node scripts/publish-webstore.mjs release   upload + publish
//
// Nenhum segredo fica no repositório: o ID do cliente, o segredo e o token de renovação moram no
// Chaveiro do macOS (serviço `audita-cws`). A API só troca o pacote e pede a publicação;
// descrição, capturas e respostas de privacidade continuam no console da loja.
// Roteiro completo em store-assets/PUBLICACAO-LOJA.md.

import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLISHER_ID = process.env.AUDITA_CWS_PUBLISHER ?? '74c27c74-b8f5-4f39-8409-521410a51a50';
const ITEM_ID = process.env.AUDITA_CWS_ITEM ?? 'pehaoepmcnngopfknnmlbfdhcimfdccb';
const KEYCHAIN_SERVICE = 'audita-cws';
const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const API = 'https://chromewebstore.googleapis.com';
const ITEM_PATH = `publishers/${PUBLISHER_ID}/items/${ITEM_ID}`;

function fail(message) {
  console.error(`Erro: ${message}`);
  process.exit(1);
}

function keychainRead(account) {
  try {
    return execFileSync('security', ['find-generic-password', '-s', KEYCHAIN_SERVICE, '-a', account, '-w'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return null; }
}

function keychainWrite(account, value) {
  execFileSync('security', ['add-generic-password', '-U', '-s', KEYCHAIN_SERVICE, '-a', account, '-w', value],
    { stdio: 'ignore' });
}

function requireSecret(account, hint) {
  const value = keychainRead(account);
  if (!value) fail(`falta “${account}” no Chaveiro. ${hint}`);
  return value;
}

async function setup() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const clientId = (await rl.question('ID do cliente OAuth (termina em .apps.googleusercontent.com): ')).trim();
  rl.close();
  if (!/\.apps\.googleusercontent\.com$/u.test(clientId)) fail('o ID do cliente não tem o formato esperado.');
  keychainWrite('client_id', clientId);
  console.log('Agora cole o segredo do cliente (o Chaveiro pede duas vezes e não mostra o que é digitado).');
  // O próprio `security` lê o segredo do terminal: ele não passa por este processo nem pelo histórico.
  const result = spawnSync('security', ['add-generic-password', '-U', '-s', KEYCHAIN_SERVICE, '-a', 'client_secret', '-w'],
    { stdio: 'inherit' });
  if (result.status !== 0) fail('o Chaveiro não gravou o segredo.');
  console.log('Cliente OAuth gravado. Próximo passo: node scripts/publish-webstore.mjs login');
}

async function tokenRequest(fields) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const reason = body.error_description ?? body.error ?? `HTTP ${response.status}`;
    const hint = body.error === 'invalid_grant'
      ? ' O token de renovação expirou ou foi revogado: rode “login” de novo.'
      : '';
    fail(`o Google recusou o pedido de token (${reason}).${hint}`);
  }
  return body;
}

async function login() {
  const clientId = requireSecret('client_id', 'Rode “setup” primeiro.');
  const clientSecret = requireSecret('client_secret', 'Rode “setup” primeiro.');
  const state = randomBytes(16).toString('hex');
  const server = createServer();
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const redirectUri = `http://127.0.0.1:${server.address().port}`;
  const consent = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  consent.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', state,
  });
  const code = await new Promise((done, reject) => {
    const timer = setTimeout(() => reject(new Error('ninguém autorizou em 5 minutos.')), 300_000);
    server.on('request', (request, response) => {
      const url = new URL(request.url, redirectUri);
      if (!url.searchParams.has('state')) { response.writeHead(404).end(); return; }
      const ok = url.searchParams.get('state') === state && url.searchParams.has('code');
      response.writeHead(ok ? 200 : 400, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(ok ? 'Autorização recebida. Pode fechar esta aba.' : 'Autorização recusada ou inválida.');
      clearTimeout(timer);
      if (ok) done(url.searchParams.get('code'));
      else reject(new Error(url.searchParams.get('error') ?? 'resposta inválida do Google.'));
    });
    console.log('Abrindo o navegador para autorizar com a conta dona do item na loja.');
    console.log(`Se não abrir, acesse: ${consent}`);
    spawnSync('open', [consent.toString()]);
  }).catch(error => { server.close(); fail(error.message); });
  server.close();
  const tokens = await tokenRequest({
    code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code',
  });
  if (!tokens.refresh_token) fail('o Google não devolveu token de renovação.');
  keychainWrite('refresh_token', tokens.refresh_token);
  console.log('Autorização gravada no Chaveiro. Teste com: node scripts/publish-webstore.mjs status');
}

async function accessToken() {
  const tokens = await tokenRequest({
    client_id: requireSecret('client_id', 'Rode “setup”.'),
    client_secret: requireSecret('client_secret', 'Rode “setup”.'),
    refresh_token: requireSecret('refresh_token', 'Rode “login”.'),
    grant_type: 'refresh_token',
  });
  return tokens.access_token;
}

async function call(token, method, url, { body, headers } = {}) {
  const response = await fetch(url, { method, headers: { authorization: `Bearer ${token}`, ...headers }, body });
  const text = await response.text();
  let json = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!response.ok) {
    const details = json.error?.details ? `\n${JSON.stringify(json.error.details, null, 2)}` : '';
    fail(`a loja respondeu HTTP ${response.status}: ${json.error?.message ?? text}${details}`);
  }
  return json;
}

const fetchStatus = token => call(token, 'GET', `${API}/v2/${ITEM_PATH}:fetchStatus`);

function describeRevision(label, revision) {
  if (!revision) { console.log(`${label}: nenhuma`); return; }
  const channels = (revision.distributionChannels ?? [])
    .map(channel => `${channel.crxVersion} (${channel.deployPercentage ?? 100}%)`).join(', ');
  console.log(`${label}: ${revision.state ?? 'sem estado'}${channels ? ` — versão ${channels}` : ''}`);
}

async function status(token) {
  const item = await fetchStatus(token);
  describeRevision('Publicada', item.publishedItemRevisionStatus);
  describeRevision('Em revisão', item.submittedItemRevisionStatus);
  if (item.lastAsyncUploadState) console.log(`Último envio: ${item.lastAsyncUploadState}`);
  if (item.takenDown) console.log('ATENÇÃO: o item está retirado da loja.');
  if (item.warned) console.log('ATENÇÃO: o item tem um aviso da loja.');
  return item;
}

function packageVersion() {
  return JSON.parse(readFileSync(resolve(ROOT, 'manifest.json'), 'utf8')).version;
}

async function upload(token, file) {
  const version = packageVersion();
  const path = resolve(ROOT, file ?? `release/audita-acessibilidade-${version}.zip`);
  if (!existsSync(path)) fail(`pacote não encontrado: ${path}. Rode “npm run build:release”.`);
  console.log(`Enviando ${path}`);
  let result = await call(token, 'POST', `${API}/upload/v2/${ITEM_PATH}:upload`, {
    body: readFileSync(path), headers: { 'content-type': 'application/zip' },
  });
  let state = result.uploadState;
  for (let round = 0; state === 'UPLOAD_IN_PROGRESS' && round < 60; round += 1) {
    await new Promise(done => setTimeout(done, 5_000));
    state = (await fetchStatus(token)).lastAsyncUploadState ?? state;
  }
  console.log(`Envio: ${state}${result.crxVersion ? ` — versão ${result.crxVersion}` : ''}`);
  if (state !== 'SUCCEEDED') fail(`o envio não terminou com sucesso (${state}).`);
}

async function publish(token) {
  const result = await call(token, 'POST', `${API}/v2/${ITEM_PATH}:publish`, {
    body: JSON.stringify({ publishType: 'DEFAULT_PUBLISH' }), headers: { 'content-type': 'application/json' },
  });
  console.log(`Pedido de publicação: ${result.state ?? 'aceito'}`);
  for (const warning of result.warningInfo?.warnings ?? []) {
    console.log(`Aviso da loja (${warning.reason}): ${warning.description}`);
  }
}

const [command, argument] = process.argv.slice(2);
if (process.platform !== 'darwin') fail('este script guarda as credenciais no Chaveiro do macOS.');
switch (command) {
  case 'setup': await setup(); break;
  case 'login': await login(); break;
  case 'status': await status(await accessToken()); break;
  case 'upload': { const token = await accessToken(); await upload(token, argument); await status(token); break; }
  case 'publish': { const token = await accessToken(); await publish(token); await status(token); break; }
  case 'release': {
    const token = await accessToken();
    await upload(token, argument); await publish(token); await status(token); break;
  }
  default:
    console.log('Uso: node scripts/publish-webstore.mjs <setup|login|status|upload [zip]|publish|release [zip]>');
    process.exit(command ? 1 : 0);
}
