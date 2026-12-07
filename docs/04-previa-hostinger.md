# Prévia do Instituto Mais Amor na Hostinger

> **Documento histórico.** A prévia sem variáveis de ambiente foi substituída pela aplicação completa. Para implantar, siga o [guia de migração para a Hostinger](06-migracao-hostinger.md).

No hPanel, abra **Sites → Adicionar site → Aplicação Web Node.js** e escolha **Continuar com domínio temporário**. Conecte o repositório **joshuazinho40-prog/Instituto-Mais-Amor** e selecione a branch **hostinger-teste**.

| Campo | Valor |
| --- | --- |
| Framework preset | Other |
| Node version | 22.x (22.13 ou superior) |
| Root directory | ./ |
| Package manager | npm |
| Build command | npm run build |
| Output directory | hostinger-dist |
| Entry file | server.cjs |
| Environment variables | Em branco |

O ponto de entrada existe na raiz e na pasta de saída. O servidor usa a porta fornecida pelo ambiente e usa a porta 3000 como padrão.

A prévia serve as páginas e as mídias públicas empacotadas no repositório. As páginas dinâmicas e as consultas públicas de projetos, ações, impacto e mídias leem o site oficial. Ao abrir um formulário ou o painel, o navegador é direcionado à página oficial do Instituto. Assim, a equipe continua consultando e registrando informações pelo ambiente atual enquanto testa a hospedagem. A prévia sinaliza o ambiente de teste e pede aos buscadores que não a indexem.

Depois de implantar, abra o endereço temporário e verifique a página inicial, o vídeo, Projetos, Impacto e o destino do botão de acolhimento. Em caso de erro, consulte **Implantações → Logs do build** no hPanel.

Para testar localmente:

```sh
npm ci
npm run test:hostinger
npm start
```

Para usar o domínio definitivo com funcionamento independente, a etapa seguinte é migrar os dados por um canal privado, configurar o armazenamento e o login da equipe e validar o fluxo de ponta a ponta. Mantenha credenciais e dados reais fora do GitHub.
