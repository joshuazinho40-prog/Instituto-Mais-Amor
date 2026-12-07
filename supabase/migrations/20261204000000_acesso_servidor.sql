-- Etapa 3.2 da migração (docs/ROADMAP.md): quem pode acessar o schema `instituto`.
-- Escrita e testada localmente (PGlite) em 04/12/2026. Aplicada no projeto de São Paulo
-- (fkmqqsbnajvjslxnxbkq) em 04/12/2026 como versão remota 20261204115015.
--
-- Modelo (DECISOES D-008 e D-010):
--  * O navegador NUNCA acessa as tabelas diretamente. `anon` e `authenticated` (papéis da API
--    pública do Supabase) não recebem nenhum privilégio: o schema fica invisível para eles.
--  * Só o servidor (Edge Function) acessa, pelo papel `instituto_servidor`. As regras de negócio
--    e as permissões por pessoa continuam no código já testado (worker/*.js).
--  * RLS continua ligado em todas as tabelas, com uma única política: liberar tudo para
--    `instituto_servidor`. Para qualquer outro papel comum, "negar tudo" permanece.
--  * `instituto_servidor` é NOLOGIN. O usuário de conexão (com senha) é criado à parte, fora do
--    Git, e recebe este papel (ver docs/DEPLOY.md). Nenhuma senha fica neste arquivo.
--
-- Idempotente: pode ser reaplicada sem erro.

-- 1. Papel do servidor ---------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'instituto_servidor') THEN
    CREATE ROLE instituto_servidor NOLOGIN;
  END IF;
END $$;

-- 2. Ninguém além do servidor -------------------------------------------------------
REVOKE ALL ON SCHEMA instituto FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA instituto FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA instituto FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA instituto FROM PUBLIC;

-- Papéis da API do Supabase. O bloco ignora papéis inexistentes (ex.: banco local de testes).
DO $$
DECLARE
  papel text;
BEGIN
  FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA instituto FROM %I', papel);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA instituto FROM %I', papel);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA instituto FROM %I', papel);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA instituto FROM %I', papel);
    END IF;
  END LOOP;
END $$;

-- 3. Privilégios mínimos do servidor ------------------------------------------------
-- Só leitura e escrita de dados. Sem TRUNCATE, sem criar ou alterar tabelas:
-- mudanças de estrutura acontecem apenas por migração versionada.
GRANT USAGE ON SCHEMA instituto TO instituto_servidor;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA instituto TO instituto_servidor;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA instituto TO instituto_servidor;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA instituto TO instituto_servidor;

-- Tabelas e funções criadas por migrações futuras recebem os mesmos privilégios.
ALTER DEFAULT PRIVILEGES IN SCHEMA instituto REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA instituto GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO instituto_servidor;
ALTER DEFAULT PRIVILEGES IN SCHEMA instituto GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO instituto_servidor;
ALTER DEFAULT PRIVILEGES IN SCHEMA instituto GRANT EXECUTE ON FUNCTIONS TO instituto_servidor;

-- 4. RLS: ligado em todas as tabelas, com acesso apenas para o servidor ---------------
DO $$
DECLARE
  tabela text;
BEGIN
  FOR tabela IN SELECT tablename FROM pg_tables WHERE schemaname = 'instituto' ORDER BY tablename LOOP
    EXECUTE format('ALTER TABLE instituto.%I ENABLE ROW LEVEL SECURITY', tabela);
    EXECUTE format('DROP POLICY IF EXISTS servidor_acesso ON instituto.%I', tabela);
    EXECUTE format('CREATE POLICY servidor_acesso ON instituto.%I FOR ALL TO instituto_servidor USING (true) WITH CHECK (true)', tabela);
  END LOOP;
END $$;

-- 5. Aviso do Supabase: função SECURITY DEFINER executável pela API -----------------
-- O projeto antigo (EUA) tinha `public.rls_auto_enable()` executável por anon/authenticated.
-- Se existir no projeto novo, a execução pela API é retirada; a função não é apagada.
DO $$
DECLARE
  funcao regprocedure;
  papel text;
BEGIN
  FOR funcao IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                WHERE n.nspname = 'public' AND p.proname = 'rls_auto_enable' LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', funcao);
    FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM %I', funcao, papel);
      END IF;
    END LOOP;
  END LOOP;
END $$;
