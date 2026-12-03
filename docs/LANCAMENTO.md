# Lançamento de versão

Roteiro para preparar, empacotar e publicar uma versão da Audita Acessibilidade. Os passos seguem a ordem em que
devem ser feitos. Ambiente e testes estão em [Desenvolvimento](DESENVOLVIMENTO.md).

## 1. Escolher o número

- Use o formato numérico do Chrome: de uma a quatro partes separadas por ponto, cada uma de 0 a 65535, sem zero à
  esquerda (por exemplo `1.2.2`). `scripts/build-release.mjs` recusa outro formato.
- O número precisa ser maior que o da versão já enviada à Chrome Web Store.
- Prepare a versão num ramo próprio (por exemplo `release/<versão>`) e só leve ao `main` depois de tudo verde.

## 2. Trocar a versão nos arquivos

| Arquivo | O que muda |
| --- | --- |
| `manifest.json` | `version` e `version_name` |
| `package.json` | `version` |
| `package-lock.json` | `version` no topo e em `packages[""]` |
| `test/extension-shell.test.js` | `manifest.version` e `manifest.version_name` esperados |
| `test/release-package.test.js` | `packageName` (nome do ZIP) e `deliveredPackageSha256` (depois do passo 5) |
| `store-assets/STORE-LISTING.md` | Título; `test/release-assets.test.js` exige a versão do manifesto no texto |
| `store-assets/TEST-INSTRUCTIONS.md` | Título e nome do ZIP |
| `store-assets/PUBLICACAO-LOJA.md` | Título, nome do ZIP e comandos de conferência |
| `docs/COMO-USAR.md` | “Guia da versão” e a versão a conferir na instalação |

Para achar sobras, procure a versão anterior:

```sh
grep -rn "<versão anterior>" --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=releases .
```

Cuidado: números como `1.2.1` também são critérios da WCAG. Não troque os que aparecem no catálogo
(`src/core/normative/`), nos testes normativos ou em comentários que registram em que versão algo mudou.

## 3. Escrever as notas

- **`docs/releases/<versão>.md`**, no formato das notas anteriores: título
  `# Audita Acessibilidade <versão> — <resumo>`, linhas do ZIP (nome e número de arquivos) e do SHA-256, e as
  seções **O que muda para quem usa**, **Correções** e **Limitações conhecidas**.
- **`CHANGELOG.md`**: um parágrafo novo no topo, começando por `**Versão <versão> — <resumo>.**` e terminando com
  o link para as notas.
- Se a versão muda algum texto ou rótulo da interface, atualize os guias em `docs/` e o roteiro do revisor em
  `store-assets/TEST-INSTRUCTIONS.md`. Os testes de `test/release-assets.test.js` conferem se os rótulos citados
  existem no produto.

## 4. Testar

```sh
AUDITA_VERIFY_SKIP_TESTS=1 npm run verify
AUDITA_E2E_CHROME="<Chrome for Testing 152.0.7977.64>" npm test
```

A suíte completa precisa passar no Chrome for Testing fixado. Faça também o percurso manual: carregar a pasta com
**Carregar sem compactação**, auditar uma página nos três modos, responder a revisão guiada e baixar os quatro
formatos. Para mudanças visuais, rode `node scripts/visual-qa.mjs` e compare as capturas.

## 5. Gerar o pacote

O pacote é reproduzível: qualquer mudança em `manifest.json`, `src/`, `vendor/` ou nos ícones muda o SHA-256. Gere-o
por último.

```sh
npm run build:release
```

O comando cria `release/audita-acessibilidade-<versão>.zip` e imprime o SHA-256. O ZIP contém só `manifest.json`,
`src/`, `vendor/` e os quatro ícones do manifesto. Depois:

1. Copie o SHA-256 para `deliveredPackageSha256` em `test/release-package.test.js` e para a nota da versão.
2. Conte os arquivos para a nota: `unzip -Z1 release/audita-acessibilidade-<versão>.zip | wc -l`.
3. Retire o ZIP da versão anterior: `git rm release/audita-acessibilidade-<versão anterior>.zip`. A pasta
   `release/` guarda só o pacote atual.
4. Confira:

```sh
node --test test/release-assets.test.js test/release-package.test.js test/extension-shell.test.js
unzip -p release/audita-acessibilidade-<versão>.zip manifest.json
```

## 6. Capturas da loja

Refaça as capturas quando a interface mostrada nelas mudar:

```sh
AUDITA_E2E_CHROME="<Chrome for Testing>" node store-assets/render-screenshots.mjs
```

O roteiro audita a página fictícia `store-assets/demo/vila-aurora.html` e grava `store-assets/screenshot-1-sinais.png`
a `screenshot-5-relatorio.png` (1280 × 800, PNG sem alfa). A imagem promocional pequena só muda se a marca mudar:
no macOS, `sh store-assets/render-promo.sh` regenera `promo-small.png` a partir de `promo-small.svg`.

## 7. Política de privacidade, se mudou

1. Edite `docs/POLITICA-DE-PRIVACIDADE.md` e troque a linha `Versão X, atualizada em <data>.`.
2. Gere o HTML: `node store-assets/render-privacy.mjs` (grava `store-assets/privacy.html`).
3. Atualize a versão esperada da política em `test/release-assets.test.js`.
4. Publique o HTML no repositório da política: hoje os arquivos `index.html` e `privacidade.html` do repositório
   `audita-acessibilidade-privacidade` são cópias idênticas de `store-assets/privacy.html`, servidas pelo GitHub
   Pages.
5. Confira o endereço publicado antes de enviar a versão à loja.

## 8. Enviar à Chrome Web Store

Siga [`store-assets/PUBLICACAO-LOJA.md`](../store-assets/PUBLICACAO-LOJA.md). Ele cobre o envio pelo console e pela
API de publicação (`scripts/publish-webstore.mjs`), os campos do formulário e a diferença entre “enviado para
revisão” e “publicado”. A API troca o pacote e pede a publicação; descrição, capturas e respostas de privacidade
continuam no console.

## 9. Tag e GitHub Release

Siga [CI e automação](CI.md). Segundo esse documento, o workflow `release.yml`, disparado pela tag `v<versão>`,
cuida da GitHub Release com o ZIP, e o workflow manual `publicar-loja.yml` envia o pacote à loja pela API.

Observação: as tags existentes vão até `v1.1.63`. As versões 1.2.0 e 1.2.1 não têm tag nem GitHub Release; o
pacote delas está em `release/` e o histórico, nas notas.

## Lista de verificação

| Item | Feito |
| --- | --- |
| Versão trocada em todos os arquivos da tabela do passo 2 | ☐ |
| Notas em `docs/releases/<versão>.md` e parágrafo no `CHANGELOG.md` | ☐ |
| `npm run verify` e `npm test` verdes no Chrome for Testing fixado | ☐ |
| Percurso manual com **Carregar sem compactação** | ☐ |
| Pacote gerado, SHA-256 no teste e na nota, ZIP anterior retirado | ☐ |
| Capturas da loja refeitas, se a interface mudou | ☐ |
| Política publicada e conferida, se mudou | ☐ |
| Pacote enviado à loja e estado registrado | ☐ |
| Tag `v<versão>` e GitHub Release | ☐ |
