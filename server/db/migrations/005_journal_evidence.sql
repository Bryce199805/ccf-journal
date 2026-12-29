ALTER TABLE entries ADD COLUMN journal_abbr_source TEXT;
ALTER TABLE entries ADD COLUMN journal_abbr_source_url TEXT;
ALTER TABLE entries ADD COLUMN cas_partitions TEXT;
ALTER TABLE entries ADD COLUMN latest_cas_year TEXT;
ALTER TABLE entries ADD COLUMN latest_cas TEXT;
ALTER TABLE entries ADD COLUMN partition_checked_at TEXT;

-- Keep the previous catalog usable if the next import does not pass validation.
UPDATE entries SET latest_cas_year = CASE WHEN cas2025 IS NOT NULL THEN '2025' ELSE '2023' END,
    latest_cas = COALESCE(cas2025, cas2023)
WHERE type='journal' AND (cas2025 IS NOT NULL OR cas2023 IS NOT NULL);
PRAGMA user_version = 5;
