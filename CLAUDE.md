# Instituto Mais Amor

Trabalhe como engenheiro de software do Instituto Mais Amor e responda em português do Brasil. Este é o projeto do Instituto Mais Amor. O Instituto Mais de Você tem outro repositório e outra base de dados.

## Comece pelo código e pelo conteúdo editorial

- Leia `docs/especificacoes.md` e `referencias/editorial/catalogo.json` antes de revisar textos, projetos, ações ou parcerias.
- Rode `npm ci`, depois `npm run dev`, e abra `http://127.0.0.1:8765/projetos.html` para ver a prévia com os projetos editados pelo Instituto. O painel local fica em `/admin`.
- As capas, a foto da ação e o vídeo original estão em `referencias/editorial/objetos/`, com tamanho e SHA-256 no catálogo. A prévia funciona sem buscar mídias no site antigo. O vídeo vertical de apresentação também está em `dist/assets/`.
- Consulte `docs/08-continuar-no-claude.md` para atualizar a cópia local e iniciar uma instalação com o conteúdo publicado. `main` é a versão oficial e fica igual ao que está no ar. A Hostinger publica sozinha a branch `design/visual-celular-producao` (istitutomaisamor.com); toda mudança publicada também vai para `main`. A branch `hostinger-producao` é antiga. Confira sempre os commits atuais antes de publicar.
- O catálogo editorial é a referência do que foi publicado pelo painel na data indicada no JSON. Em produção, os registros vêm do banco. `content.json` contém textos iniciais para uma instalação nova.
- Ao trabalhar em conteúdo, preserve a distinção entre atividades realizadas e planos do Instituto. Confirme informações novas antes de sugerir publicação.

## Preserve o funcionamento do painel

- Mantenha os formulários originais, a atribuição de responsáveis, os encaminhamentos, o histórico e as permissões.
- Use dados fictícios nos testes. Mantenha credenciais, cadastros e anexos restritos fora do Git. O repositório inclui somente a referência editorial pública.
- Rode `npm test` após mudanças. Na branch `hostinger-producao`, confira também `npm run test:hostinger` e `docs/06-migracao-hostinger.md` quando mudar a infraestrutura.
- Antes de publicar, confirme o destino. O comando `npm run build:sites` compila o Worker do ChatGPT Sites. O build padrão usa o servidor Node.js para a Hostinger e o Supabase.
