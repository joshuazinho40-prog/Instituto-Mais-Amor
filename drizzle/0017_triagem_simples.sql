ALTER TABLE cadastros ADD COLUMN triagem_aberta_em TEXT;
--> statement-breakpoint
ALTER TABLE equipe_acessos ADD COLUMN recebe_triagem INTEGER NOT NULL DEFAULT 0 CHECK (recebe_triagem IN (0,1));
--> statement-breakpoint
CREATE TRIGGER cadastros_preservar_formulario
BEFORE UPDATE ON cadastros
WHEN (OLD.formulario_versao<>'' OR OLD.privacidade_versao NOT IN ('cadastro-administrativo-2026-11','crm-interno-2026-11'))
 AND (NEW.id IS NOT OLD.id OR NEW.tipo IS NOT OLD.tipo OR NEW.nome IS NOT OLD.nome
 OR NEW.contato IS NOT OLD.contato OR NEW.organizacao IS NOT OLD.organizacao
 OR NEW.mensagem IS NOT OLD.mensagem OR NEW.perfil IS NOT OLD.perfil OR NEW.regiao IS NOT OLD.regiao
 OR NEW.canal_retorno IS NOT OLD.canal_retorno OR NEW.horario_retorno IS NOT OLD.horario_retorno
 OR NEW.formulario_versao IS NOT OLD.formulario_versao OR NEW.dados_formulario IS NOT OLD.dados_formulario
 OR NEW.criado_em IS NOT OLD.criado_em OR NEW.privacidade_versao IS NOT OLD.privacidade_versao)
BEGIN
 SELECT RAISE(ABORT, 'formulario_original_somente_leitura');
END;
