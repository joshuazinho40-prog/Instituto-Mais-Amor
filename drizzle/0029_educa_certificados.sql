-- Certificados dos cursos do Mais Amor Educa: só nome, curso e data, com código de conferência.
CREATE TABLE educa_certificados (codigo TEXT PRIMARY KEY NOT NULL,curso_id TEXT NOT NULL,curso_titulo TEXT NOT NULL,nome TEXT NOT NULL,carga_minutos INTEGER NOT NULL,concluido_em TEXT NOT NULL,criado_em TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX educa_certificados_criado ON educa_certificados(criado_em);
