-- Former serials are lookup aliases only. A journal's current serials and
-- provider ID remain its primary keys when importing a new catalog.
ALTER TABLE entries ADD COLUMN previous_issns TEXT;
PRAGMA user_version = 6;
