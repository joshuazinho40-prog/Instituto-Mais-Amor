ALTER TABLE op_apoios ADD COLUMN formulario_geral INTEGER NOT NULL DEFAULT 0 CHECK (formulario_geral IN (0,1));
--> statement-breakpoint
ALTER TABLE op_apoios ADD COLUMN destino_formulario TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX op_apoios_formulario_geral ON op_apoios(cadastro_id) WHERE formulario_geral=1;
