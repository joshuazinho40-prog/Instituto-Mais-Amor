-- Funções de compatibilidade com o SQLite usadas pelo código do servidor (worker/*.js)
-- depois da tradução feita por worker/pg-dialect.js.
-- Etapa 3.1. Aplicada no projeto de São Paulo (fkmqqsbnajvjslxnxbkq) em 04/12/2026
-- como versão remota 20261204114955.
--
-- Semântica reproduzida do SQLite:
--  * o texto é interpretado como data/hora UTC ('now' = agora em UTC);
--  * entrada inválida devolve NULL (o SQLite não gera erro);
--  * modificadores aceitos: '+N unidade' / '-N unidade' (hours, minutes, days, months, years).

CREATE OR REPLACE FUNCTION instituto.sqlite_timestamp(value text, VARIADIC modifiers text[] DEFAULT '{}')
 RETURNS timestamp
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  ts timestamp;
  m text;
BEGIN
  IF value IS NULL THEN RETURN NULL; END IF;
  IF lower(value) = 'now' THEN
    ts := (now() AT TIME ZONE 'UTC');
  ELSE
    BEGIN
      ts := (value::timestamptz AT TIME ZONE 'UTC');
    EXCEPTION WHEN others THEN
      RETURN NULL;
    END;
  END IF;
  FOREACH m IN ARRAY modifiers LOOP
    IF m IS NULL THEN RETURN NULL; END IF;
    BEGIN
      ts := ts + m::interval;
    EXCEPTION WHEN others THEN
      RETURN NULL;
    END;
  END LOOP;
  RETURN ts;
END;
$function$;

CREATE OR REPLACE FUNCTION instituto.sqlite_date(value text, VARIADIC modifiers text[] DEFAULT '{}')
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$ SELECT to_char(instituto.sqlite_timestamp(value, VARIADIC modifiers), 'YYYY-MM-DD') $function$;

CREATE OR REPLACE FUNCTION instituto.sqlite_datetime(value text, VARIADIC modifiers text[] DEFAULT '{}')
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$ SELECT to_char(instituto.sqlite_timestamp(value, VARIADIC modifiers), 'YYYY-MM-DD HH24:MI:SS') $function$;

-- Formatos suportados: %Y %m %d %H %M %S %% (os únicos usados pelo código atual são %Y e %m).
CREATE OR REPLACE FUNCTION instituto.sqlite_strftime(format text, value text, VARIADIC modifiers text[] DEFAULT '{}')
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  ts timestamp := instituto.sqlite_timestamp(value, VARIADIC modifiers);
BEGIN
  IF ts IS NULL OR format IS NULL THEN RETURN NULL; END IF;
  RETURN replace(replace(replace(replace(replace(replace(replace(replace(format,
    '%%', chr(1)),
    '%Y', to_char(ts, 'YYYY')),
    '%m', to_char(ts, 'MM')),
    '%d', to_char(ts, 'DD')),
    '%H', to_char(ts, 'HH24')),
    '%M', to_char(ts, 'MI')),
    '%S', to_char(ts, 'SS')),
    chr(1), '%');
END;
$function$;
