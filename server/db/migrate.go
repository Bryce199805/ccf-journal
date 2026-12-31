package db

import (
	"database/sql"
	_ "embed"
	"fmt"
	"strings"
)

//go:embed migrations/001_personal_data.sql
var personalDataMigration string

// Migrate upgrades both new databases and installations predating schema versioning.
func Migrate(db *sql.DB, baseline string) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var version int
	if err := tx.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	steps := []struct{ name, sql string }{
		{"journal lookup indexes", journalLookupMigration},
		{"favorite submission status", submissionMigration},
		{"separate submission records", submissionsMigration},
		{"journal evidence", journalEvidenceMigration},
		{"previous ISSNs", previousISSNsMigration},
		{"impact factor reviews", impactFactorReviewMigration},
		{"journal abbreviation aliases", journalAbbrAliasesMigration},
	}
	if version == len(steps)+1 {
		return nil
	}
	if version < 0 || version > len(steps)+1 {
		return fmt.Errorf("unsupported database version %d", version)
	}
	if version == 0 {
		if err := migrateLegacy(tx, baseline); err != nil {
			return err
		}
		version = 1
	}
	for _, step := range steps[version-1:] {
		if _, err := tx.Exec(step.sql); err != nil {
			return fmt.Errorf("migrate %s: %w", step.name, err)
		}
	}
	return tx.Commit()
}

//go:embed migrations/002_journal_lookup.sql
var journalLookupMigration string

//go:embed migrations/003_submission_status.sql
var submissionMigration string

//go:embed migrations/004_submissions.sql
var submissionsMigration string

//go:embed migrations/005_journal_evidence.sql
var journalEvidenceMigration string

//go:embed migrations/006_previous_issns.sql
var previousISSNsMigration string

//go:embed migrations/007_impact_factor_review.sql
var impactFactorReviewMigration string

//go:embed migrations/008_journal_abbr_aliases.sql
var journalAbbrAliasesMigration string

func migrateLegacy(tx *sql.Tx, baseline string) error {
	if _, err := tx.Exec(baseline); err != nil {
		return err
	}
	// Version-zero databases may already contain any subset of the legacy columns.
	for _, col := range []struct{ table, definition string }{
		{"favorites", "tags TEXT NOT NULL DEFAULT '[]'"},
		{"favorites", "user_id INTEGER REFERENCES users(id) ON DELETE CASCADE"},
		{"entries", "is_ccf INTEGER NOT NULL DEFAULT 1"},
		{"entries", "catalog_source TEXT NOT NULL DEFAULT 'ccf'"},
		{"entries", "inclusion_reason TEXT NOT NULL DEFAULT 'CCF推荐目录'"},
		{"entries", "last_scraped_at DATETIME"}, {"entries", "last_scrape_error TEXT"},
		{"entries", "ccf_relations TEXT"}, {"entries", "wos_status TEXT"},
		{"entries", "wos_reason TEXT"}, {"entries", "journal_abbr TEXT"},
	} {
		var exists bool
		name, _, _ := strings.Cut(col.definition, " ")
		if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM pragma_table_info(?) WHERE name = ?)", col.table, name).Scan(&exists); err != nil {
			return err
		}
		if !exists {
			if _, err := tx.Exec("ALTER TABLE " + col.table + " ADD COLUMN " + col.definition); err != nil {
				return err
			}
		}
	}
	if _, err := tx.Exec(personalDataMigration); err != nil {
		return fmt.Errorf("migrate personal data: %w", err)
	}
	return nil
}
