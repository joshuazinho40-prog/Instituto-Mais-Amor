# Versão completa do Instituto Mais Amor — 11/12/2026

Esta branch reúne o código completo que corresponde aos arquivos públicos conferidos em https://istitutomaisamor.com/: visual azul claro, peças de quebra-cabeça em movimento, menu, páginas, painel, formulários, encaminhamentos, agenda, voluntariado, campanhas, imagens e vídeos existentes no repositório.

## Identificação e limites da conferência

- Branch de trabalho: sincronizacao/versao-completa-2026-12-11.
- Base visual do código: 752819596bffe4f6be5dbba279551230ab167c40, também encontrada nas branches design/visual-celular-producao e feature/ideias-site. A cópia final incorpora ec28da7be766c9abf23720fc3fe16bfd2ce398cf, que acrescenta a recuperação de senha já observada no site.
- A main e hostinger-producao estavam em 2c72a536f79062eb13b81695c7314f8d46b0ee18. A base escolhida já contém esses commits e as correções posteriores de painel e encaminhamentos.
- A página de login passou a exibir a recuperação de senha depois da primeira captura. A atualização ec28da7be766c9abf23720fc3fe16bfd2ce398cf foi incorporada em um commit posterior da sincronização, preservando o primeiro commit e as capturas anteriores. A branch fix/area-da-equipe-senha permanece no mesmo ponto.
- Nenhuma branch anterior foi movida, nenhum histórico foi reescrito e nenhuma publicação ou configuração do site foi alterada nesta sincronização.

A evidência da conferência está no [manifesto de respostas públicas](../../referencias/publicado-2026-12-11/manifesto.json). Foram conferidas 167 rotas: 161 responderam com HTTP 200 e seis com HTTP 404. Há 122 arquivos estáticos idênticos ao build após as substituições de domínio e texto que o adaptador Hostinger já realiza, além de 26 páginas HTML capturadas.

Oito imagens servidas pelo domínio diferem em bytes das imagens da base Git. As respostas exatas foram preservadas em referencias/publicado-2026-12-11/midias, com SHA-256 e Content-Type no manifesto, sem substituir os originais. O sitemap é uma resposta dinâmica gerada com o conteúdo do banco. Os cinco projetos não publicados e o endereço estático reservado do vídeo retornaram 404; esses resultados não foram tratados como arquivos perdidos.

O navegador confirmou o visual azul claro e as peças em movimento. O CNPJ no topo não apareceu no HTML nem na página observada; nenhum número foi acrescentado. A API de vídeo da Hostinger informou configurado=false durante a leitura, embora os vídeos já existentes estejam preservados no repositório. Isso é uma diferença de configuração/dados, não motivo para substituir os arquivos.

A origem exata do executável do servidor não pode ser provada somente por HTTP público: o código do painel e do backend está incluído na branch, mas a identidade do build da Hostinger ainda depende de confirmação pelo hPanel. Não houve login administrativo autenticado na Hostinger durante esta conferência. As funções foram verificadas pelos testes locais, inclusive os testes de integração com PostgreSQL.

## Abrir o sistema no outro LLM

Preserve alterações locais em uma branch ou commit antes de trocar de branch. Em uma cópia sem alterações pendentes:

~~~sh
git fetch origin
git switch --track origin/sincronizacao/versao-completa-2026-12-11
npm ci
npm run dev
~~~

Abra http://127.0.0.1:8765 e http://127.0.0.1:8765/admin. Essa prévia usa uma conta administrativa fictícia e um banco em memória; não pede a senha real e não contém os cadastros privados de produção. Leia CLAUDE.md e docs/especificacoes.md antes de editar.

A pasta dist sozinha não substitui o servidor, o banco e a autenticação. Os textos iniciais de content.json também não equivalem ao conteúdo editado pelo painel. Os HTMLs em referencias/publicado-2026-12-11/paginas registram o conteúdo público observado sem alterar a prévia ou a aplicação.

## D1 e R2 da origem antiga

O endereço https://instituto-mais-amor-inclusao.joshuazinho40.chatgpt.site continua na versão 55, commit 4eabaf6667576e2801abc3d473a43163c240aef1. Ele é uma origem diferente da Hostinger.

O levantamento desse D1 encontrou 38 tabelas e 209 registros. Veja [as contagens](d1-contagens.csv) e [os horários e o método da leitura](d1-contagens.json). As tabelas foram lidas por páginas em momentos distintos; essas contagens não são um dump consistente para restauração e não representam a contagem do banco atual da Hostinger.

Foram identificadas 11 referências de arquivos nas tabelas de mídia dessa origem: dez em projetos_capas e uma em site_media. O total real de objetos do R2 não foi apurado porque a conexão disponível não lista o bucket inteiro. Não foi declarada uma exportação completa do R2.

Siga o [procedimento de exportação e migração sem sobrescrita](exportacao-completa.md). Credenciais, respostas dos formulários, documentos restritos e backups completos ficam fora deste repositório público.

## Acesso e domínio secundário

O formulário publicado é https://istitutomaisamor.com/entrar. A recuperação de senha já estava disponível em https://istitutomaisamor.com/entrar/recuperar na conferência final. Informe nesse formulário o e-mail cadastrado; a nova senha deve ser criada pelo próprio titular no fluxo recebido por e-mail. Não foram enviadas solicitações de recuperação nem alteradas credenciais nesta sincronização.

A senha atual não pode ser lida pelo código nem pelo repositório. O projeto Supabase do Instituto não estava acessível pela conexão disponível nesta sessão; por isso, a configuração de contas e a entrega de e-mail não foram verificadas pelo painel do provedor. Os testes locais da recuperação foram executados com respostas simuladas, sem envio de e-mails reais.

Não foram encontradas referências ao domínio institutomaisamor.store nos arquivos desta base. A retirada desse domínio da hospedagem depende do vínculo real no hPanel. Não foi feita exclusão de domínio, DNS, site ou banco.
