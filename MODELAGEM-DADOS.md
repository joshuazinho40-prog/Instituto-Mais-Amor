# Modelo relacional do Instituto Mais Amor

O modelo separa o cadastro original, a pessoa identificada pela equipe, o pedido, o encaminhamento e a realização do apoio. Uma pessoa pode enviar vários formulários. Um formulário pode permanecer na Caixa de entrada ou originar um ou mais pedidos. Uma realização descreve uma entrega ou atividade registrada, com sua data e quantidade.

A migração para PostgreSQL mantém os identificadores e as referências da origem. Duas relações novas, `cadastro_opcoes` e `projeto_objetivos`, passam a fornecer as opções filtráveis do formulário e os objetivos ordenados dos projetos. O banco preenche essas relações ao importar registros e ao receber alterações. O formulário original conserva suas respostas e é protegido pelo gatilho de imutabilidade.

## Diagramas e cardinalidades

`||` representa exatamente um, `o|` representa zero ou um e `o{` representa zero ou muitos. Uma associação N:N aparece como duas relações de 1:N ligadas por uma tabela de vínculo.

### Da pessoa ao pedido

```mermaid
erDiagram
    crm_pessoas ||--o{ crm_cadastro_pessoas : "identifica"
    cadastros ||--o| crm_cadastro_pessoas : "pode ser conciliado"
    crm_pessoas ||--o{ crm_pessoa_contatos : "tem"
    cadastros ||--o{ op_apoios : "origina"
```

Cada formulário é conciliado com no máximo uma pessoa. A equipe confirma a identidade, pois nomes e telefones podem se repetir. A regra de unicidade parcial em `op_apoios` permite no máximo um acompanhamento geral por cadastro. Um cadastro de acolhimento pode originar pedidos de diferentes apoios.

### Do pedido ao apoio

```mermaid
erDiagram
    op_apoios ||--o| crm_apoio_detalhes : "recebe classificação"
    crm_servicos ||--o{ crm_apoio_detalhes : "classifica"
    op_apoios ||--o{ crm_encaminhamentos : "gera"
    crm_unidades ||--o{ crm_encaminhamentos : "recebe"
```

Uma unidade recebe vários encaminhamentos. Um pedido guarda todos os encaminhamentos anteriores e admite até um em situação `aguardando` ou `aceito`. A realização aponta para o pedido e para o serviço realizado. Quando também está na agenda, `crm_realizacoes.agenda_id` é opcional e único, permitindo associar o mesmo evento uma única vez.

### Equipe, serviços e disponibilidade

```mermaid
erDiagram
    op_profissionais ||--o{ crm_profissional_servicos : "atua"
    crm_servicos ||--o{ crm_profissional_servicos : "tem equipe"
    op_profissionais ||--o{ crm_disponibilidades : "declara faixa"
    crm_servicos ||--o{ crm_unidade_servicos : "consta no catálogo"
    crm_unidades ||--o{ crm_unidade_servicos : "informa"
```

Disponibilidade é um conjunto de faixas semanais do profissional. A atuação num serviço é outro conjunto, registrado separadamente. Estar vinculado a um serviço, atuar em uma unidade e ter horários informados são fatos que auxiliam a equipe na avaliação do encaminhamento.

### Conteúdo e respostas estruturadas

| Relação | Cardinalidade | Regra |
| --- | --- | --- |
| Cadastro e opções | 1:0..N | A mesma opção de um campo aparece uma vez por cadastro. A ficha original mantém a resposta recebida. |
| Projeto e objetivos | 1:0..N | Cada posição pertence a um projeto. A posição conserva a ordem publicada. |
| Projeto e ações | 0..1:0..N | Uma ação pode ser publicada com vínculo a um projeto ou como ação avulsa. |
| Ação e imagens | N:N | `acoes_fotos` guarda a descrição, a legenda e a ordem da imagem dentro da ação. |
| Cadastro e voluntário | 1:0..1 | Um cadastro pode subsidiar uma ficha de voluntário. O CPF cifrado, quando coletado, fica em tabela própria. |
| Agenda e voluntários | N:N | `op_agenda_voluntarios` registra a participação por ocorrência. |

## Dicionário de chaves

**PK** identifica uma linha. **FK** exige uma referência válida. **UK** indica unicidade adicional. Em FKs, `?` marca uma referência opcional. As referências abaixo indicam restrições do banco. Vínculos por convenção são identificados como tais.

### Pessoas, pedidos e equipe

| Tabela | PK | FKs e regras adicionais |
| --- | --- | --- |
| `cadastros` | `id` | Protocolo, versão do formulário e ficha original protegida. |
| `cadastro_opcoes` | `(cadastro_id, campo, codigo)` | `cadastro_id → cadastros.id`. PostgreSQL. |
| `crm_pessoas` | `id` | Identidade conciliada pela equipe. |
| `crm_pessoa_contatos` | `(pessoa_id, tipo, valor)` | `pessoa_id → crm_pessoas.id`. Um telefone pode aparecer para pessoas diferentes. |
| `crm_cadastro_pessoas` | `cadastro_id` | `cadastro_id → cadastros.id`, `pessoa_id → crm_pessoas.id`. |
| `op_apoios` | `id` | `cadastro_id → cadastros.id`, `profissional_id? → op_profissionais.id`, `projeto_id? → projetos_gestao.id`, `projeto_publico_id? → projetos_publicos.id`. UK parcial de `cadastro_id` para acompanhamento geral. |
| `crm_apoio_detalhes` | `apoio_id` | `apoio_id → op_apoios.id`, `servico_id → crm_servicos.id`. |
| `crm_servicos` | `id` | UK de nome sem distinção de maiúsculas e minúsculas. |
| `crm_unidades` | `id` | Unidade interna ou local cadastrado como destino. |
| `op_profissionais` | `id` | Membro da equipe ou responsável usado pela agenda. |
| `crm_profissional_servicos` | `(profissional_id, servico_id)` | `profissional_id → op_profissionais.id`, `servico_id → crm_servicos.id`. |
| `crm_unidade_servicos` | `(unidade_id, servico_id)` | `unidade_id → crm_unidades.id`, `servico_id → crm_servicos.id`. |
| `crm_disponibilidades` | `id` | `profissional_id → op_profissionais.id`. UK de profissional, dia da semana, início e fim. |
| `crm_encaminhamentos` | `id` | `apoio_id → op_apoios.id`, `unidade_id → crm_unidades.id`, `profissional_id? → op_profissionais.id`. UK parcial de `apoio_id` para encaminhamentos ativos. |
| `crm_realizacoes` | `id` | `apoio_id → op_apoios.id`, `servico_id → crm_servicos.id`, `profissional_id? → op_profissionais.id`, `unidade_id? → crm_unidades.id`, `agenda_id? → op_agenda.id`. UK de `agenda_id` quando informado. |
| `crm_tarefas` | `id` | `apoio_id → op_apoios.id`, `responsavel_id? → op_profissionais.id`. |
| `crm_movimentos` | `id` | `apoio_id → op_apoios.id`. `ator` registra o identificador histórico da conta. |
| `equipe_acessos` | `profissional_id` | `profissional_id → op_profissionais.id`. UKs parciais de e-mail e conta entre acessos ativos. |
| `op_voluntarios` | `id` | `cadastro_id → cadastros.id` e UK de `cadastro_id`. FKs opcionais para profissional e projetos interno e público. |
| `voluntario_documentos` | `voluntario_id` | `voluntario_id → op_voluntarios.id`. CPF cifrado e sufixo para identificação no painel. |
| `op_calendario` | `id` | Compromissos, eventos e fatos do calendário. |
| `op_agenda` | `id` | FKs obrigatórias para cadastro e profissional. Opcionais para apoio e projetos interno e público. |
| `op_agenda_voluntarios` | `(agenda_id, voluntario_id)` | `agenda_id → op_agenda.id`, `voluntario_id → op_voluntarios.id`. |

### Site, impacto e histórico

| Tabela | PK | FKs e regras adicionais |
| --- | --- | --- |
| `projetos_gestao` | `id` | Acompanhamento interno do projeto. |
| `projetos_publicos` | `id` | Catálogo com revisão, estado de publicação e conteúdo. |
| `projeto_objetivos` | `(projeto_id, posicao)` | `projeto_id → projetos_publicos.id`, posição maior que zero. PostgreSQL. |
| `projetos_capas` | `caminho` | Metadados do arquivo no armazenamento. |
| `acoes` | `id` | `projeto_publico_id? → projetos_publicos.id`. |
| `acoes_fotos` | `(acao_id, caminho)` | `acao_id → acoes.id`, `caminho → projetos_capas.caminho`. |
| `impacto_parcerias` | `id` | `logo? → projetos_capas.caminho`. UK de `chave`. |
| `impacto_publicacoes` | `periodo` | Resumo histórico mensal. |
| `registros_operacionais` | `id` | `cadastro_id` é um vínculo por convenção validado pela aplicação. |
| `anexos` | `id` | Metadados de documentos protegidos. |
| `site_media` | `id` | Metadados da mídia publicada. |
| `configuracao_site` | `id` | Configurações de contato. |
| `site_configuracoes` | `chave` | Marcadores e referências de configuração. |
| `auditoria` | `id` | `registro_id` pode identificar diferentes entidades. `ator` preserva a identidade histórica. |
| `limites` | `chave` | Contagem temporária de envios por janela de tempo. |
| `op_familias` | `id` | Legado preservado para importação. Tem FKs de entrada oriundas de `op_apoios`, `op_agenda` e `crm_realizacoes`. |
| `crm_familia_membros` | `(familia_id, pessoa_id)` | Legado com FKs para `op_familias.id` e `crm_pessoas.id`. O fluxo atual é centrado na pessoa. |

## Aplicação da normalização

As formas normais são avaliadas relação por relação. Chaves e regras de negócio determinam as dependências relevantes. O modelo operacional usa fatos separados onde isso melhora a integridade. A compatibilidade da migração mantém campos de origem com histórico ou formato próprio.

| Forma | Critério | Aplicação no Instituto |
| --- | --- | --- |
| **1FN** | Uma célula contém um valor do domínio. Grupos repetidos passam a linhas. | `crm_pessoa_contatos` guarda um contato por linha. `cadastro_opcoes` guarda um código por campo e cadastro, e `projeto_objetivos` guarda um texto por posição do projeto. |
| **2FN** | Atributos não-chave dependem da chave candidata inteira. | Em `projeto_objetivos`, `(projeto_id, posicao) → texto`. O título depende apenas do projeto e fica em `projetos_publicos`. |
| **3FN** | Em cada dependência funcional não trivial, o determinante é superchave ou o atributo determinado faz parte de uma chave candidata. | `crm_apoio_detalhes` referencia o serviço pelo ID. Nome e unidade ficam no catálogo, evitando uma cadeia como `apoio_id → servico_id → nome_servico` dentro da ficha do pedido. |
| **BCNF** | Todo determinante de dependência funcional não trivial é superchave. | Em `crm_cadastro_pessoas`, `cadastro_id → pessoa_id, criado_em, atualizado_em`. Um nome ou telefone compartilhado não é determinante de pessoa. |
| **4FN** | Uma dependência multivalorada não trivial exige que seu determinante seja uma superchave. | Serviços de um profissional e suas faixas são relações independentes. Separá-las evita seis combinações redundantes ao cadastrar três serviços e dois horários. |
| **5FN** | As dependências de junção não triviais decorrem das chaves candidatas. | As tabelas binárias de catálogo guardam fatos independentes. Se houver uma habilitação específica para a tripla profissional, unidade e serviço, ela exige vínculo explícito. Juntar os catálogos pode inventar uma autorização. |
| **6FN** | A relação é irredutível, sem dependência de junção não trivial. | `crm_profissional_servicos` e `crm_unidade_servicos` guardam apenas o fato binário. Projetar a lista de profissionais e a lista de serviços perderia os pares e recombinaria fatos inexistentes. `projeto_objetivos` guarda um fato por chave composta. |

**Exemplo de decomposição sem perda.** Em uma tabela hipotética `(projeto_id, titulo, posicao, texto)`, teríamos `projeto_id → titulo` e `(projeto_id, posicao) → texto`. Separar `projeto_id, titulo` de `projeto_id, posicao, texto` permite recuperar cada objetivo com seu projeto por uma junção na coluna `projeto_id`. Ela é única na tabela de projetos, e a FK impede objetivos órfãos.

**6FN e histórico.** Se precisarmos consultar a situação e o responsável vigentes em uma data, os dois fatos podem evoluir em relações independentes, cada uma com seu período de validade. Hoje o painel usa eventos em `crm_movimentos` para a linha do tempo. O modelo de vigência é uma evolução possível para consultas de estado em uma data.

**DKNF.** A forma normal domínio-chave exige que as restrições decorram de chaves e domínios. Regras como elegibilidade para encaminhar e a transição para concluído com apoio registrado dependem de eventos e estados de outras relações. O sistema confere essas regras no servidor. A DKNF é um critério adicional, separado da sequência de 1FN a 6FN.

**Limites do legado.** `cadastros.dados_formulario` permanece como registro da resposta original. `projetos_publicos.objetivos` mantém o formato aceito ao salvar o projeto. Os gatilhos derivam as relações normalizadas na mesma transação. `impacto_publicacoes.parceiros` preserva a série mensal histórica. A aplicação valida `unidade_medida → tipo`, mas o catálogo ainda grava os dois valores juntos. Uma decomposição completa dessa dependência colocaria o par em um catálogo de unidades de medida e faria o serviço referenciar apenas a unidade. A migração mantém as consultas existentes desse catálogo. Esses pontos impedem atribuir uma única forma normal ao banco inteiro.

Referências de teoria relacional. [Boston University](https://www.cs.bu.edu/fac/gkollios/cs460f17/Slides/NF.pdf) e [Hugh Darwen, University of Warwick](https://www.dcs.warwick.ac.uk/~hugh/TTM/TemporalData.Warwick.pdf).

## Integridade na migração

- O importador recebe as 38 tabelas de origem. As duas tabelas relacionais novas são preenchidas no PostgreSQL dentro da transação de importação. Assim, o exportador continua no formato original.
- As 40 tabelas ficam no esquema privado `instituto` com RLS. A role do servidor recebe acesso conforme as políticas de banco. O painel confere a conta individual e as permissões do integrante.
- A compatibilidade com o site de origem é coberta por `npm test`. O caminho de publicação é verificado com `npm run test:hostinger`, que exercita a importação, as chaves, o bloqueio de acesso e a consulta pelo aplicativo em PostgreSQL.
- A publicação exige conferir o projeto Supabase institucional, os arquivos e a contagem das tabelas na origem e no destino. [Instruções de migração](docs/06-migracao-hostinger.md).
