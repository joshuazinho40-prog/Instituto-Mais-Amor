ALTER TABLE cadastros ADD COLUMN perfil TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE cadastros ADD COLUMN regiao TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE cadastros ADD COLUMN canal_retorno TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE cadastros ADD COLUMN horario_retorno TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE cadastros ADD COLUMN formulario_versao TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE cadastros ADD COLUMN dados_formulario TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE INDEX cadastros_perfil_regiao ON cadastros(perfil,regiao,situacao,criado_em);
