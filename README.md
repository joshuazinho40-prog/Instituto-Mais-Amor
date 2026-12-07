# Instituto Mais Amor

Código-fonte do portal institucional e da central administrativa do Instituto Mais Amor. Este repositório inclui a versão do site publicada em 2 de dezembro de 2026, com a nova foto de abertura, o vídeo sem faixas laterais, as páginas de projetos e ações, os formulários, o painel e as migrações do banco.

[Site publicado](https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site/)

## Onde está o código

| Pasta | Conteúdo |
| --- | --- |
| `dist/` | Páginas, estilos, JavaScript de interface, fontes e mídias públicas. |
| `worker/` | Rotas públicas e administrativas, autenticação, formulários e regras de negócio. |
| `drizzle/` | Migrações SQL que definem a estrutura do banco. |
| `scripts/` | Build, testes, prévia local e templates do painel. |

## Abrir no Claude Code

Abra a pasta do repositório na branch que deseja editar. O arquivo [CLAUDE.md](CLAUDE.md) registra o contexto e as regras do projeto. Execute `npm run dev` para conferir os projetos, as ações e as parcerias do [catálogo público](referencias/editorial/catalogo.json) em `http://127.0.0.1:8765`. A prévia busca as mídias referenciadas no site e mantém os registros de teste em memória.

## Executar localmente

Use Node.js 22.13 ou mais recente. Instale Python 3 para a verificação estrutural.

```sh
npm ci
npm run build
npm test
npm run check
npm run dev
```

A prévia usa SQLite em memória e uma conta fictícia em `http://127.0.0.1:8765`. É apenas para testes locais. O comando `npm run build:sites` gera `dist/server/index.js`. Por padrão, o administrador fica desabilitado no build público. No ambiente original do Sites, configure `IMA_ADMIN_EMAIL` durante o build e use o gateway que verifica a identidade da conta. Preserve esse valor e o documento interno fora do repositório.

## Migração para a Hostinger

A [prévia de implantação na Hostinger](docs/04-previa-hostinger.md) tem um servidor Node.js próprio e configurações para um endereço temporário.

Para a prévia no hPanel, selecione a branch **`hostinger-teste`**. Nessa branch, `npm run build` prepara a prévia Node.js. O site oficial usa um **Cloudflare Worker** no ChatGPT Sites, compilado separadamente com `npm run build:sites`.

| Componente | O que a migração precisa tratar |
| --- | --- |
| Formulários, painel, projetos e ações | Adaptar as rotas do Worker ao novo ambiente ou mantê-las no serviço atual com uma integração explícita. Servir `dist/` como HTML estático não ativa as APIs. |
| Banco D1 | Migrar a estrutura e os registros por um canal privado. O Git contém somente o esquema e os dados de inicialização do código. |
| Arquivos do R2 | Transferir os arquivos enviados pela equipe por um canal privado e conferir as referências. O repositório inclui as mídias públicas que acompanham o código. |
| Login da equipe | Integrar autenticação confiável no novo ambiente e testar as permissões. O Worker atual recebe cabeçalhos do gateway do Sites. A aplicação migrada deve rejeitar cabeçalhos de identidade fornecidos pelo visitante. |

Teste o recebimento de formulários, o acesso de cada função, as permissões de arquivos, a leitura do histórico e as páginas de projetos e ações antes de mudar o domínio de produção. Se o novo banco for Supabase, revise as migrações SQLite/D1 para PostgreSQL e valide a autorização antes de importar registros.

## Dados protegidos

Este repositório é público. Cadastros reais, backups, anexos internos, senhas e chaves ficam fora do Git. O estatuto pode ser fornecido ao build privado, quando aplicável, em `private/documentos/estatuto-social-instituto-mais-amor.pdf`. O build público funciona sem esse arquivo.

## Documentação do projeto

- [Integração com o site existente](docs/01-integracao-site-existente.md)
- [Fluxo inicial de acolhimento e responsabilidades](docs/02-fluxo-acolhimento-v1.md)
- [Backlog técnico e critérios de aceite](docs/03-backlog-priorizado.md)
- [Manual da administração](ADMINISTRACAO.md)
- [Modelagem dos dados](MODELAGEM-DADOS.md)
