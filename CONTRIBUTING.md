# Como contribuir

Obrigado por querer melhorar a Audita Acessibilidade. Este guia explica como relatar problemas, propor mudanças e
preparar um pull request. Ao participar, você concorda com o [código de conduta](CODE_OF_CONDUCT.md).

## Relatar um problema

O canal de contato com quem mantém o projeto são as
[issues do repositório](https://github.com/andrebadini/acessibilidade-digital/issues). Antes de abrir uma, procure
se o assunto já existe. Use o modelo adequado:

- **Bug:** algo não funciona como deveria no painel, na auditoria ou nos relatórios.
- **Falso positivo ou falso negativo:** a extensão apontou uma falha que não existe, ou deixou de apontar uma que
  existe. Informe o item da ABNT NBR 17225 ou o critério WCAG, o trecho HTML mínimo que reproduz o caso e o que você
  esperava.
- **Sugestão:** uma regra nova, um texto mais claro ou um recurso.

Não inclua dados pessoais, capturas de sistemas internos nem URLs privadas. Vulnerabilidades seguem a
[política de segurança](SECURITY.md), nunca uma issue pública.

## Preparar o ambiente

```sh
git clone https://github.com/andrebadini/acessibilidade-digital.git
cd acessibilidade-digital
npm ci
```

Para usar a versão local, abra `chrome://extensions`, ative o **Modo do desenvolvedor** e escolha
**Carregar sem compactação** apontando para a pasta do repositório. Depois de editar o código, clique em recarregar
na página de extensões.

Requisitos, testes de ponta a ponta e roteiros de QA estão em [Desenvolvimento](docs/DESENVOLVIMENTO.md). A
estrutura do código está em [Arquitetura](docs/ARQUITETURA.md).

## Testes

O projeto usa o executor nativo do Node (`node:test`), sem etapa de build.

```sh
node --test test/core/*.test.js            # testes da área que você mudou
npm test -- --somente-logicos             # todos os testes lógicos (o mesmo plano da CI)
AUDITA_VERIFY_SKIP_TESTS=1 npm run verify  # manifesto, CSP, axe empacotado, catálogo e identidade neutra
```

Os testes de ponta a ponta (`test/e2e/`) usam o Chrome for Testing 152.0.7977.64: defina `AUDITA_E2E_CHROME` com o
caminho do executável e rode o arquivo afetado ou `npm test` (suíte completa).

Toda mudança de comportamento vem com teste. Uma correção de falso positivo, por exemplo, acrescenta a página ou o
trecho que o reproduz em `fixtures/` ou no teste da regra.

## Princípios

- **Português do Brasil** na interface, nos relatórios e na documentação, em linguagem simples.
- **Nada sai do dispositivo.** Não adicione chamadas de rede, telemetria, fontes ou scripts remotos.
- **Sem dependências novas** e sem etapa de build.
- **Sem código inline nas páginas da extensão:** nada de `<script>` ou `<style>` inline, atributo `style=""` ou
  `innerHTML`.
- **Acessibilidade AA** em toda tela do produto, nos temas claro e escuro.
- **Honestidade normativa.** Uma regra só reprova o que consegue observar; o que depende de julgamento vai para a
  revisão humana. Cite o item da ABNT NBR 17225 e o critério WCAG correspondentes.
- **Identidade neutra.** Não use marcas, nomes ou domínios de instituições (`scripts/verify-neutral-identity.mjs`
  confere).
- Não altere `vendor/axe/` à mão: ele é gerado por `scripts/vendor-axe.mjs` e conferido por hash.

## Pull requests

1. Crie um ramo a partir de `main` (`git switch -c fix/descricao-curta`).
2. Faça commits pequenos, com mensagens claras em português.
3. Rode os testes afetados e `AUDITA_VERIFY_SKIP_TESTS=1 npm run verify`.
4. Abra o pull request preenchendo o modelo: o que mudou, por quê e como você testou.
5. Mudanças visuais trazem uma captura de antes e depois.
6. Se a mudança altera um rótulo ou um comportamento descrito na documentação, atualize o guia correspondente em
   `docs/`.

Não é preciso trocar a versão nem gerar o pacote: isso é feito por quem mantém o projeto ao preparar uma versão
([Lançamento](docs/LANCAMENTO.md)).

## Licença

Ao contribuir, você concorda que sua contribuição seja distribuída sob a [licença MIT](LICENSE) do projeto.
