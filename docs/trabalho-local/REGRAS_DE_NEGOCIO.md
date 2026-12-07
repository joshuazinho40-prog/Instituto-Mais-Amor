# Regras de negócio

> Última atualização: 03/12/2026. Legenda: **[Implementado]** = existe no código atual; **[Planejado]** = pedido no `CLAUDE.md` ou na documentação, ainda sem código; **[Não verificado]** = existe no código, mas não foi testado nesta sessão.

## 1. Fluxo de acolhimento (regra principal)

| Etapa do CLAUDE.md | Como o sistema faz hoje | Situação |
|---|---|---|
| 1. Recebimento do formulário público | `acolhimento.html` → `worker/intake.js` grava em `cadastros` com protocolo, perfil, região, canal de retorno e `dados_formulario` (JSON) | [Implementado] |
| 2. Entrada na central | Fila **Recebidos** no painel (formulários de apoio sem acompanhamento) | [Implementado] |
| 3. Análise administrativa | **Classificar pedido**: serviço, prioridade, responsável, próximo passo (`op_apoios` + `crm_apoio_detalhes`) | [Implementado] |
| 4. Encaminhamento / pendências / conclusão | Filas **Em análise e pendentes**, **Concluídos**, **Arquivados**; `crm_encaminhamentos` (um ativo por vez) | [Implementado] |
| 5. Registro do atendimento e desfecho | `crm_movimentos` (linha do tempo) + `crm_tarefas` | [Implementado] |
| 6. Registro das entregas realizadas | **Confirmar realização** → `crm_realizacoes` com data e quantidade | [Implementado] |
| 7. Histórico | `auditoria` + `crm_movimentos` | [Implementado] |

### Garantias já existentes
- **Formulário original é somente leitura:** um gatilho no banco (`cadastros_preservar_formulario`, migração `0017`) bloqueia qualquer alteração nos campos enviados pelo solicitante. A administração só altera `situacao` e `notas`. [Implementado]
- **Entregas não realizadas não contam:** só `crm_realizacoes` com `status='realizado'` e agenda marcada como realizada entram nos indicadores. Encaminhar ou concluir um pedido não cria entrega. [Implementado]
- **Sem união automática de pessoas:** a equipe vincula manualmente formulários a uma pessoa (`crm_cadastro_pessoas`). [Implementado]
- **Proteção contra edição simultânea:** campos `versao` em projetos, ações, apoios e agenda. [Implementado]
- Não há campos de diagnóstico/CID/laudo. [Implementado]

## 2. Indicadores (preservar exatamente)

| Indicador | Regra |
|---|---|
| Pessoas alcançadas/apoiadas | Identidades distintas (`crm_pessoas`) com ocorrência realizada no período. Cadastros sem identidade conciliada aparecem como pendência, **não** como pessoas novas |
| Alcance registrado (legado) | Soma de cadastros + alcance complementar. **Pode repetir pessoas**; não apresentar como pessoas únicas |
| Atendimentos/atividades realizadas | Ocorrências confirmadas (realizações + agenda realizada). Se ligadas à mesma ocorrência da agenda, contam uma vez |
| Cestas básicas | Soma das quantidades realizadas em serviços do tipo `cesta` |
| Voluntários | Cadastros de voluntariado + complemento informado. Estar registrado não prova participação |
| Famílias | Famílias distintas nas ocorrências; não é soma de integrantes |
| Mês de apuração | Mês institucional no fuso de Brasília |

Cestas, peças e itens **nunca** são somados entre si.

## 3. Módulos do painel (CLAUDE.md §5) × código atual

| Módulo | Situação |
|---|---|
| Central de solicitações | [Implementado] Formulários recebidos + Central de cadastros |
| Acolhimento | [Implementado] CRM do Instituto |
| Gestão de voluntários | [Implementado] triagem, área, conversa, primeira atividade, CPF cifrado |
| Doações | [Parcial] formulário "ajudante/doador"; **sem** controle financeiro |
| Controle de entregas | [Implementado] `crm_realizacoes` |
| Estoque | [Planejado] não existe |
| Bazar social | [Parcial] registrado como ação institucional; **sem** vendas/estoque |
| Agenda | [Implementado] `op_agenda` + `op_calendario` |
| Parcerias | [Parcial] formulário + `impacto_parcerias` (logos públicos); sem gestão de convênios |
| Indicadores de impacto | [Implementado] painel + página `/impacto` |
| Notícias e projetos | [Implementado] projetos e relatos de ações; **notícias/artigos** [Planejado] |
| Usuários e permissões | [Parcial] 1 administrador + acesso da equipe por e-mail; sem papéis configuráveis |
| Histórico de atividades | [Implementado] `auditoria` |

## 4. Páginas do site (CLAUDE.md §4)

| Página pedida | Situação |
|---|---|
| Início, Quem somos (`instituto`), Projetos, Ações, Acolhimento, Voluntariado, Parcerias, Contato, Admin | [Implementado] |
| Doações | [Parcial] `como-ajudar.html` |
| Notícias e artigos | [Planejado] |
| Mais Amor Educa | [Planejado] (há `learning-admin.html` como template, não verificado) |
| Biblioteca digital | [Planejado] |
| Rede Mais Amor | [Parcial] existe como projeto; resumo incompleto segundo doc anterior |

## 5. Regras de dados
- Formulário público não exige família cadastrada nem diagnóstico.
- Arquivos: JPG/PNG/WebP até 5 MB (capas, fotos); PDF/PNG/JPG/WebP até 5 MB (documentos internos); vídeo MP4 até 100 MB.
- Fotos de ações exigem confirmação de autorização de uso (`fotos_autorizadas`).
- Documentos internos nunca são públicos.
- Exportação CSV existe; **não há rotina de backup/restauração** (removida a pedido).
