CREATE TABLE equipe_acessos (
  profissional_id TEXT PRIMARY KEY NOT NULL REFERENCES op_profissionais(id),
  email TEXT NOT NULL,
  conta_id TEXT,
  ativo INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  versao TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX equipe_acessos_email_ativo ON equipe_acessos(email) WHERE ativo = 1;
--> statement-breakpoint
CREATE UNIQUE INDEX equipe_acessos_conta_ativa ON equipe_acessos(conta_id) WHERE ativo = 1 AND conta_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX equipe_pedidos_responsavel ON op_apoios(profissional_id, atualizado_em DESC, id);
