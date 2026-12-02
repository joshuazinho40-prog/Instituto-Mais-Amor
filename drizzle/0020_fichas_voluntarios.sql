ALTER TABLE op_voluntarios ADD COLUMN conversa_data TEXT;
--> statement-breakpoint
ALTER TABLE op_voluntarios ADD COLUMN primeira_atividade TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE voluntario_documentos (
  voluntario_id TEXT PRIMARY KEY NOT NULL REFERENCES op_voluntarios(id),
  cpf_cifrado TEXT NOT NULL,
  cpf_final TEXT NOT NULL CHECK (length(cpf_final)=4),
  atualizado_em TEXT NOT NULL
);
