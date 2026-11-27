-- Generates the Mermaid ER diagram of docs/DATA_MODEL.md from the live schema:
--   psql -X -A -t -d asset_pro -f scripts/er-diagram.sql
WITH pk_cols AS (
  SELECT c.conrelid, unnest(c.conkey) AS attnum
  FROM pg_constraint c
  WHERE c.contype = 'p' AND c.connamespace = 'public'::regnamespace
),
fk_cols AS (
  SELECT DISTINCT c.conrelid, unnest(c.conkey) AS attnum
  FROM pg_constraint c
  WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
),
uq_cols AS (
  SELECT i.indrelid AS conrelid, i.indkey[0] AS attnum
  FROM pg_index i
  JOIN pg_class ic ON ic.oid = i.indexrelid
  WHERE i.indisunique AND NOT i.indisprimary AND i.indnatts = 1 AND i.indkey[0] <> 0
),
tables AS (
  SELECT cl.oid, cl.relname
  FROM pg_class cl
  WHERE cl.relnamespace = 'public'::regnamespace AND cl.relkind = 'r' AND cl.relname <> 'migrations'
),
columns AS (
  SELECT t.relname, a.attnum,
    '        ' ||
    regexp_replace(replace(replace(replace(format_type(a.atttypid, a.atttypmod),
      'timestamp with time zone', 'timestamptz'),
      'character varying', 'varchar'),
      ' ', ''), '\((\d+),(\d+)\)', '(\1-\2)') ||
    ' ' || a.attname ||
    CASE
      WHEN EXISTS (SELECT 1 FROM pk_cols p WHERE p.conrelid = t.oid AND p.attnum = a.attnum)
           AND EXISTS (SELECT 1 FROM fk_cols f WHERE f.conrelid = t.oid AND f.attnum = a.attnum) THEN ' PK,FK'
      WHEN EXISTS (SELECT 1 FROM pk_cols p WHERE p.conrelid = t.oid AND p.attnum = a.attnum) THEN ' PK'
      WHEN EXISTS (SELECT 1 FROM fk_cols f WHERE f.conrelid = t.oid AND f.attnum = a.attnum) THEN ' FK'
      WHEN EXISTS (SELECT 1 FROM uq_cols u WHERE u.conrelid = t.oid AND u.attnum = a.attnum) THEN ' UK'
      ELSE ''
    END AS line
  FROM tables t
  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
),
entity_blocks AS (
  SELECT relname, '    ' || relname || ' {' || E'\n' || string_agg(line, E'\n' ORDER BY attnum) || E'\n    }' AS block
  FROM columns
  GROUP BY relname
),
relations AS (
  SELECT
    '    ' || ref.relname || ' ' ||
    CASE WHEN a.attnotnull THEN '||' ELSE '|o' END || '--o{ ' ||
    src.relname || ' : "' || a.attname || '"' AS line,
    src.relname AS src_name, ref.relname AS ref_name, a.attname
  FROM pg_constraint c
  JOIN pg_class src ON src.oid = c.conrelid
  JOIN pg_class ref ON ref.oid = c.confrelid
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
  WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
)
SELECT 'erDiagram'
UNION ALL
SELECT * FROM (SELECT line FROM relations ORDER BY ref_name, src_name, attname) r
UNION ALL
SELECT * FROM (SELECT block FROM entity_blocks ORDER BY relname) e;
