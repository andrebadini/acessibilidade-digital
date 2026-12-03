# Publicação na Chrome Web Store — 1.2.1

Roteiro de preparação e envio da Audita Acessibilidade. A publicação exige uma conta de desenvolvedor
autenticada; o estado do console é a fonte para saber se o item está em rascunho, em revisão ou publicado.
Este documento não comprova um envio.

## Pré-requisitos

1. Conta registrada no [console de desenvolvedores](https://chrome.google.com/webstore/devconsole), com
   verificação de identidade e verificação em duas etapas concluídas.
2. Política vigente em HTTPS público: <https://andrebadini.github.io/audita-acessibilidade-privacidade/>.
   O destino é o repositório público `andrebadini/audita-acessibilidade-privacidade`, servido pelo GitHub Pages.
   O arquivo local é `store-assets/privacy.html`, gerado de `docs/POLITICA-DE-PRIVACIDADE.md` por
   `node store-assets/render-privacy.mjs`. Confira a versão publicada e a correspondência dos bytes antes do envio.
3. Ícone de 128×128 no pacote (`assets/icons/icon-128.png`) e imagem promocional pequena
   `store-assets/promo-small.png`, de 440×280, RGB sem alfa. A fonte vetorial está em `promo-small.svg`;
   no macOS, `sh store-assets/render-promo.sh` regenera o PNG sem iniciar Chrome.
4. Use as cinco capturas, todas em **1280×800**, PNG RGB sem alfa, nesta ordem:
   `screenshot-1-sinais.png`, `screenshot-2-explicacao.png`, `screenshot-3-mapa-teclado.png`,
   `screenshot-4-constatacoes.png` e `screenshot-5-relatorio.png`. São capturas da extensão real sobre o portal
   fictício `store-assets/demo/vila-aurora.html` (domínio reservado `vila-aurora.example`), refeitas com
   `AUDITA_E2E_CHROME=<Chrome for Testing> node store-assets/render-screenshots.mjs`; cada uma tem uma faixa de
   título e a interface em escala 1:1, sem redimensionar. As capturas antigas (conferência de Tab e painel) foram
   retiradas e não devem ser reenviadas. A 1.2.1 muda o topo do relatório (campo do nome acima de
   "Baixar relatório", botão do TXT) e os cartões de constatação (pílula "Item 3.N do relatório" e fundamento do
   CDC no texto para citação): refaça as capturas antes do envio.

Os requisitos oficiais de imagem estão em
[Fornecer imagens](https://developer.chrome.com/docs/webstore/images). A imagem promocional é uma peça de marca,
não uma captura de tela nem evidência de execução do produto.

## Pacote e verificação

O arquivo de envio é `release/audita-acessibilidade-1.2.1.zip`, com `manifest.json` na raiz e versão `1.2.1`.
O ZIP deve ser gerado somente depois da validação da implementação final. Confira o digest contra a nota
`docs/releases/1.2.1.md`; não reutilize o digest de 1.2.0.

Comandos de conferência local:

```sh
AUDITA_VERIFY_SKIP_TESTS=1 npm run verify
node --test test/release-assets.test.js test/release-package.test.js
shasum -a 256 release/audita-acessibilidade-1.2.1.zip
unzip -p release/audita-acessibilidade-1.2.1.zip manifest.json
```

Os dois primeiros comandos verificam estrutura, política, assets e correspondência de bytes. Eles não
substituem o teste do novo percurso em Chrome real nem comprovam a submissão. Para reconstruir o pacote,
use `npm run build:release` e registre o novo digest após a validação.

## Campos do formulário

Copie os textos de `store-assets/STORE-LISTING.md` e confirme cada campo no console.

| Campo | Conteúdo |
| --- | --- |
| Nome, resumo e descrição | Seções correspondentes do listing |
| Categoria e idioma | Acessibilidade; Português (Brasil) |
| Finalidade única | Auditoria e conferência local de acessibilidade |
| Permissões | Justificativa individual para cada permissão e para hosts HTTP/HTTPS. Desde a 1.1.55, mantenha os textos de `tabs` (zoom da aba auditada a pedido do usuário, com restauração) e `scripting` (folha de estilo local de espaçamento a pedido do usuário); nenhuma permissão nova |
| Código remoto | Não; runtime incluído no pacote Manifest V3 |
| Categorias de dados | Histórico da Web, Conteúdo do site, Informações de identificação pessoal (nome do avaliador informado) e Atividade do usuário (observação transitória do foco e de eventos de navegação durante acompanhamento explicitamente ativado, sem registrar texto digitado ou histórico de teclas) |
| Uso dos dados | Local, restrito à finalidade declarada; sem venda ou publicidade |
| Visibilidade e regiões | Pública; todas as regiões, preservando a configuração do item existente |
| Política de privacidade | URL HTTPS acima, com versão e conteúdo vigentes |
| Suporte | `https://github.com/andrebadini/audita-acessibilidade-privacidade/issues` |
| Instruções para o revisor | `store-assets/TEST-INSTRUCTIONS.md`, incluindo a revisão guiada, o relatório curto com as constatações por item, o percurso de Tab com e sem áudio (voz local opcional) e exportações complementares |
| Imagens | Ícone, `promo-small.png` e as cinco capturas `screenshot-1` a `screenshot-5` |

A finalidade única inclui o relatório complementar de Tab: uma inspeção de acessibilidade independente, sem
imagens, com sequência estimada e acompanhamento de foco real. A prévia textual não deve ser anunciada como
fala literal de tecnologia assistiva ou como certificação de conformidade.

## Envio e acompanhamento

1. Abra o item existente quando houver um; evite criar uma duplicata. Se for o primeiro envio, crie o item e
   registre seu ID e URL reais após a criação.
2. Faça upload do ZIP verificado, preencha os campos, confira a política e as imagens e resolva as exigências
   que o console apresentar.
3. Envie para revisão e registre versão, digest, ID do item, data/hora, visibilidade e estado retornado.
4. Diferencie “enviado para revisão” de “publicado”. O resultado depende da análise da loja; confirme a
   disponibilidade da página pública antes de anunciar a publicação.
5. Nos próximos envios, use uma versão de manifesto maior que a versão já enviada/aceita pelo console.

## Envio pela API de publicação

O console da loja não aceita automação (o Chrome bloqueia scripts nas páginas da galeria). Para trocar o
pacote e pedir a publicação sem abrir o console, use `scripts/publish-webstore.mjs`, que fala com a API de
publicação da Chrome Web Store (V2). A API **não** altera descrição, capturas nem respostas de privacidade:
esses campos continuam no console.

Preparação, uma única vez:

1. No Google Cloud, projeto `audita-publicacao-loja`: Chrome Web Store API ativada, tela de consentimento
   OAuth do tipo “Externo” e um cliente OAuth do tipo “App para computador”.
2. `node scripts/publish-webstore.mjs setup` — pede o ID e o segredo do cliente e grava os dois no Chaveiro
   do macOS (serviço `audita-cws`). Nada disso entra no repositório.
3. `node scripts/publish-webstore.mjs login` — abre o navegador para autorizar com a conta dona do item e
   grava o token de renovação no Chaveiro.

Enquanto a tela de consentimento estiver em “Teste”, o Google expira o token de renovação em 7 dias e o
`login` precisa ser refeito a cada versão. Para evitar isso, publique o app OAuth (“Em produção”) em
Google Auth Platform → Público-alvo; para uso próprio não é preciso verificação, só aceitar o aviso de
“app não verificado” no login.

A cada versão, depois de `npm run build:release`:

- `node scripts/publish-webstore.mjs status` — versão publicada e versão em revisão;
- `node scripts/publish-webstore.mjs release` — envia `release/audita-acessibilidade-<versão>.zip` e pede a
  publicação (ou `upload` e `publish` separados, quando houver campos a ajustar no console entre um e outro).
