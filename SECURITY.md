# Política de segurança

## Versões com suporte

Recebe correções de segurança somente a versão mais recente: a publicada na
[Chrome Web Store](https://chromewebstore.google.com/detail/audita-acessibilidade/pehaoepmcnngopfknnmlbfdhcimfdccb)
e o pacote da pasta [`release/`](release/) do ramo `main`.

## Como relatar uma vulnerabilidade

**Não abra uma issue pública.** Use o relato privado de vulnerabilidades do GitHub, na aba **Security** do
repositório:
[Report a vulnerability](https://github.com/andrebadini/acessibilidade-digital/security/advisories/new).

Inclua, sempre que possível:

- a versão da extensão e do Chrome;
- os passos para reproduzir, com uma página de teste mínima (sem dados reais de terceiros);
- o impacto esperado (por exemplo, execução de script no relatório exportado, vazamento de conteúdo auditado ou
  abuso das permissões a partir de uma página auditada).

Quem mantém o projeto confirma o recebimento pelo próprio relato e informa sobre a correção. Aguarde a publicação
da versão corrigida antes de divulgar os detalhes.

## Escopo

São especialmente relevantes:

- conteúdo da página auditada que consiga executar código no painel, no relatório aberto ou nos arquivos
  exportados;
- qualquer envio de dados para fora do dispositivo;
- capturas ou dados retidos além do prazo de 30 dias ou depois da exclusão;
- uso indevido das permissões `debugger`, `scripting` ou `tabs`.

O modelo de segurança da extensão está descrito em [Arquitetura](docs/ARQUITETURA.md#modelo-de-segurança). A
extensão não tem servidor próprio; problemas de sites de terceiros auditados estão fora do escopo.
