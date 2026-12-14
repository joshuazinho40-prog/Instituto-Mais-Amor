# Instituto Mais Amor

Código-fonte do portal institucional e da central administrativa do Instituto Mais Amor. Este repositório inclui a versão do site publicada em 2 de dezembro de 2026, com a nova foto de abertura, o vídeo sem faixas laterais, as páginas de projetos e ações, os formulários, o painel e as migrações do banco.

[Site publicado](https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site/)


## Versão oficial

A branch `main` é a versão oficial do site e fica igual ao que está publicado. A Hostinger publica sozinha a branch `design/visual-celular-producao` em istitutomaisamor.com. Quem trabalhar no código (Matheus, Claude, Muse ou ChatGPT/Codex) parte de `main` e, ao publicar, leva a mesma mudança para as duas branches.

Mudanças recentes:

- 14/12/2026: login da equipe (`/entrar`) pede o código de 6 números do app autenticador nas contas com verificação em duas etapas; só a senha não abre mais o painel (`hostinger/auth.cjs`).
- 14/12/2026: tela de nova senha pede o código do app autenticador e exige 12 caracteres ou mais.

## Onde está o código

| Pasta | Conteúdo |
| --- | --- |
| `dist/` | Páginas, estilos, JavaScript de interface, fontes e mídias públicas. |
| `worker/` | Rotas públicas e administrativas, autenticação, formulários e regras de negócio. |
| `drizzle/` | Migrações SQL que definem a estrutura do banco. |
| `scripts/` | Build, testes, prévia local e templates do painel. |

## Abrir no Claude Code

Abra a pasta do repositório na branch que deseja editar. O arquivo [CLAUDE.md](CLAUDE.md) registra o contexto e as regras do projeto. Execute `npm ci` e `npm run dev` para conferir os projetos, as ações e as parcerias do [catálogo público](referencias/editorial/catalogo.json) em `http://127.0.0.1:8765`. As mídias públicas estão incluídas no repositório; a prévia usa esses arquivos e mantém os registros de teste em memória. O [guia para continuar no Claude](docs/08-continuar-no-claude.md) explica como atualizar a pasta e levar o conteúdo publicado para uma instalação nova.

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

## Publicação na Hostinger

O [guia de migração para a Hostinger](docs/06-migracao-hostinger.md) é a referência para o banco, as contas, a importação dos dados e a publicação. A aplicação Node.js (`server.cjs`) serve o site público e o painel da equipe. O Supabase fornece PostgreSQL, autenticação e a pasta privada de arquivos.

No hPanel, implante a branch **`hostinger-producao`** com estas configurações:

| Campo | Valor |
| --- | --- |
| Node version | 22.x (22.13 ou superior) |
| Package manager | npm |
| Build command | `npm run build` |
| Output directory | `hostinger-dist` |
| Entry file | `server.cjs` |
| Environment variables | As variáveis listadas no [guia de migração](docs/06-migracao-hostinger.md#publicação) |

O servidor não inicia sem essas variáveis. Antes de publicar, confira os testes da Hostinger e a cópia dos dados:

```sh
npm ci
npm run test:hostinger
node hostinger/import.cjs /pasta-protegida/inventario.json /pasta-protegida/objetos --conferir
```

O site oficial anterior usa um **Cloudflare Worker** no ChatGPT Sites, compilado separadamente com `npm run build:sites`. Mantenha esse ambiente como recuperação até concluir a cópia final e transferir os links públicos.

## Dados protegidos

Este repositório é público. Cadastros reais, backups, anexos internos, senhas e chaves ficam fora do Git. O estatuto pode ser fornecido ao build privado, quando aplicável, em `private/documentos/estatuto-social-instituto-mais-amor.pdf`. O build público funciona sem esse arquivo.

## Documentação do projeto

- [Integração com o site existente](docs/01-integracao-site-existente.md)
- [Fluxo inicial de acolhimento e responsabilidades](docs/02-fluxo-acolhimento-v1.md)
- [Backlog técnico e critérios de aceite](docs/03-backlog-priorizado.md)
- [Migração para a Hostinger](docs/06-migracao-hostinger.md)
- [Manual da administração](ADMINISTRACAO.md)
- [Modelagem dos dados](MODELAGEM-DADOS.md)
