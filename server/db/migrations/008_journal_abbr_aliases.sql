-- Only names explicitly retained for lookup. Never use them for identity matching.
ALTER TABLE entries ADD COLUMN journal_abbr_aliases TEXT;
PRAGMA user_version = 8;
