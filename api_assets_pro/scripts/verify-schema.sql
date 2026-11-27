\pset footer off
\echo '== Nombre de tables (hors table des migrations) =='
SELECT count(*) AS nb_tables
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'migrations';

\echo '== Index uniques partiels =='
SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND indexdef LIKE 'CREATE UNIQUE INDEX%' AND indexdef LIKE '% WHERE %'
ORDER BY tablename, indexname;

\echo '== Index trigramme et index NULLS NOT DISTINCT =='
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND (indexdef LIKE '%gin_trgm_ops%' OR indexdef LIKE '%NULLS NOT DISTINCT%')
ORDER BY indexname;

\echo '== Contraintes CHECK (nombre par table) =='
SELECT rel.relname AS table_name, count(*) AS nb_checks
FROM pg_constraint c
JOIN pg_class rel ON rel.oid = c.conrelid
JOIN pg_namespace n ON n.oid = rel.relnamespace
WHERE n.nspname = 'public' AND c.contype = 'c'
GROUP BY rel.relname
ORDER BY rel.relname;

\echo '== Exemples de CHECK (montants et enums de biens_immos) =='
SELECT conname, pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class rel ON rel.oid = c.conrelid
WHERE rel.relname = 'biens_immos' AND c.contype = 'c'
ORDER BY conname;

\echo '== Clés étrangères circulaires users <-> services =='
SELECT conname, conrelid::regclass AS table_name, condeferrable, condeferred, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conname IN ('fk_users_service_id', 'fk_services_responsable_id');

\echo '== Clés étrangères sans index couvrant (attendu : 0 ligne) =='
SELECT c.conrelid::regclass AS table_name, c.conname
FROM pg_constraint c
WHERE c.contype = 'f'
  AND c.connamespace = 'public'::regnamespace
  AND NOT EXISTS (
    SELECT 1 FROM pg_index i
    WHERE i.indrelid = c.conrelid
      AND (i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] = c.conkey
  );

\echo '== Extension et triggers =='
SELECT extname, extversion FROM pg_extension WHERE extname IN ('pg_trgm', 'pgcrypto', 'plpgsql') ORDER BY extname;
SELECT tgname, tgrelid::regclass AS table_name FROM pg_trigger WHERE NOT tgisinternal ORDER BY tgname;
