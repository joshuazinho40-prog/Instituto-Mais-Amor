ALTER TABLE impacto_parcerias ADD COLUMN logo TEXT REFERENCES projetos_capas(caminho);
--> statement-breakpoint
CREATE INDEX impacto_parcerias_logo_publica ON impacto_parcerias(logo) WHERE publicada=1 AND logo IS NOT NULL;
--> statement-breakpoint
ALTER TABLE acoes ADD COLUMN publicado_em TEXT;
--> statement-breakpoint
UPDATE acoes SET publicado_em=COALESCE(
 (SELECT min(d.criado_em) FROM auditoria d WHERE d.registro_id=acoes.id AND d.acao='publicar_acao'),
 CASE WHEN publicada=1 THEN criado_em END
);
