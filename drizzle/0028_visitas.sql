-- Visitas do site: só totais por dia, página, origem, ação e tipo de aparelho.
-- Nenhum IP, cookie ou identificador de pessoa é guardado.
CREATE TABLE visitas_diarias (dia TEXT NOT NULL,caminho TEXT NOT NULL,origem TEXT NOT NULL DEFAULT '',evento TEXT NOT NULL,dispositivo TEXT NOT NULL,total INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(dia,caminho,origem,evento,dispositivo));
--> statement-breakpoint
CREATE INDEX visitas_diarias_evento_dia ON visitas_diarias(evento,dia);
