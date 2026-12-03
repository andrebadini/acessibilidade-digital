# Arquitetura

Este documento descreve como a extensão funciona por dentro: componentes, fluxo de dados, permissões, modelo de
segurança e as regras que não podem ser quebradas. Para preparar o ambiente e rodar os testes, veja
[Desenvolvimento](DESENVOLVIMENTO.md).

## Visão geral

- Extensão Chrome Manifest V3, em JavaScript puro (módulos ES), sem etapa de build e sem dependências de execução.
- A única biblioteca de terceiros é o axe-core 4.13.0, copiado em `vendor/axe/axe.js`.
- Tudo roda no navegador de quem usa. A extensão não tem servidor e não faz chamadas de rede próprias.
- Versão mínima do Chrome: 116 (`minimum_chrome_version` no `manifest.json`), por causa de `sidePanel.open` e
  `runtime.getContexts`.

## Componentes

| Componente | Onde | Papel |
| --- | --- | --- |
| Service worker | `src/background/` (entrada `service-worker.js`) | Recebe os pedidos das páginas da extensão, conduz a auditoria, fala com a aba pelo CDP e pelo `chrome.scripting`, grava o resultado e cuida de alarmes, retenção e limpeza |
| Fronteira com o Chrome | `src/background/chrome-adapter.js`, `src/browser/cdp-client.js` | Concentram as chamadas a `chrome.debugger`, `chrome.scripting` e `chrome.tabs` feitas durante a auditoria |
| Painel lateral | `src/panel/` | Tela inicial, progresso, resumo, sinais na página, simulações e acesso ao relatório |
| Coleta na página | `src/collector/`, `src/browser/` | Funções injetadas na aba (coletor, sondas, axe, sinais, destaques, mapas) e comandos CDP |
| Motor de regras | `src/core/rules/`, `src/core/audit.js` | 132 regras próprias que avaliam o instantâneo da página |
| Catálogo normativo | `src/core/normative/` | 146 itens da ABNT NBR 17225:2025, níveis da WCAG 2.2, correspondência axe → ABNT e Section 508 |
| Modelo e relatórios | `src/core/report/` | Modelo da auditoria, relatório curto (tela, HTML, PDF), CSV, JSON-LD/EARL e TXT |
| Relatório e revisão guiada | `src/review/` | Página do relatório completo dentro da extensão, revisão humana e pedidos de download |
| Exportação | `src/export/` | Página que gera os arquivos, imprime o PDF e entrega os downloads |
| Leitura por Tab | `src/reader/` | Relatório complementar da sequência de Tab, com ou sem áudio |
| Personas | `src/personas/` | Simulações injetadas na aba: leitura simulada, acromatopsia e somente teclado |
| Armazenamento | `src/storage/` | IndexedDB, revisões, retenção e exclusão |
| Interface comum | `src/ui/` | Tokens visuais (tema claro e escuro) e diálogo de exclusão |

As páginas da extensão são quatro: `src/panel/index.html`, `src/review/index.html`, `src/export/index.html` e
`src/reader/index.html`. Não há popup, `content_scripts` nem `web_accessible_resources`: todo código que roda na
aba auditada é injetado sob demanda por `chrome.scripting`.

## Fluxo de dados

```mermaid
flowchart LR
  pessoa([Pessoa]) -->|clica no ícone| sw["Service worker<br>src/background"]
  sw -->|abre| painel["Painel lateral<br>src/panel"]
  painel <-->|porta audita-panel-v1| sw
  sw -->|"chrome.debugger (CDP)"| aba["Aba auditada"]
  sw -->|"chrome.scripting: coletor, sondas, axe"| aba
  sw -->|"instantâneo → regras → modelo"| core["src/core"]
  sw -->|grava| db[("IndexedDB<br>audita-mt")]
  relatorio["Relatório e revisão<br>src/review"] -->|lê| db
  relatorio <-->|porta audita-report-v1| sw
  exportacao["Exportação<br>src/export"] -->|lê| db
  exportacao -->|"aba de impressão + Page.printToPDF"| pdf[PDF]
  exportacao -->|chrome.downloads| downloads[("Pasta de downloads")]
```

### 1. Abrir o painel

O clique no ícone (ou `Alt+Shift+A`) chega ao service worker, que habilita e abre o painel lateral só naquela aba
(`src/background/panel-launcher.js`). O painel conversa com o worker por uma porta de longa duração
(`audita-panel-v1`, em `src/background/panel-port.js` e `src/panel/panel-session-port.js`). Abrir o painel não inicia
a auditoria. O menu de contexto **Auditar esta página com Audita Acessibilidade** (`src/background/context-menu.js`)
é um atalho opcional para o mesmo início.

### 2. Escolher o alvo e o modo

- **Página atual:** a auditoria lê a própria aba aberta, sem criar aba, navegar, rolar ou mover o foco.
  O alvo fica preso a `tabId`, `documentId` e a um resumo HMAC da URL; se o documento mudar (exceto o fragmento
  `#`), a auditoria é interrompida.
- **Outra URL** e **Lote de páginas** (2 a 20 URLs): cada endereço é aberto numa aba temporária inativa, criada e
  removida pela extensão (`src/background/owned-tabs.js`, `src/background/run-batch.js`).
- **Modo de evidência:** `full-evidence` (Evidência completa), `element-only` (Somente elementos) ou `no-pixels`
  (Sem imagens), definidos em `src/core/privacy/capture-policy.js`.

### 3. Coletar

O worker anexa o depurador à aba (`chrome.debugger`, protocolo CDP 1.3) e executa estes passos:

1. Congela, quando o navegador permite, a navegação do frame principal durante a auditoria
   (`src/background/navigation-freeze.js`, domínio `Fetch` só para documentos do frame de topo).
2. No modo Evidência completa, faz um aquecimento para páginas que crescem sob demanda
   (`src/background/full-page-warm-up.js`); os bytes dessa captura de aquecimento são descartados.
3. Coleta a estrutura: `DOMSnapshot.captureSnapshot` com estilos computados e retângulos,
   `Accessibility.getFullAXTree` por frame e dados de execução por frame injetados com `chrome.scripting`
   (`src/browser/collect-page.js`, `src/collector/page-collector.js`). Cookies, armazenamento e cabeçalhos não são
   lidos.
4. Normaliza o instantâneo (`src/core/normalize-snapshot.js`, esquema em `src/core/snapshot-schema.js`).
5. Roda sondas: na página atual, só as passivas (por exemplo `CSS.forcePseudoState` para conteúdo que aparece com
   o mouse, em `src/browser/hover-only-probe.js`). Na aba temporária, também as que interagem, como o Tab simulado
   (`src/collector/dynamic-probes.js`) e o movimento do ponteiro para menus que abrem por script.
6. Roda o axe-core na aba, no mundo isolado (`src/browser/axe-adapter.js`). O axe não roda em documentos com mais
   de 12.000 elementos ou 180 níveis de profundidade; nesse caso, a cobertura axe fica parcial e o relatório avisa.

### 4. Avaliar

- As 132 regras próprias (`src/core/rules/`) avaliam o instantâneo. Cada regra declara `id`, `mode`
  (`automated`, `assisted` ou `manual`), `nbrItems`, `wcag` e `evaluate`.
- `src/core/audit.js` confere que as regras batem exatamente com o catálogo (`ruleIds` de cada item em
  `src/core/normative/nbr17225.js`) e agrega o resultado por item da norma.
- O axe é suplementar. Uma violação do axe só afeta um item da ABNT quando há mapeamento revisado em
  `src/core/normative/axe-nbr-crosswalk.js`. Um `passes` do axe nunca aprova um item.
- O que depende de julgamento vira `cantTell` (suspeita a confirmar) e pergunta na revisão humana.

### 5. Capturar evidências

Nos modos com imagem, toda captura de evidência passa pelo portão de pixels (`src/background/pixel-privacy-gate.js`)
e pelo limite de raster (`createPixelRasterBoundaryV1`). Desde a 1.1.54, sinais de conteúdo sensível na página não
pausam nem bloqueiam a captura: o portão serve para amarrar cada captura à mesma auditoria, ao mesmo documento e
ao mesmo modo. As capturas usam `Page.captureScreenshot` (`src/browser/capture-evidence.js`). Os mapas de leitura e
do teclado derivam da captura integral (`src/browser/annotation-map.js`, `src/browser/keyboard-map.js`).

### 6. Montar o modelo e gravar

`src/core/report/audit-model.js` monta o modelo fechado da auditoria (páginas, ocorrências, itens, evidências,
revisões, integridade SHA-256). Antes de gravar, o worker confere de novo que a aba ainda mostra o mesmo documento.
O modelo vai para o IndexedDB (`src/storage/audit-store.js`).

### 7. Revisão humana e relatório

O painel mostra o resumo. **Abrir relatório completo** abre `src/review/index.html`, que lê a auditoria do
IndexedDB. As respostas da revisão guiada, a exclusão, os destaques na aba e as ajudas da revisão (zoom de 200 %,
largura de 320 px, espaçamento de leitura) passam pelo worker pela porta `audita-report-v1`. Cada resposta gera uma
nova revisão da auditoria; a resposta anterior fica no histórico (`src/core/review/decisions.js`).

### 8. Exportar

Os pedidos de download abrem `src/export/index.html` numa aba inativa. Essa página:

- lê a auditoria do IndexedDB e monta o relatório (`src/export/report-export.js`);
- gera HTML (`src/core/report/html.js`), CSV no esquema `audita-occurrences-v4` (`src/core/report/csv.js`) e
  JSON-LD/EARL (`src/core/report/earl-json.js`);
- imprime o PDF: cria uma Blob URL com o HTML de impressão, abre uma aba de impressão inativa, anexa o depurador e
  chama `Page.printToPDF` (`src/browser/render-pdf.js`);
- entrega cada arquivo com `chrome.downloads` (`src/browser/download-artifacts.js`) e registra o recibo de cada
  download.

O TXT das constatações é gerado na própria página do relatório (`src/core/report/findings-citation-text.js`) e
baixado por um link de download, sem `chrome.downloads`.

### Leitura por Tab, personas, sinais e destaques

- **Leitura por Tab:** o painel injeta `src/core/accessibility/accessible-preview-runtime.classic.js` na aba e abre
  `src/reader/index.html`. O modelo fica só na memória dessa aba; nada vai para o IndexedDB. A sessão de destaques
  da leitura dura dez minutos (`src/reader/controller.js`). A voz usa apenas vozes locais (`localService === true`,
  em `src/reader/speech.js`).
- **Personas:** `src/background/persona-runtime.js` injeta `accessible-preview-runtime.classic.js`,
  `src/personas/screen-reader-module.js`, `src/personas/content.js` e `src/personas/personas.css`.
- **Sinais e destaques:** sobreposições injetadas na aba (`src/browser/page-markers-overlay.js`,
  `src/browser/highlight-overlay.js`).

## Armazenamento e retenção

| Onde | O quê |
| --- | --- |
| IndexedDB `audita-mt` (versão 3) | Lojas `audits` (modelos, revisões, recibos de exportação), `audit-retention` (prazo de cada auditoria) e `audit-deletion-tombstones` (exclusões em andamento) |
| IndexedDB `audita-batch-progress-v1` | Progresso de lotes, para retomar depois que o service worker reinicia |
| `chrome.storage.session` | Estados temporários: autorizações de abertura, trabalho ativo, posse de abas, destaques, personas e a chave HMAC da sessão. Acesso restrito a contextos confiáveis (`TRUSTED_CONTEXTS`). Some quando o navegador fecha |
| Memória da aba de leitura | Modelo da leitura por Tab |

A extensão não usa `chrome.storage.local` nem `chrome.storage.sync`.

**Retenção.** Cada auditoria vale 30 dias a partir do primeiro registro (`RETENTION_MS` em
`src/storage/audit-retention.js`). Revisar ou exportar não renova o prazo. O alarme `audita-retention-cleanup-v1`
(`src/background/retention-scheduler.js`) é marcado para o próximo vencimento e a limpeza também roda quando o
Chrome inicia. Se o Chrome estiver fechado, a limpeza acontece na próxima vez que a extensão puder rodar.

**Exclusão.** **Excluir auditoria local** pede confirmação e apaga modelo, evidências, pixels e revisões
(`src/background/audit-deletion-coordinator.js`). A exclusão após exportação é opcional, começa desmarcada e só
vale depois dos quatro downloads confirmados (HTML, PDF, CSV e JSON) da mesma revisão. Arquivos já baixados nunca
são apagados.

## Permissões

| Permissão | Para quê, no código |
| --- | --- |
| `debugger` | Usar o Chrome DevTools Protocol na aba auditada: estrutura (`DOMSnapshot`, `DOM`), árvore de acessibilidade (`Accessibility.getFullAXTree`), métricas, capturas (`Page.captureScreenshot`), estado de `:hover` (`CSS.forcePseudoState`), congelamento de navegação (`Fetch`), sondas da aba temporária (`Input`) e o PDF (`Page.printToPDF` na aba de impressão). O Chrome mostra a barra “está depurando” enquanto o depurador está anexado |
| `scripting` | Injetar arquivos e funções do próprio pacote: coletor, axe-core, sinais, destaques, leitura por Tab, personas e a folha de espaçamento de leitura da revisão guiada (`insertCSS`/`removeCSS`) |
| `tabs` | Identificar a aba e o documento auditados, abrir as abas do relatório, da exportação, da impressão e as abas temporárias de URL e lote, e aplicar e desfazer o zoom das ajudas “Ampliar para 200%” e “Ver como celular (320 px)” |
| `sidePanel` | Abrir o painel lateral na aba em que o ícone foi clicado |
| `downloads` | Salvar os arquivos exportados e conferir se cada download terminou |
| `storage` | Usar `chrome.storage.session` para os estados temporários listados acima |
| `alarms` | Agendar a retenção de 30 dias e a expiração de estados temporários (personas, destaques, autorizações de captura) |
| `contextMenus` | Oferecer o atalho opcional no menu de contexto das páginas HTTP e HTTPS |
| `http://*/*`, `https://*/*` | Inspecionar a página HTTP ou HTTPS que a pessoa escolheu auditar |

A lista é fechada: `test/extension-shell.test.js` falha se uma permissão for incluída ou retirada. As justificativas
enviadas à loja estão em `store-assets/STORE-LISTING.md`.

## Modelo de segurança

**Processamento local, sem código remoto.**

- Todo código executável está no pacote. `scripts/verify-project.mjs` recusa `src`/`href` remotos e padrões de
  segredo em `src/`, e padrões que a loja trata como ofuscação em `src/` e `vendor/axe/axe.js`.
- A coleta não lê cookies, armazenamento nem cabeçalhos da página.
- URLs de evidência perdem a consulta (`?…`) e o fragmento (`#…`) antes de gravar (`src/core/privacy/evidence-url.js`).
  Valores digitados em campos são omitidos, e rótulos e chaves que indicam credenciais são tarjados
  (`src/core/privacy.js`).
- A voz da leitura por Tab usa só vozes locais.

**CSP das páginas da extensão** (`manifest.json`):

```text
script-src 'self'; object-src 'none'; img-src 'self' data: blob:; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'
```

Por isso as páginas da extensão não têm `<script>` inline, `<style>` inline nem atributo `style=""`, e não montam
HTML com `innerHTML`. Estilos vêm de arquivos `.css` do pacote.

**CSP do relatório exportado.** O HTML baixado é autocontido e declara sua própria CSP numa `<meta>`: tudo
bloqueado (`default-src 'none'`, `connect-src 'none'`, `frame-src 'none'` e outros), imagens só em `data:`, e estilo
e script autorizados apenas pelo hash SHA-256 exato do texto embutido. Os hashes ficam em:

| Constante | Arquivo | Uso |
| --- | --- | --- |
| `REPORT_CSS_CSP_HASH` | `src/core/report/report.css.js` | Folha do relatório curto (HTML e PDF) |
| `REPORT_VIEW_SCRIPT_CSP_HASH` | `src/core/report/report-view-script.js` | Script do relatório curto (fora da versão de impressão) |
| `LEGACY_REPORT_CSS_CSP_HASH` | `src/core/report/legacy-report.css.js` | Folha do relatório no formato anterior |
| `REPORT_SCRIPT_CSP_HASH` | `src/core/report/report.js.js` | Script do relatório no formato anterior |

O script embutido só melhora a apresentação (abrir blocos, copiar o texto para citação). Sem JavaScript, o
relatório continua completo. `scripts/verify-report-security.mjs` confere essas regras no HTML gerado.

**Integridade, não assinatura.** O JSON guarda hashes SHA-256 do modelo e das evidências. Eles permitem conferir se
um arquivo mudou, mas não são assinatura digital nem carimbo de tempo.

## Mapa de pastas

| Pasta | Conteúdo |
| --- | --- |
| `src/background/` | Service worker e módulos de orquestração: início autorizado, execução da auditoria (`run-audit.js`, `audit-pipeline.js`, `observed-tab-runner.js`), lote, portão de pixels, painel, relatório, exportação, destaques, sinais, personas, retenção e limpeza |
| `src/browser/` | Código que age na aba ou no navegador: cliente CDP, coleta, axe, capturas, mapas, sondas de hover, sobreposições, PDF e downloads |
| `src/collector/` | Coletor e sondas dinâmicas injetados na página |
| `src/core/accessibility/` | Nome acessível e prévia de anúncio (o arquivo `.classic.js` é injetado na aba) |
| `src/core/axe/` | Normalização, deduplicação e validação dos resultados do axe |
| `src/core/batch/` | Lista de URLs, orçamento de evidências e consolidação do lote |
| `src/core/detection/` | Detecção de widgets de acessibilidade de terceiros na página |
| `src/core/evidence/` | Geometria, seletores, trechos, PNG, mapas e hashes de evidência |
| `src/core/keyboard/` | Modelo do mapa do teclado |
| `src/core/legal/` | Fundamento legal citado no texto para citação |
| `src/core/normative/` | Catálogo ABNT NBR 17225, níveis WCAG 2.2, correspondência axe → ABNT, Section 508 e registro de fontes |
| `src/core/privacy/` | Política de captura, URL de evidência e resumo HMAC da URL |
| `src/core/report/` | Modelo da auditoria e todos os formatos de relatório |
| `src/core/review/` | Decisões e marcações da revisão humana |
| `src/core/rules/` | Regras próprias, registro e agregação por item |
| `src/panel/`, `src/review/`, `src/export/`, `src/reader/` | Páginas da extensão |
| `src/personas/` | Simulações injetadas na aba |
| `src/storage/` | IndexedDB, retenção e exclusão |
| `src/ui/` | Tokens visuais e diálogo de exclusão |
| `vendor/axe/` | axe-core 4.13.0 (`axe.js`, `LICENSE`, `LICENSE-3RD-PARTY.txt`) |
| `assets/icons/` | Ícones 16, 32, 48 e 128 px, fonte SVG e versão 1024 px |
| `test/` | Testes por área (espelham `src/`), integração, `test/e2e/` (Chrome real) e `test/support/` (simuladores) |
| `fixtures/` | Páginas de exemplo e auditorias de referência |
| `scripts/` | Build, verificação, vendor do axe, QA visual, medições e envio à loja |
| `store-assets/` | Textos, imagens e capturas da loja; página fictícia de demonstração; geração da política em HTML |
| `release/` | ZIP da versão atual |

O pacote publicado contém só `manifest.json`, `src/`, `vendor/` e os quatro ícones do manifesto
(`scripts/build-release.mjs`).

## Invariantes

Estas regras sustentam a segurança, a privacidade e a confiança no resultado. A maioria é conferida por teste ou
por `npm run verify`; mudá-las exige decisão explícita e atualização da documentação.

1. **Manifesto fechado.** Mesmas oito permissões, mesmos hosts, mesma CSP, sem popup, sem `content_scripts`, sem
   `web_accessible_resources`, Chrome 116 ou mais recente (`test/extension-shell.test.js`).
2. **Nenhum código remoto e nenhuma chamada de rede própria.** Nada de fontes, scripts, imagens ou serviços
   externos, nem telemetria (`scripts/verify-project.mjs`, CSP).
3. **Página atual é somente leitura.** A auditoria da página atual não cria aba, não navega, não rola, não move o
   foco e não usa sondas que interagem com a página (testes E2E em `test/e2e/`).
4. **Alvo amarrado.** Toda auditoria grava só se a aba ainda mostra o mesmo documento (`tabId`, `documentId`, resumo
   da URL).
5. **Toda captura de evidência passa pelo portão de pixels e pelo limite de raster.** O modo `no-pixels` não
   captura pixels.
6. **URLs sem consulta e sem fragmento** nas evidências; valores digitados omitidos.
7. **Regras e catálogo coerentes.** 146 itens (96 requisitos, 50 recomendações), 132 regras próprias e zero erros em
   `validateCoreRuleComposition()` (`scripts/verify-project.mjs`).
8. **O axe é suplementar.** Ele só reprova um item da ABNT por mapeamento revisado e nunca aprova um item.
9. **O que a máquina não mede não vira aprovação.** Fica `cantTell` ou sem conclusão e vai para a revisão humana.
10. **axe-core reproduzível.** `vendor/axe/` contém só `axe.js`, `LICENSE` e `LICENSE-3RD-PARTY.txt`, com hashes
    fixos; `axe.js` é gerado por `scripts/vendor-axe.mjs` e nunca editado à mão.
11. **Hashes de CSP do relatório** iguais ao hash do texto embutido. O build recusa CSS divergente.
12. **Arquivos injetados continuam clássicos.** `accessible-preview-runtime.classic.js`, `screen-reader-module.js` e
    `content.js` não usam `import`/`export`. A função do coletor (`src/collector/page-collector.js`) mantém todas as
    dependências dentro dela, porque é serializada por `chrome.scripting`.
13. **Dados locais preservados.** Não renomeie o banco `audita-mt`, suas lojas ou as chaves de `chrome.storage.session`
    sem migração: quem já usa perderia as auditorias.
14. **Retenção de 30 dias desde o primeiro registro**, sem renovação.
15. **Pacote reproduzível.** Mesmo conteúdo, data fixa nos arquivos, permissões 0644, `manifest.json` primeiro no
    ZIP; o hash do pacote entregue fica em `test/release-package.test.js`.
16. **Identidade neutra.** Sem marcas, nomes ou domínios de instituições (`scripts/verify-neutral-identity.mjs`).
17. **Versão do Chrome fixada nos testes.** As provas de axe, mapa anotado e mapa do teclado registram o Chrome for
    Testing 152.0.7977.64 (`src/browser/axe-adapter.js`, `src/browser/annotation-map.js`,
    `src/browser/keyboard-map.js` e `scripts/verify-project.mjs`).
