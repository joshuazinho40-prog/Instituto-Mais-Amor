-- Etapa 3.3 (DECISOES D-012): bucket de arquivos do site no Supabase Storage.
-- PRIVADO: nenhum arquivo é baixado direto do Storage. Tudo passa pelo servidor Node, que já
-- decide o que é público (fotos de relatórios publicados, vídeo da chamada) e o que é restrito
-- (anexos internos). O servidor usa a chave secreta; `anon`/`authenticated` não têm políticas
-- em storage.objects para este bucket, portanto não leem nem gravam nada.
-- Limite de 50 MB por arquivo: é o máximo do plano Free (o vídeo da chamada aceita até 100 MB
-- no código; vídeos maiores que 50 MB serão recusados até a troca de plano).
-- Ignorada em bancos sem o schema `storage` (testes locais em PGlite).

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit)
    VALUES ('instituto-arquivos', 'instituto-arquivos', false, 52428800)
    ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit;
  END IF;
END $$;
