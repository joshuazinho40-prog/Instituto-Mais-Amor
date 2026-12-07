-- Completa os resumos truncados de "Rede Mais Amor" (6) e "Conhecer Para Incluir" (5).
-- Só altera o texto se ele ainda for o original incompleto, preservando edições feitas no painel.
-- A situação (situacao) e a publicação não são alteradas.
UPDATE projetos_publicos SET resumo='Iniciativa de articulação entre voluntários, profissionais, empresas, universidades, organizações sociais, órgãos públicos e entidades privadas, para fortalecer e ampliar o alcance das ações do Instituto.', atualizado_em=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6' AND resumo='Iniciativa de articulação entre:';
--> statement-breakpoint
UPDATE projetos_publicos SET descricao=replace(descricao,'Iniciativa de articulação entre:','Iniciativa de articulação entre voluntários, profissionais, empresas, universidades, organizações sociais, órgãos públicos e entidades privadas, para fortalecer e ampliar o alcance das ações do Instituto.'), atualizado_em=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='6' AND descricao LIKE 'Iniciativa de articulação entre:%';
--> statement-breakpoint
UPDATE projetos_publicos SET resumo='Proposta educativa com oficinas, cursos, palestras, seminários, estudos e ações de conscientização sobre inclusão, direitos e cidadania.', atualizado_em=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='5' AND resumo='Proposta educativa com:';
--> statement-breakpoint
UPDATE projetos_publicos SET descricao=replace(descricao,'Proposta educativa com:','Proposta educativa com oficinas, cursos, palestras, seminários, estudos e ações de conscientização sobre inclusão, direitos e cidadania.'), atualizado_em=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='5' AND descricao LIKE 'Proposta educativa com:%';
