# Instituto Mais Amor — contexto para o Claude

Portal institucional + central administrativa. Idioma do projeto e das respostas: **português do Brasil**.

## Arquitetura
- `dist/`: páginas HTML, CSS e JS de interface (sem framework) e mídias públicas.
- `worker/`: rotas públicas e administrativas (Cloudflare Worker). `worker/index.js` é a entrada; os módulos são embutidos por `scripts/build-worker.mjs`.
- `drizzle/`: migrações SQL (SQLite/D1). Crie sempre uma nova migração numerada; não altere as antigas.
- `scripts/`: build, prévia local e testes (`test-*.mjs`).
- Banco: D1 (`DB`); arquivos: R2 (`BUCKET`) — ver `.openai/hosting.json`.

## Comandos (Node >= 22.13, Python 3)
```sh
npm run build   # gera dist/server/index.js
npm test        # build de teste + todos os testes
npm run check   # checagem de sintaxe e estrutura
npm run dev     # prévia em http://127.0.0.1:8765 (SQLite em memória, conta fictícia)
```

## Regras
- Repositório público: nada de segredos, dados pessoais, backups ou `private/` no Git.
- SQL sempre parametrizado; rotas admin exigem autenticação verificada no servidor e mesma origem.
- Não inventar contatos, números ou conteúdo institucional.
- Migração em andamento para a Hostinger (ver README). Deploy só com confirmação do usuário.

## Agente
Use o subagente `fullstack` (`.claude/agents/fullstack.md`) para tarefas de desenvolvimento.
