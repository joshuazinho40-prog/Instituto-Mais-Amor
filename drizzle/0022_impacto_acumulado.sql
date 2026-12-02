CREATE TABLE impacto_parcerias (
 id TEXT PRIMARY KEY NOT NULL,
 nome TEXT NOT NULL,
 chave TEXT NOT NULL UNIQUE,
 contribuicao TEXT NOT NULL DEFAULT '',
 publicada INTEGER NOT NULL CHECK(publicada IN (0,1)),
 versao INTEGER NOT NULL DEFAULT 1,
 atualizado_em TEXT NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO impacto_parcerias(id,nome,chave,publicada,atualizado_em)
SELECT 'historico-'||lower(hex(CAST(lower(trim(j.value)) AS BLOB))),trim(j.value),lower(trim(j.value)),1,p.atualizado_em
FROM impacto_publicacoes p, json_each(CASE WHEN json_valid(p.parceiros) THEN p.parceiros ELSE '[]' END) j
WHERE j.type='text' AND length(trim(j.value)) BETWEEN 2 AND 150 ORDER BY p.periodo DESC;
--> statement-breakpoint
INSERT OR IGNORE INTO site_configuracoes(chave,valor)
SELECT 'projeto_acoes_impacto',id FROM projetos_publicos
WHERE lower(replace(replace(trim(titulo),'Ç','ç'),'Õ','õ')) IN
 ('ações mais amor','açoes mais amor','acoes mais amor','ações do mais amor','ações do instituto mais amor','mais amor em ação')
ORDER BY publicada DESC,criado_em,id LIMIT 1;
--> statement-breakpoint
INSERT INTO projetos_publicos(id,titulo,resumo,descricao,capa,capa_alt,capa_credito,situacao,publicada,destaque,ordem,criado_em,atualizado_em)
SELECT 'da2efd62-6daa-4893-96d2-25a0eb7559d8','Ações Mais Amor',
 'Acompanhe as ações de solidariedade, acolhimento e inclusão do Instituto Mais Amor.',
 'O projeto reúne ações comunitárias do Instituto Mais Amor, como entregas solidárias, bazares e atividades de inclusão no Distrito Federal.',
 '/assets/galeria/solidariedade-mochilas.webp','Imagem ilustrativa de uma entrega solidária','Ilustração institucional',
 'atividade',0,0,90,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE NOT EXISTS(SELECT 1 FROM site_configuracoes WHERE chave='projeto_acoes_impacto');
--> statement-breakpoint
INSERT OR IGNORE INTO site_configuracoes(chave,valor) VALUES('projeto_acoes_impacto','da2efd62-6daa-4893-96d2-25a0eb7559d8');
