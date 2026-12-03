# Transferência do projeto

Guia para um novo titular assumir a manutenção e a publicação da Audita Acessibilidade. Ele lista os ativos, as
contas envolvidas e os passos técnicos. Formalidades administrativas e jurídicas da transferência ficam fora deste
documento e devem ser resolvidas antes dos passos que dependem delas.

## Inventário de ativos e contas

| Ativo | Situação hoje | O que acontece na transferência |
| --- | --- | --- |
| Repositório do código | GitHub `andrebadini/acessibilidade-digital`, público, licença MIT. Inclui issues, relato privado de vulnerabilidades (ativo), tags até `v1.1.63`, GitHub Releases e workflows de CI | Transferido para a organização do novo titular |
| Repositório da política de privacidade | GitHub `andrebadini/audita-acessibilidade-privacidade`, público. Os arquivos `index.html` e `privacidade.html` são cópias de `store-assets/privacy.html`. As issues dele são o canal de suporte declarado na política e na loja | Transferido ou substituído por uma página no domínio do novo titular |
| Endereço da política | `https://andrebadini.github.io/audita-acessibilidade-privacidade/` (GitHub Pages) | Muda: o GitHub não redireciona sites do Pages quando o repositório é transferido |
| Item na Chrome Web Store | ID `pehaoepmcnngopfknnmlbfdhcimfdccb`, nome “Audita Acessibilidade”, público | Transferido para a conta de desenvolvedor do novo titular; o ID se mantém |
| Conta de desenvolvedor da loja | Conta Google do titular atual; o ID do publicador está em `scripts/publish-webstore.mjs` | Não se transfere; o item muda de conta |
| Projeto do Google Cloud da API de publicação | Projeto `audita-publicacao-loja`, com a Chrome Web Store API, tela de consentimento OAuth e cliente OAuth “App para computador” | Não se transfere. O novo titular cria projeto e cliente OAuth próprios |
| Credenciais locais da API | No Chaveiro do macOS do titular atual, serviço `audita-cws` (`client_id`, `client_secret`, `refresh_token`) | Não se transferem. O titular atual revoga e apaga depois da transferência |
| Segredos da CI | Ambiente `chrome-web-store` do GitHub, segundo [CI e automação](CI.md) | O novo titular cadastra os seus |
| Canal de suporte | Issues do repositório da política (suporte e privacidade) e do repositório do código (bugs e sugestões) | O novo titular define o canal e atualiza a loja e a política |
| Ícones e imagens da loja | `assets/icons/` (inclui `icon-source.svg` e `icon-1024.png`), `store-assets/promo-small.svg`, `promo-small.png`, `promo-marquee.png` e as cinco capturas | Feitos pelo projeto; seguem com o repositório |

## Passos

### 1. Preparar as contas do novo titular

- **Conta Google institucional registrada como desenvolvedor da Chrome Web Store**, com verificação em duas
  etapas e verificação de identidade concluídas. Confira as condições de registro no
  [console de desenvolvedores](https://chrome.google.com/webstore/devconsole).
- **Organização no GitHub**, com pelo menos duas pessoas com papel de administração.
- Um canal de suporte e um canal do encarregado pelo tratamento de dados pessoais (LGPD), para publicar na nova
  política.

### 2. Transferir o repositório do código

1. O titular atual abre o repositório em **Settings**, vai à seção **Danger Zone** e escolhe **Transfer**.
2. Informa a organização de destino. Quem transfere precisa ter acesso de administração ao repositório e permissão
   para criar repositórios na organização, e ela não pode ter um repositório com o mesmo nome.
3. Confirma digitando o nome do repositório.

Issues, pull requests, wiki, estrelas e histórico vão junto. Os endereços antigos, na web e no Git, redirecionam
para o novo local, enquanto ninguém criar um repositório com o nome antigo. Atualize os clones locais com
`git remote set-url origin <novo endereço>`.

Depois, na nova organização, confira: relato privado de vulnerabilidades ativo (Settings → Code security), regras
de proteção do ramo `main`, permissões do GitHub Actions e se a CI roda.

### 3. Transferir ou recriar o repositório da política

Faça o mesmo com `audita-acessibilidade-privacidade`, ou publique a política em outro endereço do novo titular.
O endereço do GitHub Pages muda com a transferência e não é redirecionado. Veja o passo “Publicar a nova
política” abaixo.

### 4. Transferir o item da Chrome Web Store

O pedido é feito pelo formulário de transferência do suporte da loja, o One Stop Support:
<https://support.google.com/chrome_webstore/contact/one_stop_support>.

Pontos informados pela página de suporte da loja (confira no formulário na hora do pedido, porque podem mudar):

- a conta de destino precisa já estar registrada como desenvolvedora;
- o publicador atual confirma o pedido por e-mail;
- cada pedido aceita até 5 itens;
- a transferência pode levar até 7 dias;
- o ID do item é mantido, e quem já instalou continua recebendo as atualizações.

Alternativa: em vez de mover o item, compartilhar o publicador. A documentação atual da loja
([Publishers](https://developer.chrome.com/docs/webstore/group-publishers)) diz que qualquer publicador pode ter
membros, convidados em **Settings** do painel de desenvolvedor, com os papéis Viewer, Item Manager, Editor e Admin.
Só Admin gerencia membros. A página de suporte da loja também menciona o “group publisher” e informa que itens
movidos para um grupo não voltam para uma conta pessoal; confira essa regra antes de escolher esse caminho.

### 5. Recriar o acesso à API de publicação

1. O novo titular cria um projeto no Google Cloud, ativa a Chrome Web Store API, configura a tela de consentimento
   OAuth e cria um cliente OAuth do tipo “App para computador”. O roteiro está em
   [`store-assets/PUBLICACAO-LOJA.md`](../store-assets/PUBLICACAO-LOJA.md), seção “Envio pela API de publicação”.
2. Para envio local (só macOS): `node scripts/publish-webstore.mjs setup` e depois `login`, com a conta dona do item.
3. Para envio pela CI: cadastre os segredos no ambiente `chrome-web-store` do GitHub, conforme
   [CI e automação](CI.md).
4. O titular atual revoga o acesso do app antigo na conta Google dele, apaga os itens `audita-cws` do Chaveiro e
   pode excluir o projeto `audita-publicacao-loja`.

## Depois da transferência

### Publicar a nova política

1. Edite `docs/POLITICA-DE-PRIVACIDADE.md`: novo controlador, canal do encarregado (LGPD), novo canal de contato
   na seção 10, nova versão e nova data.
2. Gere `store-assets/privacy.html` com `node store-assets/render-privacy.mjs` e publique no endereço do novo
   titular.
3. Atualize `test/release-assets.test.js`, que hoje exige a versão da política e o endereço de contato antigo.
4. Troque o endereço da política no console da loja e em `store-assets/STORE-LISTING.md` e
   `store-assets/PUBLICACAO-LOJA.md`.

O passo a passo de publicação está em [Lançamento](LANCAMENTO.md#7-política-de-privacidade-se-mudou).

### Atualizar o código e os textos

- **URL de suporte** no console da loja e em `store-assets/PUBLICACAO-LOJA.md`.
- **`package.json`:** `author`, `repository`, `bugs` e `homepage`.
- **`LICENSE`:** a linha de copyright, só depois de formalizada a transferência. Mantenha o aviso da licença MIT e
  o parágrafo sobre o axe-core.
- **ID do publicador** em `scripts/publish-webstore.mjs`: troque o valor padrão de `PUBLISHER_ID` pelo da conta
  do novo titular, ou informe-o pela variável de ambiente `CWS_PUBLISHER_ID` (no envio pela CI, uma variável do
  ambiente `chrome-web-store`; veja [CI e automação](CI.md)). O nome antigo `AUDITA_CWS_PUBLISHER` continua aceito.
  O ID do item não muda com a transferência (`CWS_ITEM_ID`, só se for outro item).
- **Segredos da publicação pela CI** no ambiente `chrome-web-store`: `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET` e
  `CWS_REFRESH_TOKEN`.
- **Endereços do repositório antigo:** apesar do redirecionamento, troque-os onde fizer sentido. Para achar:
  `grep -rn "andrebadini" --exclude-dir=node_modules --exclude-dir=.git .`. Não reescreva `CHANGELOG.md` nem
  `docs/releases/`, que são registro histórico. Mantenha a seção “Autoria” do README, que credita o autor original.
- **Identidade neutra:** `scripts/verify-neutral-identity.mjs` recusa marcas, nomes e domínios de instituições no
  pacote e na documentação. Identificar a instituição na extensão é uma decisão de produto que exige mudar esse
  verificador e os textos da loja.

### Licenças e normas

- Mantenha `vendor/axe/LICENSE`, `vendor/axe/LICENSE-3RD-PARTY.txt` e os avisos no início de `vendor/axe/axe.js`.
  Veja [Avisos de terceiros](../AVISOS-DE-TERCEIROS.md).
- O texto da ABNT NBR 17225 não acompanha o projeto. O código guarda só números e títulos curtos dos itens, para
  referência. Quem for manter o catálogo precisa adquirir a norma da ABNT.

## Lista de verificação

| Item | Responsável | Feito |
| --- | --- | --- |
| Conta Google institucional registrada como desenvolvedora da loja | Novo titular | ☐ |
| Organização no GitHub com duas pessoas administradoras | Novo titular | ☐ |
| Repositório do código transferido | Titular atual | ☐ |
| Relato privado de vulnerabilidades, proteção do `main` e CI conferidos | Novo titular | ☐ |
| Repositório ou página da política transferido ou recriado | Ambos | ☐ |
| Pedido de transferência do item enviado pelo One Stop Support | Titular atual | ☐ |
| Transferência confirmada por e-mail pelo publicador atual | Titular atual | ☐ |
| Item visível na conta do novo titular, com o mesmo ID | Novo titular | ☐ |
| Projeto do Google Cloud e cliente OAuth próprios | Novo titular | ☐ |
| Segredos `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET` e `CWS_REFRESH_TOKEN` no ambiente `chrome-web-store` | Novo titular | ☐ |
| Acesso antigo revogado, Chaveiro limpo e projeto antigo excluído | Titular atual | ☐ |
| Nova política publicada, com controlador e canal do encarregado | Novo titular | ☐ |
| Endereço da política e URL de suporte trocados no console e em `store-assets/` | Novo titular | ☐ |
| `package.json` atualizado | Novo titular | ☐ |
| ID do publicador atualizado para o envio pela API | Novo titular | ☐ |
| Linha de copyright do `LICENSE` ajustada, depois da formalização | Novo titular | ☐ |
| Avisos de licença do axe-core preservados | Novo titular | ☐ |
| Norma ABNT NBR 17225 adquirida para manutenção do catálogo | Novo titular | ☐ |
| Primeira versão publicada pelo novo titular, seguindo [Lançamento](LANCAMENTO.md) | Novo titular | ☐ |
