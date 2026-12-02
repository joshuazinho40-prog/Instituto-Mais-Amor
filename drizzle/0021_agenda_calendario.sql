CREATE TABLE op_calendario (
 id TEXT PRIMARY KEY NOT NULL,
 titulo TEXT NOT NULL,
 categoria TEXT NOT NULL CHECK (categoria IN ('evento','compromisso','ocasiao','fato','outro')),
 data_local TEXT NOT NULL,
 hora_local TEXT NOT NULL DEFAULT '',
 local TEXT NOT NULL DEFAULT '',
 descricao TEXT NOT NULL DEFAULT '',
 situacao TEXT NOT NULL DEFAULT 'planejado' CHECK (situacao IN ('planejado','realizado','cancelado')),
 versao INTEGER NOT NULL DEFAULT 1,
 criado_em TEXT NOT NULL,
 atualizado_em TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX op_calendario_data ON op_calendario(data_local,hora_local);
