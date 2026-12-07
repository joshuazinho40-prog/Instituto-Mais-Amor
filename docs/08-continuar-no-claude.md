# Continuar o Instituto Mais Amor no Claude Code

Sincronização conferida em 7 de dezembro de 2026 contra a versão 55 do ChatGPT Sites. O código do GitHub já incluía essa versão e correções posteriores para a Hostinger. A sincronização preserva essas correções, concilia `main` com `hostinger-producao` e acrescenta as mídias públicas que antes dependiam do endereço antigo.

## Atualizar a pasta do computador

No Claude Code, abra a pasta `Instituto-Mais-Amor`. Peça para conferir `git status --short` antes de atualizar. Se houver alterações locais, preserve-as em um commit ou em uma branch antes de trocar de branch. Não use `git reset --hard`.

Com a pasta sem alterações pendentes:

```sh
git fetch origin
git switch main
git pull --ff-only origin main
npm ci
npm run dev
```

Abra `http://127.0.0.1:8765`. A prévia mostra Mais Amor News, Mais Amor Educa, Mais Amor em Ação, a ação publicada, as parcerias, as imagens e o vídeo. Os registros da prévia ficam em memória. Leia `CLAUDE.md` e `docs/especificacoes.md` ao iniciar uma conversa nova.

## O que foi incluído

- Código público e administrativo, formulários, CRM, agenda, regras e migrações.
- Catálogo editorial conferido contra as publicações do site.
- Três capas de projetos e a foto da ação em `referencias/editorial/objetos/project-covers/`.
- Vídeo original em três partes em `referencias/editorial/objetos/site-media/` e apresentação vertical em `dist/assets/`. A prévia e o gerador recompõem o original automaticamente e verificam sua integridade.
- Gerador de inventário para iniciar um banco novo com essas publicações e mídias.

Os tamanhos e SHA-256 são verificados ao carregar as mídias. `npm run test:editorial` verifica projetos, imagens e vídeos com a rede desabilitada no teste.

## Levar o conteúdo publicado para a Hostinger

Atualizar o GitHub atualiza o código. Os projetos editados pelo painel são registros de banco: um banco novo precisa receber esse conteúdo. Para uma instalação nova que deve manter as publicações atuais, prepare o inventário abaixo em uma pasta nova fora do repositório:

```sh
npm ci
npm run build
node hostinger/inventario-editorial.cjs ../mais-amor-publicado
node hostinger/import.cjs ../mais-amor-publicado/inventario.json ../mais-amor-publicado/objetos --conferir
```

Esse inventário inclui apenas publicações e cinco arquivos públicos. Pedidos recebidos, pessoas atendidas, contas da equipe, anexos privados e históricos começam vazios. Ele preserva exatamente as publicações existentes, inclusive textos usados em testes; revise esses textos pelo painel antes da divulgação do novo endereço.

Para importar, configure as variáveis e siga [Migração para a Hostinger](06-migracao-hostinger.md). O importador aceita somente um banco vazio compatível; ele não substitui um banco já preenchido. Para começar completamente vazio, use o [inventário inicial](07-checklist-instalacao-nova.md). Para preservar cadastros reais, use uma exportação privada completa em vez do inventário editorial.

No hPanel: branch `hostinger-producao`, Node.js 22.13 ou superior, build `npm run build`, saída `hostinger-dist` e entrada `server.cjs`. Banco, autenticação e armazenamento exigem as variáveis descritas no guia de migração. As credenciais ficam no ambiente de hospedagem.
