ALTER TABLE crm_encaminhamentos ADD COLUMN canal_envio TEXT NOT NULL DEFAULT ''
 CHECK (canal_envio IN ('','interno','whatsapp','telefone','email','presencial','outro'));
--> statement-breakpoint
ALTER TABLE crm_encaminhamentos ADD COLUMN data_envio TEXT;
--> statement-breakpoint
CREATE INDEX auditoria_registro_acao ON auditoria(registro_id,acao);
