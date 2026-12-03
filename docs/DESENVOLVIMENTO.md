# Desenvolvimento

Guia para quem vai manter o código: preparar o ambiente, rodar os testes, mexer em regras, no axe-core e no
catálogo da norma, e seguir as convenções do projeto. Antes, leia a [Arquitetura](ARQUITETURA.md).

## Preparar o ambiente

Requisitos:

- [Node.js](https://nodejs.org/) 22 ou mais recente (a CI usa o 22).
- `git`, `zip` e `unzip` (o build e os testes de pacote usam os dois últimos).
- Google Chrome 116 ou mais recente para usar a extensão.
- Chrome for Testing **152.0.7977.64** para os testes de ponta a ponta (E2E) e os roteiros de QA.

```sh
git clone https://github.com/andrebadini/acessibilidade-digital.git
cd acessibilidade-digital
npm ci
```

O `npm ci` instala só o `axe-core` 4.13.0, usado como referência por `npm run verify` e por
`scripts/vendor-axe.mjs`. A extensão não tem dependências de execução nem etapa de build.

Para usar a versão local: abra `chrome://extensions`, ative o **Modo do desenvolvedor**, escolha
**Carregar sem compactação** e selecione a raiz do repositório. Depois de editar o código, clique em recarregar na
página de extensões.

### Chrome for Testing

Os E2E abrem um Chrome real com a extensão carregada e conferem a versão exata do navegador. Uma forma de baixar
a versão fixada (a ferramenta `@puppeteer/browsers` não é dependência do projeto):

```sh
npx @puppeteer/browsers install chrome@152.0.7977.64 --path "$HOME/.cache/audita-cft"
```

O comando imprime o caminho do executável. Guarde-o na variável `AUDITA_E2E_CHROME`. No macOS com Apple Silicon:

```sh
export AUDITA_E2E_CHROME="$HOME/.cache/audita-cft/chrome/mac_arm-152.0.7977.64/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
```

Sem `AUDITA_E2E_CHROME`, os testes usam `CHROME_BIN`; sem nenhuma das duas, os E2E falham. Para rodar contra outra
versão sem editar os testes, defina também `AUDITA_EXPECT_CHROME_MAJOR` (por exemplo `155`) e
`AUDITA_EXPECT_CHROME_PRODUCT` (o texto exato que o navegador informa, por exemplo `Chrome/155.0.8059.84`). A
comparação continua exata.

## Rodar os testes

Os testes usam o executor nativo do Node (`node:test`). Testes lógicos terminam em `.test.js`; os E2E ficam em
`test/e2e/` e terminam em `.test.mjs`.

| O que rodar | Comando |
| --- | --- |
| Só os lógicos (cerca de 1,5 min; o mesmo plano da CI) | `npm test -- --somente-logicos` |
| Uma área | `node --test test/core/*.test.js` |
| Um arquivo | `node --test test/rules/forms.test.js` |
| Um E2E isolado | `AUDITA_E2E_CHROME="…" node --test test/e2e/sidepanel-flow-mv3.test.mjs` |
| Tudo (lógicos em paralelo, depois E2E em série) | `AUDITA_E2E_CHROME="…" npm test` |
| Só os E2E, ou um lote deles | `AUDITA_E2E_CHROME="…" npm test -- --somente-e2e [--lote=N/4]` |

- `npm test` roda `scripts/run-tests.mjs`, que separa os testes em duas fases e devolve o pior resultado. A suíte
  completa leva dezenas de minutos.
- Todo E2E novo precisa entrar em `REAL_CHROME_E2E` (ou, se não abrir o Chrome, em `PROCESS_SAFE_E2E`) em
  `scripts/run-tests.mjs`. Sem isso, o plano falha com `TEST_PLAN_UNCLASSIFIED_E2E`.
- `test/e2e/hover-script-menu-mv3.test.mjs` já falhou uma vez na suíte completa e passou isolado: repita o arquivo
  sozinho antes de investigar.
- `test/normative/nbr17225-fidelity.test.js` pula a conferência do PDF da norma quando o arquivo não está no
  checkout (ele não é versionado).

## Verificação do projeto

```sh
AUDITA_VERIFY_SKIP_TESTS=1 npm run verify
```

`scripts/verify-project.mjs` confere: manifesto MV3 e CSP sem origem remota nem `unsafe-eval`; axe-core 4.13.0
fixado e `vendor/axe/` com hashes conhecidos e reproduzível; provas de navegador registradas (axe, mapa anotado e
mapa do teclado); 132 regras e 146 itens (96 requisitos e 50 recomendações) sem erro de composição; identidade
neutra; assinaturas de HTML, JSON e PDF; segurança do relatório HTML; fixtures; ausência de segredos, URLs remotas
e padrões de ofuscação em `src/`. Sem `AUDITA_VERIFY_SKIP_TESTS=1`, ele também roda `npm test`.

## Adicionar ou corrigir uma regra

As regras próprias ficam em `src/core/rules/`, divididas por família: `structure.js`, `interactive.js`,
`forms.js`, `visual.js`, `media.js`, `hover-only.js`, `tab-reading.js` e `manual-review.js`. Cada regra é um
objeto registrado por `createRuleRegistry`:

```js
{ id: 'page-title', mode: 'assisted', nbrItems: ['5.13.1'], wcag: ['2.4.2'], evaluate: pageTitle }
```

**Corrigir um falso positivo ou falso negativo:**

1. Reproduza o caso num teste: o trecho mínimo de HTML ou de instantâneo no teste da família
   (`test/rules/<família>.test.js`) ou uma página em `fixtures/pages/`. Para casos que dependem do navegador, use
   um E2E em `test/e2e/`.
2. Corrija o `evaluate` da regra. Se a máquina não consegue concluir, devolva `cantTell` em vez de aprovar.
3. Rode os testes da família e `AUDITA_VERIFY_SKIP_TESTS=1 npm run verify`.

**Adicionar uma regra:**

1. Inclua a regra na família certa.
2. Inclua o `id` em `ruleIds` do item correspondente em `src/core/normative/nbr17225.js`. O `mode`, os `nbrItems`
   e os `wcag` da regra precisam ser iguais aos do item; `validateCoreRuleComposition()` (`src/core/audit.js`)
   recusa qualquer diferença.
3. Todo motivo (`reason`) que a regra emitir precisa existir no catálogo de remediação
   (`src/core/report/remediation-policy.js`); `test/report/remediation-coverage.test.js` confere.
4. Classifique o impacto em `src/core/rules/impact-policy.js`.
5. Atualize a contagem de 132 regras em `scripts/verify-project.mjs` e em `test/core/audit.test.js`.

Textos de explicação em linguagem simples ficam em `src/core/report/plain-language-guidance.js`. As regras
editoriais (`src/core/rules/editorial.js`) têm registro próprio e não entram na contagem do motor.

## Atualizar o axe-core

O arquivo `vendor/axe/axe.js` é o `axe.js` oficial com uma única mudança: `scripts/vendor-axe.mjs` troca o
polyfill de `Object.create` para Internet Explorer 8 pelo `Object.create` nativo e acrescenta um aviso de
modificação. Sem essa troca, a Chrome Web Store recusou o pacote como código ofuscado. Nunca edite
`vendor/axe/` à mão.

Para trocar de versão:

1. `npm install --save-dev --save-exact axe-core@<versão>`.
2. Em `scripts/vendor-axe.mjs`, atualize `AXE_UPSTREAM_SHA256` (SHA-256 de `node_modules/axe-core/axe.js`), a
   versão no texto do aviso e no cabeçalho esperado (`/*! axe v4.13.0`). Se o módulo `object-create` mudou, o
   script para com uma mensagem: revise o patch.
3. `node scripts/vendor-axe.mjs` para regravar `vendor/axe/axe.js`. Copie `LICENSE` e `LICENSE-3RD-PARTY.txt` do
   pacote novo para `vendor/axe/`.
4. Atualize a versão e os hashes em `scripts/verify-project.mjs` (`axeVendorHashes` e as asserções sobre
   `AXE_PROVENANCE`), em `test/release-assets.test.js` e em `AXE_PROVENANCE` de `src/browser/axe-adapter.js`
   (`version`, `runtimeSha256`, `packageTarballSha256`). O `packageTarballSha256` é o SHA-256 do `.tgz` do npm
   (`npm pack axe-core@<versão>` e `shasum -a 256` no arquivo gerado). Procure as outras menções com
   `grep -rn "4.13.0" src scripts test`.
5. Revise o mapeamento `src/core/normative/axe-nbr-crosswalk.js` contra as regras novas ou retiradas do axe.
6. Rode `node scripts/vendor-axe.mjs --check`, a verificação, os testes lógicos e os E2E do axe
   (`test/e2e/axe-mv3-csp.test.mjs`, `test/e2e/public-axe-map-mv3.test.mjs`,
   `test/e2e/product-surface-axe-mv3.test.mjs`).
7. Atualize a versão em [Avisos de terceiros](../AVISOS-DE-TERCEIROS.md) e no README.

## Catálogo da norma e teste de fidelidade

- `src/core/normative/nbr17225.js` guarda os 146 itens da ABNT NBR 17225:2025: número, título curto,
  classificação (requisito ou recomendação), critérios WCAG, modo de avaliação, regras e, quando a revisão humana é
  obrigatória, o motivo. Também guarda as notas editoriais sobre divergências impressas na norma.
- `src/core/normative/wcag22.js` guarda os níveis oficiais dos critérios da WCAG 2.2.
- `src/core/normative/validate-normative-data.js` confere a coerência interna do catálogo.
- `test/normative/nbr17225-fidelity.test.js` compara o catálogo com a transcrição de conferência em
  `test/normative/nbr17225-fidelity-fixture.js`: número, classificação, página, título e pares
  “critério + nível” como impressos na Seção 5 da norma. A transcrição não reproduz o texto da norma.
- `src/core/normative/source-ledger.js` registra as fontes e o SHA-256 da cópia local do PDF. O PDF não é
  versionado (`/*.pdf` no `.gitignore`); se estiver na raiz com o nome registrado, o teste confere o hash.

Para corrigir um item, mude o catálogo e confira se a transcrição continua igual ao texto impresso. Para uma nova
edição da norma, adquira o texto na ABNT, refaça a transcrição a partir da Seção 5, depois o catálogo, as regras
afetadas e o registro de fontes. Os testes de fidelidade, de composição e a verificação precisam passar.

## Hashes de CSP do relatório

O HTML exportado só executa o estilo e o script cujo SHA-256 está na CSP. Ao mudar o texto de
`src/core/report/report.css.js`, `report-view-script.js`, `legacy-report.css.js` ou `report.js.js`, recalcule:

```sh
node --input-type=module -e "
import { computeReportCssHash } from './scripts/report-css-hash.mjs';
const fontes = [
  ['src/core/report/report.css.js', 'REPORT_CSS', 'REPORT_CSS_CSP_HASH'],
  ['src/core/report/report-view-script.js', 'REPORT_VIEW_SCRIPT', 'REPORT_VIEW_SCRIPT_CSP_HASH'],
  ['src/core/report/legacy-report.css.js', 'LEGACY_REPORT_CSS', 'LEGACY_REPORT_CSS_CSP_HASH'],
  ['src/core/report/report.js.js', 'REPORT_SCRIPT', 'REPORT_SCRIPT_CSP_HASH'],
];
for (const [arquivo, texto, hash] of fontes) {
  const modulo = await import('./' + arquivo);
  const calculado = computeReportCssHash(modulo[texto]);
  console.log(calculado === modulo[hash] ? 'ok        ' : 'DIVERGENTE', hash, calculado);
}
"
```

Copie o valor calculado para a constante marcada como `DIVERGENTE`. Quem confere:

- `scripts/build-release.mjs` recusa empacotar com `REPORT_CSS_CSP_HASH` divergente;
- `test/report/lean-report.test.js` confere `REPORT_CSS_CSP_HASH`, `LEGACY_REPORT_CSS_CSP_HASH` e
  `REPORT_VIEW_SCRIPT_CSP_HASH`;
- `scripts/verify-report-security.mjs` (chamado por `npm run verify`) confere `REPORT_SCRIPT_CSP_HASH` e as regras
  do HTML: um único script estático, nenhum recurso remoto, nenhum manipulador inline e controles desabilitados sem
  JavaScript.

## QA visual e medições

Os roteiros abaixo carregam a extensão real no Chrome for Testing e precisam de `AUDITA_E2E_CHROME`. A saída vai
para `qa-out/`, que não é versionado.

```sh
node scripts/visual-qa.mjs                      # página de teste local; saída em qa-out/visual-qa-<data-hora>
node scripts/visual-qa.mjs --url https://… --no-fixture --out qa-out/minha-revisao
node scripts/perf-audit.mjs                     # tempos por fase, armazenamento e exportação
node scripts/measure-box-precision.mjs --url https://… --out qa-out/precisao
```

`visual-qa.mjs` grava capturas do painel, dos sinais na página, do relatório, das evidências e dos mapas, além dos
arquivos que a exportação entregou. Use-o em toda mudança visual e compare as capturas antes e depois. As capturas
da loja têm roteiro próprio: veja [Lançamento](LANCAMENTO.md#6-capturas-da-loja).

## Convenções

- **Português do Brasil** em toda a interface, nos relatórios e na documentação, em linguagem simples. Os guias
  só podem citar rótulos que existem no produto; `test/release-assets.test.js` confere vários deles.
- **Sem dependências novas.** Nada de bibliotecas de execução, bundler ou etapa de build. A única dependência de
  desenvolvimento é o `axe-core`.
- **Nada sai do dispositivo.** Nenhuma chamada de rede, telemetria, fonte, imagem ou script remoto.
- **Páginas da extensão sem código inline:** nada de `<script>` inline, `<style>` inline ou atributo `style=""`, e
  nada de `innerHTML`. Estilos ficam em arquivos `.css`; a CSP do manifesto bloqueia o resto.
- **Acessibilidade AA em tudo:** painel, relatório, exportação e leitura por Tab, nos temas claro e escuro.
  `test/e2e/product-surface-axe-mv3.test.mjs` exige zero violações e zero pendências do axe nessas telas.
- **Honestidade normativa:** uma regra só reprova o que consegue observar; o resto vai para a revisão humana.
- **Identidade neutra:** sem marcas, nomes ou domínios de instituições.
- **Estilo de código:** módulos ES, dois espaços de indentação, UTF-8 e fim de linha LF (`.editorconfig`).
- **Commits** pequenos, em português.
- **Teste junto com a mudança:** toda mudança de comportamento vem com teste.
