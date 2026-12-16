-- Postagens dos projetos: além do relato, a aula (vídeo, quem ministra, duração e materiais).
-- Aditiva: postagens antigas continuam como relato.
ALTER TABLE acoes ADD COLUMN tipo TEXT NOT NULL DEFAULT 'relato' CHECK (tipo IN ('relato','aula'));
--> statement-breakpoint
ALTER TABLE acoes ADD COLUMN video_url TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE acoes ADD COLUMN ministrante TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE acoes ADD COLUMN duracao_minutos INTEGER;
--> statement-breakpoint
ALTER TABLE acoes ADD COLUMN materiais TEXT NOT NULL DEFAULT '[]';
