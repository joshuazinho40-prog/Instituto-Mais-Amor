SELECT 'acoes' AS tabela, count(*) AS registros FROM "acoes"
UNION ALL
SELECT 'acoes_fotos' AS tabela, count(*) AS registros FROM "acoes_fotos"
UNION ALL
SELECT 'anexos' AS tabela, count(*) AS registros FROM "anexos"
UNION ALL
SELECT 'auditoria' AS tabela, count(*) AS registros FROM "auditoria"
UNION ALL
SELECT 'cadastros' AS tabela, count(*) AS registros FROM "cadastros"
UNION ALL
SELECT 'configuracao_site' AS tabela, count(*) AS registros FROM "configuracao_site"
UNION ALL
SELECT 'crm_apoio_detalhes' AS tabela, count(*) AS registros FROM "crm_apoio_detalhes"
UNION ALL
SELECT 'crm_cadastro_pessoas' AS tabela, count(*) AS registros FROM "crm_cadastro_pessoas"
UNION ALL
SELECT 'crm_disponibilidades' AS tabela, count(*) AS registros FROM "crm_disponibilidades"
UNION ALL
SELECT 'crm_encaminhamentos' AS tabela, count(*) AS registros FROM "crm_encaminhamentos"
UNION ALL
SELECT 'crm_familia_membros' AS tabela, count(*) AS registros FROM "crm_familia_membros"
UNION ALL
SELECT 'crm_movimentos' AS tabela, count(*) AS registros FROM "crm_movimentos"
UNION ALL
SELECT 'crm_pessoa_contatos' AS tabela, count(*) AS registros FROM "crm_pessoa_contatos"
UNION ALL
SELECT 'crm_pessoas' AS tabela, count(*) AS registros FROM "crm_pessoas"
UNION ALL
SELECT 'crm_profissional_servicos' AS tabela, count(*) AS registros FROM "crm_profissional_servicos"
UNION ALL
SELECT 'crm_realizacoes' AS tabela, count(*) AS registros FROM "crm_realizacoes"
UNION ALL
SELECT 'crm_servicos' AS tabela, count(*) AS registros FROM "crm_servicos"
UNION ALL
SELECT 'crm_tarefas' AS tabela, count(*) AS registros FROM "crm_tarefas"
UNION ALL
SELECT 'crm_unidade_servicos' AS tabela, count(*) AS registros FROM "crm_unidade_servicos"
UNION ALL
SELECT 'crm_unidades' AS tabela, count(*) AS registros FROM "crm_unidades"
UNION ALL
SELECT 'equipe_acessos' AS tabela, count(*) AS registros FROM "equipe_acessos"
UNION ALL
SELECT 'impacto_parcerias' AS tabela, count(*) AS registros FROM "impacto_parcerias"
UNION ALL
SELECT 'impacto_publicacoes' AS tabela, count(*) AS registros FROM "impacto_publicacoes"
UNION ALL
SELECT 'limites' AS tabela, count(*) AS registros FROM "limites"
UNION ALL
SELECT 'op_agenda' AS tabela, count(*) AS registros FROM "op_agenda"
UNION ALL
SELECT 'op_agenda_voluntarios' AS tabela, count(*) AS registros FROM "op_agenda_voluntarios"
UNION ALL
SELECT 'op_apoios' AS tabela, count(*) AS registros FROM "op_apoios"
UNION ALL
SELECT 'op_calendario' AS tabela, count(*) AS registros FROM "op_calendario"
UNION ALL
SELECT 'op_familias' AS tabela, count(*) AS registros FROM "op_familias"
UNION ALL
SELECT 'op_profissionais' AS tabela, count(*) AS registros FROM "op_profissionais"
UNION ALL
SELECT 'op_voluntarios' AS tabela, count(*) AS registros FROM "op_voluntarios"
UNION ALL
SELECT 'projetos_capas' AS tabela, count(*) AS registros FROM "projetos_capas"
UNION ALL
SELECT 'projetos_gestao' AS tabela, count(*) AS registros FROM "projetos_gestao"
UNION ALL
SELECT 'projetos_publicos' AS tabela, count(*) AS registros FROM "projetos_publicos"
UNION ALL
SELECT 'registros_operacionais' AS tabela, count(*) AS registros FROM "registros_operacionais"
UNION ALL
SELECT 'site_configuracoes' AS tabela, count(*) AS registros FROM "site_configuracoes"
UNION ALL
SELECT 'site_media' AS tabela, count(*) AS registros FROM "site_media"
UNION ALL
SELECT 'voluntario_documentos' AS tabela, count(*) AS registros FROM "voluntario_documentos";
