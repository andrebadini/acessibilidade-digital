<p align="center">
  <img src="store-assets/promo-marquee.png" alt="Audita Acessibilidade: auditoria de acessibilidade de páginas web no Chrome, conforme WCAG 2.2 e ABNT NBR 17225" width="100%">
</p>

# Audita Acessibilidade

<p>
  <a href="https://chromewebstore.google.com/detail/audita-acessibilidade/pehaoepmcnngopfknnmlbfdhcimfdccb"><img alt="Chrome Web Store" src="https://img.shields.io/chrome-web-store/v/pehaoepmcnngopfknnmlbfdhcimfdccb?label=Chrome%20Web%20Store&color=1a73e8"></a>
  <a href="LICENSE"><img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg"></a>
</p>

Audita Acessibilidade é uma extensão gratuita e de código aberto para o Google Chrome. Ela examina a página que
você escolher e aponta problemas de acessibilidade com base na **ABNT NBR 17225:2025** e na **WCAG 2.2**. Cada
resultado traz o item da norma, uma explicação em linguagem simples, como corrigir e a evidência. O que a máquina não
consegue concluir vira uma pergunta na revisão humana guiada. Todo o processamento acontece no seu computador: não há
servidor, conta nem telemetria.

## Para quem

- **Quem usa:** quem desenvolve, escreve conteúdo, testa, pesquisa, ensina ou fiscaliza páginas web.
- **Quem avalia:** quem precisa registrar a situação de uma página em relação à norma, com evidências e texto para
  citação.
- **Quem mantém:** a equipe que cuida do código e da publicação. Veja o [índice da documentação](docs/README.md).

## Principais recursos

- Três alvos: a página atual, **Outra URL** ou um **Lote de páginas** (2 a 20 URLs, com relatório consolidado).
- Três modos de evidência: **Evidência completa**, **Somente elementos** ou **Sem imagens**.
- Sinais numerados sobre os elementos da página, mapa do teclado e mapa de leitura.
- Revisão humana guiada, com perguntas simples (Sim, Não, Não consegui verificar, Não existe nesta página).
- Constatações por item da ABNT, com texto pronto para citação, e matriz dos 146 itens da norma.
- Conferência da leitura por Tab, com ou sem áudio (só vozes instaladas no computador).
- Simulações de leitura, acromatopsia e uso somente por teclado.
- A exportação gera HTML, PDF, CSV e JSON-LD/EARL, além de um TXT com os textos para citação.

## Instalação

**Pela Chrome Web Store (recomendado).** Instale em
[Audita Acessibilidade na Chrome Web Store](https://chromewebstore.google.com/detail/audita-acessibilidade/pehaoepmcnngopfknnmlbfdhcimfdccb).
As atualizações chegam sozinhas. Requer Chrome 116 ou mais recente.

**Pelo pacote, em modo desenvolvedor.**

1. Baixe `audita-acessibilidade-<versão>.zip` da pasta [`release/`](release/) deste repositório e descompacte-o numa
   pasta permanente.
2. Abra `chrome://extensions` e ative o **Modo do desenvolvedor**.
3. Escolha **Carregar sem compactação** e selecione a pasta que contém o `manifest.json`.

Para usar o código-fonte direto, clone o repositório e carregue a pasta clonada da mesma forma. Não há etapa de
build. O atalho `Alt+Shift+A` (`Control+Shift+A` no macOS) abre o painel.

## Uso rápido

1. Abra a página que deseja examinar e clique no ícone da extensão. O painel lateral se abre.
2. Escolha o modo de evidência. Se escolher um modo com imagens, oculte antes os dados pessoais visíveis.
3. Clique em **Auditar a página atual**. Abrir o painel não inicia nada: esse botão é a confirmação explícita. A
   inspeção acontece na própria página e somente para leitura: a extensão não cria aba, não navega, não rola e não
   move o foco.
4. Veja o resumo no painel. Use **Mostrar sinais na página** para localizar cada elemento.
5. Use **Abrir relatório completo** para a revisão guiada e para baixar os arquivos.

O passo a passo completo está em [Instalar e usar](docs/COMO-USAR.md).

## Documentação

| Documento | Para quem | Conteúdo |
| --- | --- | --- |
| [Instalar e usar](docs/COMO-USAR.md) | Quem usa | Instalação, auditoria, revisão guiada, leitura por Tab e exportação |
| [Entender o resultado](docs/ENTENDER-O-RESULTADO.md) | Quem usa e quem avalia | O que cada resultado e cada arquivo significam, limites |
| [Política de Privacidade](docs/POLITICA-DE-PRIVACIDADE.md) | Todos | Dados tratados, retenção e permissões |
| [Arquitetura](docs/ARQUITETURA.md) | Quem mantém | Componentes, fluxo de dados, permissões, segurança e invariantes |
| [Desenvolvimento](docs/DESENVOLVIMENTO.md) | Quem mantém | Ambiente, testes, regras, axe-core, norma e convenções |
| [Lançamento de versão](docs/LANCAMENTO.md) | Quem publica | Como preparar, empacotar e publicar uma versão |
| [Transferência do projeto](docs/TRANSFERENCIA.md) | Quem administra | Ativos, contas e passos para um novo titular |
| [Avisos de terceiros](AVISOS-DE-TERCEIROS.md) | Todos | axe-core e normas referenciadas |
| [Histórico de versões](CHANGELOG.md) | Todos | Mudanças de cada versão; detalhes em [`docs/releases/`](docs/releases/) |

O [índice completo](docs/README.md) organiza tudo por público.

## Privacidade em resumo

- A auditoria roda no Chrome do seu computador. O conteúdo coletado não é enviado a nenhum servidor.
- As auditorias ficam no armazenamento local do navegador por até 30 dias desde o primeiro registro. Você pode
  excluí-las antes.
- Nos modos com imagens, o que estiver visível na página entra nas capturas e nos relatórios baixados.
- As permissões e o motivo de cada uma estão em [Arquitetura](docs/ARQUITETURA.md#permissões). A política completa
  está em [Política de Privacidade](docs/POLITICA-DE-PRIVACIDADE.md).

A ferramenta é independente e não tem vínculo institucional. O relatório apoia a análise técnica, mas não é
certificação nem laudo oficial.

## Licença e componentes de terceiros

O código é distribuído sob a [licença MIT](LICENSE). O axe-core 4.13.0, incluído em [`vendor/axe/`](vendor/axe/), é
da Deque Systems e distribuído sob a [Mozilla Public License 2.0](vendor/axe/LICENSE). A ABNT NBR 17225 é norma da
Associação Brasileira de Normas Técnicas: o projeto cita números e títulos curtos dos itens, mas não reproduz o texto
da norma. Detalhes em [Avisos de terceiros](AVISOS-DE-TERCEIROS.md).

Para contribuir, leia o [guia de contribuição](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md).
Vulnerabilidades seguem a [política de segurança](SECURITY.md).

## Autoria

Criado por André Badini.

## Estrutura de pastas

```text
.
├── manifest.json        Manifesto MV3 (versão, permissões, CSP)
├── src/
│   ├── background/      Service worker: orquestra auditoria, CDP, capturas, retenção e exportação
│   ├── browser/         Funções que agem na aba: CDP, axe, capturas, mapas, PDF, downloads
│   ├── collector/       Coleta injetada na página auditada
│   ├── core/            Regras, catálogo ABNT/WCAG, privacidade, modelo e relatórios
│   ├── panel/           Painel lateral
│   ├── review/          Relatório completo e revisão guiada
│   ├── export/          Página que gera e baixa os arquivos
│   ├── reader/          Conferência da leitura por Tab
│   ├── personas/        Simulações injetadas na página
│   ├── storage/         IndexedDB e retenção
│   └── ui/              Tokens visuais e diálogo de exclusão
├── vendor/axe/          axe-core 4.13.0 e suas licenças (MPL-2.0)
├── assets/icons/        Ícones da extensão
├── test/                Testes (node:test), inclusive E2E em Chrome real (test/e2e/)
├── fixtures/            Páginas e auditorias de exemplo
├── scripts/             Build, verificação, vendor do axe, QA visual e envio à loja
├── store-assets/        Textos, imagens e capturas da Chrome Web Store; fonte da política em HTML
├── release/             Pacote ZIP da versão atual
├── docs/                Guias, arquitetura, notas de versão e histórico
└── .github/             CI, modelos de issue e de pull request
```
