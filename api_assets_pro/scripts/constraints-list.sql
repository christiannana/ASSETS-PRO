-- Lists CHECK constraints and non-PK indexes (used to keep docs/DATA_MODEL.md accurate):
--   psql -X -A -F ' | ' -t -d asset_pro -f scripts/constraints-list.sql
SELECT 'CHECK', rel.relname, c.conname, pg_get_constraintdef(c.oid)
FROM pg_constraint c
JOIN pg_class rel ON rel.oid = c.conrelid
WHERE c.contype = 'c' AND c.connamespace = 'public'::regnamespace
ORDER BY rel.relname, c.conname;

SELECT 'INDEX', tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public' AND indexname NOT LIKE 'pk\_%' AND tablename <> 'migrations'
ORDER BY tablename, indexname;
