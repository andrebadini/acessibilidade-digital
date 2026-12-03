# Integração contínua (CI)

A CI é o conjunto de conferências que o GitHub roda sozinho a cada mudança no código. Ela não depende do
computador de ninguém: tudo roda em máquinas do GitHub (`ubuntu-latest`), que são gratuitas enquanto o
repositório for público. Os resultados ficam na aba **Actions** do repositório.

Há três workflows (arquivos em `.github/workflows/`) e uma configuração do Dependabot:

| Arquivo | Quando roda | O que faz | Permissões |
| --- | --- | --- | --- |
| `ci.yml` | push no `main`, pull request para o `main`, à mão (Run workflow) e chamado pelo `release.yml` | verificação e testes lógicos; pacote reprodutível; testes em Chrome real (E2E) só quando pedidos à mão | só leitura |
| `release.yml` | push de tag `v<versão>` (por exemplo `v1.2.1`) ou à mão, numa tag | confere a tag; roda verificação, testes lógicos e pacote; cria o release no GitHub com o `.zip` | escrita só no último job |
| `publicar-loja.yml` | só à mão | consulta, envia ou publica o pacote na Chrome Web Store | leitura, mais os segredos do ambiente `chrome-web-store` |
| `dependabot.yml` | uma vez por mês | abre pull requests atualizando as ações usadas nos workflows | — |

## `ci.yml`: a CI de todo dia

São três jobs independentes, que rodam ao mesmo tempo. Um push novo no mesmo ramo cancela a execução anterior.
Os E2E só rodam quando alguém pede à mão (**Actions → ci → Run workflow**, marcando **Rodar também os E2E**);
em push e pull request rodam só a verificação, os testes lógicos e o pacote.

Na prática atual do projeto, os envios ao `main` levam `[skip ci]` na mensagem do commit, por decisão do
mantenedor, e a CI não roda a cada envio: a suíte completa (`npm test`, com os E2E) roda na máquina de quem
prepara a versão, no macOS, antes de cada lançamento. Quem assumir o projeto decide se volta a deixar a CI
rodar a cada push, bastando enviar commits sem `[skip ci]`.

### Verificação e testes lógicos (cerca de 2,5 min)

1. `npm ci`: instala o axe-core, a única dependência de desenvolvimento (serve para conferir o `vendor/axe`).
2. `AUDITA_VERIFY_SKIP_TESTS=1 npm run verify` (`scripts/verify-project.mjs`): manifest MV3 e CSP, axe
   vendorizado igual ao oficial mais o patch documentado, contagem de regras e itens da ABNT NBR 17225,
   identidade neutra, assinaturas dos relatórios HTML/JSON/PDF e varredura de segredos e de código ofuscado.
3. `npm test -- --somente-logicos`: **todos** os testes que não abrem o Chrome, em paralelo.

O resultado de cada teste (com arquivo e tempo) também fica como artefato da execução, em JUnit XML
(`resultados-testes-logicos`), por 14 dias. Os lotes de E2E fazem o mesmo (`resultados-testes-e2e-lote-N`).

Este job baixa o histórico inteiro do Git porque `test/personas/preview-runtime-parity.test.js` compara o
código com um commit antigo.

### E2E em Chrome real (só à mão; 4 lotes ao mesmo tempo, de 3 a 11 min cada)

Os testes de ponta a ponta abrem o **Chrome for Testing 152.0.7977.64** de verdade, com a extensão carregada, e
usam a extensão como uma pessoa usaria (painel lateral, auditoria, marcações, exportações). Cada lote roda em
série, um Chrome por vez, porque os testes disputam janela, foco e downloads.

O job:

1. recupera o Chrome for Testing do cache do GitHub ou, na primeira vez, baixa
   `chrome-linux64.zip` de `storage.googleapis.com` e confere o SHA-256 fixado em `CFT_SHA256`;
2. instala só as bibliotecas de sistema que faltarem (a imagem do GitHub já traz quase todas) e a fonte
   Liberation Sans;
3. libera a sandbox do Chrome no Ubuntu 24.04 com um perfil do AppArmor só para esse executável (o Ubuntu
   bloqueia por padrão o recurso de que a sandbox precisa; a sandbox **não** é desligada);
4. roda `npm test -- --somente-e2e --lote=N/4` dentro de `xvfb-run`, uma tela virtual de 4096x3072 em cores
   reais: os testes abrem o Chrome com janela, porque o painel lateral e as capturas da extensão não existem no
   modo sem janela. A tela é grande para que o ponteiro do mouse, que nasce no centro dela, fique fora da
   janela dos testes.

### Pacote da extensão (cerca de 15 s)

Roda `npm run build:release` e confere que o `.zip` gerado a partir do código é **idêntico, byte a byte**, ao
`release/audita-acessibilidade-<versão>.zip` versionado. Depois guarda o pacote como artefato da execução
(aba da execução → **Artifacts**), por 30 dias.

O build é reprodutível no macOS e no Linux: usa o `zip -X` do sistema com data fixa (27/08/2026), permissão
0644 e fuso UTC. O teste `test/release-package.test.js` (entre os lógicos) confere o mesmo pacote contra o hash
fixado no próprio teste.

### De onde vem a lista de testes

A CI não tem lista própria: ela chama `scripts/run-tests.mjs`, o mesmo de `npm test`. O script acha todo
arquivo `*.test.js` e `*.test.mjs` dentro de `test/` e separa assim:

- os arquivos da lista `REAL_CHROME_E2E` (no próprio script) são os E2E em Chrome real;
- todo o resto é teste lógico.

Um arquivo novo em `test/e2e/` que não esteja em `REAL_CHROME_E2E` (nem na lista curta `PROCESS_SAFE_E2E`) faz o
plano falhar com `TEST_PLAN_UNCLASSIFIED_E2E`: assim ninguém esquece de classificá-lo. Os lotes são divididos
alternando os arquivos em ordem alfabética (1º arquivo no lote 1, 2º no lote 2...), então um E2E novo entra em
algum lote sem mudar nada na CI. `test/run-tests-options.test.js` garante que cada arquivo cai em exatamente um
lote e que lógicos + E2E somam a suíte inteira.

Para ver a lista sem rodar nada: `node scripts/run-tests.mjs --listar --somente-e2e --lote=2/4`.

## Como repetir cada etapa na própria máquina

Pré-requisitos: Node 26 (o mesmo da CI) e, para os E2E, o Chrome for Testing 152.0.7977.64. Para baixá-lo:

```sh
npx @puppeteer/browsers install chrome@152.0.7977.64 --path "$HOME/.cache/audita-cft"
```

O caminho do executável fica assim:

- macOS (Apple Silicon): `$HOME/.cache/audita-cft/chrome/mac_arm-152.0.7977.64/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`
- Linux: `$HOME/.cache/audita-cft/chrome/linux-152.0.7977.64/chrome-linux64/chrome`

Comandos, na raiz do repositório:

```sh
npm ci
AUDITA_VERIFY_SKIP_TESTS=1 npm run verify      # job "Verificação" (sem a suíte)
npm test -- --somente-logicos                  # job "Verificação": testes lógicos (cerca de 1,5 min)
npm test -- --somente-logicos --relatorio-junit=reports/testes/logicos.xml   # idem, com cópia em JUnit XML

export AUDITA_E2E_CHROME="<caminho do executável acima>"
npm test -- --somente-e2e                      # todos os E2E, em série (cerca de 20 min num Mac)
npm test -- --somente-e2e --lote=2/4           # só o lote 2, igual ao da CI
node --test --test-concurrency=1 test/e2e/<arquivo>.test.mjs   # um arquivo só

npm run build:release && git status release/   # job "Pacote": nada pode aparecer como modificado

npm test                                       # tudo: lógicos e depois E2E
npm run verify                                 # verificação e, em seguida, a suíte inteira
```

Não defina `AUDITA_EXPECT_CHROME_MAJOR` nas rodadas normais: sem ela, os testes exigem exatamente o Chrome 152.
No Linux, rode os E2E dentro de uma tela virtual, como a CI: `xvfb-run -a -s '-screen 0 4096x3072x24' npm test -- --somente-e2e`
(pacotes `xvfb` e `fonts-liberation`).

## Diferenças entre macOS e Linux nos E2E

- **Atalho do painel.** O manifest sugere `MacCtrl+Shift+A` no macOS e `Alt+Shift+A` nos outros sistemas. No
  Windows e no Linux, `Alt+Shift+A` já é um atalho do próprio Chrome (focar diálogos inativos), e o Chrome não
  atribui a uma extensão uma tecla que ele mesmo usa: o comando fica instalado **sem tecla**. Por isso, no
  Linux, o harness (`openSidePanelFromAction` em `test/e2e/support/real-chrome.mjs`) abre o painel pela ação da
  extensão na aba ativa (`Extensions.triggerAction`, o mesmo caminho do clique no ícone da barra). No macOS o
  atalho é obrigatório e é ele que se pressiona; se o Chrome não o atribuir, o teste falha. Consequência
  prática: a prova de que o atalho abre o painel só roda no macOS, não na CI. Para quem usa a extensão no
  Windows ou no Linux, o atalho precisa ser escolhido em `chrome://extensions/shortcuts`.
- **Posição da janela.** No macOS a janela do Chrome abre fora da tela, para não atrapalhar quem usa o
  computador. No Linux (X11) uma janela inteira fora da tela não recebe quadros (animações param e as capturas
  falham), então ali ela abre no canto superior esquerdo da tela virtual.
- **Fonte.** Testes de leiaute que dependem da largura do texto usam Arial, que no Linux é a Liberation Sans
  (mesmas medidas), em vez da fonte do sistema.

Nenhum teste é pulado no Linux.

### Pendência conhecida: E2E que ainda falham no Linux

Na última execução completa no GitHub (dezembro de 2026, versão 1.2.1), com os ajustes acima, 12 testes E2E
ainda falharam no Linux; todos passam no macOS. A maioria envolve a captura de tela da página
(`Page.captureScreenshot`) numa aba que não está à frente: o relatório sai sem a imagem da página
(`FULL_PAGE_CAPTURE_FAILED`) e, por consequência, sem os recortes dos elementos. A causa ainda não foi
confirmada; ela pode ser do ambiente (tela virtual sem placa de vídeo) ou um defeito real da extensão no Linux.
Por isso os E2E não rodam a cada push nem nos pull requests, só quando pedidos à mão, e enquanto isso não for
resolvido os lotes de E2E terminam em vermelho no GitHub. A referência de qualidade dos E2E continua sendo a
suíte completa no macOS (`npm test`).

| Arquivo | Teste | Sintoma |
| --- | --- | --- |
| `keyboard-map-mv3.test.mjs` | prova o mapa do teclado...; uma página que cresce sem parar...; uma página que cresce por causa da própria captura... | relatório sem a imagem da página |
| `tab-reading-guided-mv3.test.mjs` | a leitura por Tab na verificação guiada... | sem os recortes dos elementos |
| `retention-indexeddb-mv3.test.mjs` | enforces retention and confirmed deletion... | páginas sem as capturas autorizadas |
| `url-pixel-consent-mv3.test.mjs` | full-evidence completes without privacy pause... | `FULL_PAGE_CAPTURE_FAILED` |
| `sidepanel-flow-mv3.test.mjs` | element-only completes without confirmation...; full-evidence rehydrates after worker restart...; original-page ABNT markers visual review... | geometria da captura não muda; tempo esgotado ao iniciar a evidência completa; contorno desenhado fora da área visível |
| `batch-pixel-consent-mv3.test.mjs` | full-evidence batch completes sensitive pages... | aba de segundo plano não registrada como pausada |
| `page-markers-signals-mv3.test.mjs` | the panel draws numbered signals over the audited page | ocorrência selecionada não destacada na página |

Primeiro passo sugerido para investigar: numa máquina Linux com `xvfb-run` (ou num job da CI), abrir a extensão
pelo harness (`launchUnpackedExtension` em `test/e2e/support/real-chrome.mjs`), criar uma aba inativa e chamar
`Page.captureScreenshot` nela pelo `chrome.debugger`, como faz `src/browser/capture-evidence.js`. No macOS isso
funciona; se no Linux não funcionar, a causa está isolada.

## `release.yml`: criar uma versão no GitHub

Depois de preparar a versão (números de versão, pacote em `release/`, notas em `docs/releases/<versão>.md`) e
de ela estar no `main`:

```sh
git tag v1.2.1
git push origin v1.2.1
```

O workflow então:

1. confere que a tag é `v` + a versão do `manifest.json`, que o `package.json` tem a mesma versão e que o pacote
   e as notas da versão estão no commit;
2. roda o `ci.yml` sem os E2E (entrada `pular_e2e`): verificação, testes lógicos e pacote. Os E2E completos
   rodam no macOS antes da versão (`npm test`) e, no Linux, só quando pedidos à mão;
3. cria o release com o título "Audita Acessibilidade <versão>", o texto de `docs/releases/<versão>.md` e o
   `.zip` de `release/` anexado (conferido contra o pacote que a CI acabou de gerar).

Cuidados:

- `[skip ci]` na mensagem de um commit impede os workflows de push desse commit e pode impedir também o da tag
  que aponta para ele. Se o release.yml não aparecer na aba Actions depois do push da tag, rode-o à mão:
  **Actions → release → Run workflow**, escolhendo a tag em "Use workflow from".
- Se já existir um release para a tag, o workflow para sem mexer nele. Para refazê-lo, apague o release (não a
  tag) no GitHub e rode de novo.
- O release.yml não publica na Chrome Web Store.

## `publicar-loja.yml`: enviar à Chrome Web Store

Usa `scripts/publish-webstore.mjs`, que fala com a API de publicação da loja. A API só troca o pacote e pede a
publicação; descrição, capturas e respostas de privacidade continuam no console da loja. O roteiro completo da
loja está em `store-assets/PUBLICACAO-LOJA.md`.

### Preparação, uma única vez (quem administra o repositório)

1. **Credenciais OAuth da conta dona do item na loja**: ID do cliente, segredo do cliente e token de renovação.
   Como obtê-las está em `store-assets/PUBLICACAO-LOJA.md`, seção "Envio pela API de publicação". Se o item for
   transferido para outra conta de desenvolvedor, as credenciais têm de ser dessa conta.
2. Em **Settings → Environments → New environment**, criar o ambiente `chrome-web-store` e, nele:
   - **Required reviewers**: marcar e escolher quem aprova. Cada execução fica parada até uma dessas pessoas
     aprovar, e só então o job vê os segredos;
   - **Deployment branches and tags**: "Selected branches and tags", com `main` e a regra de tag `v*`;
   - **Environment secrets**: `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET` e `CWS_REFRESH_TOKEN`;
   - **Environment variables** (opcionais): `CWS_PUBLISHER_ID` e `CWS_ITEM_ID`, só se a conta de desenvolvedor ou
     o item mudarem. Sem elas valem os IDs atuais, que estão no script.

Enquanto a tela de consentimento OAuth do Google Cloud estiver em "Teste", o token de renovação expira em 7 dias.
Publique o app OAuth ("Em produção") para que ele não expire.

### Uso

**Actions → publicar-loja → Run workflow**, e então:

- **Use workflow from**: `main` ou a tag da versão (`v1.2.1`). Outros ramos são recusados;
- **comando**: `status` (só consulta), `upload` (envia o pacote como rascunho) ou `release` (envia e pede a
  publicação, que vai para a revisão do Google);
- **confirmacao**: para `upload` e `release`, a versão do `manifest.json` digitada (por exemplo `1.2.1`).

Antes de enviar, o workflow gera o pacote de novo e confere que é idêntico ao de `release/`. Duas execuções nunca
rodam ao mesmo tempo.

Localmente, o mesmo script aceita as mesmas variáveis (`CWS_CLIENT_ID` etc.); no macOS, sem elas, ele usa o
Chaveiro.

## Dependabot

Uma vez por mês, o Dependabot abre pull requests para atualizar as ações dos workflows (`actions/checkout`,
`actions/setup-node`, `actions/cache`, `actions/upload-artifact` e `actions/download-artifact`). Todas são do
próprio GitHub. Confira se a CI do pull request passou antes de aceitar.

O npm fica de fora de propósito: a única dependência é o axe-core, e atualizá-lo exige refazer o `vendor/axe`
(`scripts/vendor-axe.mjs`), atualizar os hashes fixados em `scripts/verify-project.mjs` e
`src/browser/axe-adapter.js` e repetir a prova em Chrome real. É trabalho de uma versão, não de um pull request
automático.

## Trocar a versão do Chrome for Testing

A versão 152.0.7977.64 não está só na CI: os testes exigem exatamente essa versão, e a extensão declara em que
navegador foi provada. Por isso a troca é uma mudança de versão do produto, não só da CI.

1. **Experimentar sem mudar arquivos.** Baixe a nova versão (comando da seção anterior, trocando o número) e rode
   a suíte com ela:

   ```sh
   AUDITA_E2E_CHROME="<executável novo>" AUDITA_EXPECT_CHROME_MAJOR=<major> \
   AUDITA_EXPECT_CHROME_PRODUCT="Chrome/<versão completa>" npm test
   ```

2. **Adotar.** Quando tudo passar, troque a versão em todos estes lugares (para achar:
   `grep -rn "152.0.7977.64\|expectedMajor: 152" --exclude-dir=node_modules .`):
   - `.github/workflows/ci.yml`: `CFT_VERSION` e `CFT_SHA256` (o hash do `chrome-linux64.zip` novo:
     `curl -sL https://storage.googleapis.com/chrome-for-testing-public/<versão>/linux64/chrome-linux64.zip | shasum -a 256`);
   - `test/e2e/support/real-chrome.mjs`: `CANONICAL_CHROME_PRODUCT`;
   - `expectedMajor: 152` nos arquivos de `test/e2e/` e em `store-assets/render-screenshots.mjs`;
   - `testedBrowser` em `src/browser/axe-adapter.js`, `src/browser/annotation-map.js`,
     `src/browser/keyboard-map.js` e as conferências correspondentes em `scripts/verify-project.mjs`.

   Como `src/` muda, o pacote muda: é preciso uma versão nova da extensão (novo `.zip`, novo hash em
   `test/release-package.test.js`, notas em `docs/releases/`).

## Quando a CI falha

Abra a execução na aba **Actions**, clique no job vermelho e no passo vermelho. Pelo terminal:
`gh run view <id> --log-failed`. O resumo de falhas fica no fim do log de cada passo de testes ("failing tests").

| Onde falhou | O que fazer |
| --- | --- |
| Verificação do projeto | A mensagem diz qual conferência falhou. Rode `AUDITA_VERIFY_SKIP_TESTS=1 npm run verify` localmente. |
| Testes lógicos | Rode o arquivo indicado: `node --test <arquivo>`. |
| E2E | Rode o arquivo indicado (comando acima). Um teste que falha uma vez e passa na repetição pode ser instabilidade: use **Re-run failed jobs**, que repete só os lotes que falharam. Se falhar de novo, investigue antes de repetir mais. |
| Download do Chrome for Testing | Falha de rede: repita. Se o erro for de SHA-256 diferente, **não** troque o hash sem entender por quê: o arquivo baixado não é o esperado. |
| "No usable sandbox" no Chrome | O passo de preparação não conseguiu instalar o perfil do AppArmor; confira o log desse passo. |
| Lote parado até o limite de tempo | Algum teste travou esperando o Chrome; o log mostra o último teste iniciado. Rode-o localmente. |
| Pacote diferente de `release/` | Alguém mudou `src/`, `vendor/`, ícones ou `manifest.json` sem refazer o pacote. Rode `npm run build:release`, versione o `.zip` novo e atualize o hash em `test/release-package.test.js` e nas notas da versão. |
| release: tag diferente da versão | A tag precisa ser `v` + a versão do `manifest.json`. Apague a tag errada e crie a certa. |
| publicar-loja: `invalid_grant` | O token de renovação expirou ou foi revogado: obtenha outro e atualize o segredo `CWS_REFRESH_TOKEN`. |
| publicar-loja: HTTP 400 na loja | Normalmente a versão do pacote não é maior que a já enviada; a mensagem da loja aparece no log. |

## Custos: se o repositório passar a privado

Enquanto o repositório é **público**, as máquinas do GitHub (`ubuntu-latest`) são gratuitas e sem limite de
minutos. Se o repositório passar a **privado**, cada minuto de cada job passa a contar na cota da conta ou da
organização, e o que passar da cota é cobrado. Uma execução completa do `ci.yml` soma cerca de **30 minutos de
máquina** (a soma dos seis jobs, não o tempo de relógio, que fica em torno de 11 minutos), a cada push e a cada
pull request; os E2E respondem por mais de 80% disso.

Alternativas nesse caso: reduzir quando a CI roda (por exemplo, E2E só em pull request), usar a cota do plano da
organização ou usar um runner próprio (self-hosted). Runner próprio só é aceitável em repositório **privado**:
num repositório público, um pull request vindo de fork poderia executar código na máquina que hospeda o runner.

## Segurança dos workflows

- Todos os workflows começam com permissão só de leitura (`contents: read`). A única escrita é a do job
  "Criar o release no GitHub", no `release.yml`.
- Nenhum workflow usa `pull_request_target`: pull requests vindos de fork rodam sem segredos e sem escrita.
- Os segredos da loja ficam só no ambiente `chrome-web-store`, que exige aprovação de uma pessoa.
- As ações usadas são todas do próprio GitHub (`actions/*`), fixadas pela versão principal e atualizadas pelo
  Dependabot.
- O Chrome for Testing baixado é conferido pelo SHA-256 antes de ser usado.
