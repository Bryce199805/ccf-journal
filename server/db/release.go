package db

import (
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Counts describe the incoming snapshot. Extra legacy conferences are kept,
// since a journal release cannot establish that a conference was retired.
type ReleaseCounts struct {
	Journals    int `json:"journals"`
	CCF         int `json:"ccf"`
	NonCCF      int `json:"nonCCF"`
	Conferences int `json:"conferences"`
	Retirements int `json:"retirements"`
}

type ReleaseInfo struct {
	Format    string        `json:"format"`
	SHA256    string        `json:"sha256"`
	CreatedAt time.Time     `json:"createdAt"`
	Counts    ReleaseCounts `json:"counts"`
}

type CatalogStatus struct {
	State  string       `json:"state"`
	Active *ReleaseInfo `json:"active,omitempty"`
}

func decodeRelease(raw []byte) (ImportData, *ReleaseInfo, error) {
	var bundle struct {
		ReleaseInfo
		Payload json.RawMessage `json:"payload"`
	}
	var data ImportData
	if err := json.Unmarshal(raw, &bundle); err != nil {
		return data, nil, err
	}
	if bundle.Format != "ccf-directory/v1" || bundle.CreatedAt.IsZero() {
		return data, nil, errors.New("unknown catalog format or missing release date")
	}
	if fmt.Sprintf("%x", sha256.Sum256(bundle.Payload)) != bundle.SHA256 {
		return data, nil, errors.New("catalog payload checksum mismatch")
	}
	if err := json.Unmarshal(bundle.Payload, &data); err != nil {
		return data, nil, err
	}
	if !data.JournalCatalogComplete || len(data.JournalCatalog) == 0 || string(data.JournalCatalog) == "null" ||
		data.RejectedNonCCF == nil || data.Conferences == nil {
		return data, nil, errors.New("incomplete catalog release")
	}

	seen := map[string]bool{}
	checkID := func(id string) error {
		n, err := strconv.ParseUint(id, 10, 64)
		if err != nil || n == 0 || strconv.FormatUint(n, 10) != id || seen[id] {
			return fmt.Errorf("invalid, duplicate or retired journal ID %q", id)
		}
		seen[id] = true
		return nil
	}
	counts := ReleaseCounts{Journals: len(data.Journals), Conferences: len(data.Conferences), Retirements: len(data.RejectedNonCCF)}
	for _, j := range data.Journals {
		if j.IsCCF == nil || (!*j.IsCCF && j.JournalID == "") || j.CatalogSource == "historical_non_ccf" || j.CatalogSource == "historical_ccf" {
			return data, nil, errors.New("journal missing membership or identity")
		}
		if *j.IsCCF {
			counts.CCF++
		} else {
			counts.NonCCF++
		}
		if j.JournalID != "" {
			if err := checkID(j.JournalID); err != nil {
				return data, nil, err
			}
		}
	}
	for _, id := range data.RejectedNonCCF {
		if err := checkID(id); err != nil {
			return data, nil, err
		}
	}
	if counts.CCF == 0 || counts != bundle.Counts {
		return data, nil, errors.New("release counts do not match payload")
	}
	return data, &bundle.ReleaseInfo, nil
}

// CheckRelease checks an uploaded file without opening the application DB.
// Import repeats these checks and validates against the installed catalog.
func CheckRelease(path string) (string, error) {
	return checkRelease(path, nil)
}

func checkRelease(path string, preview *sql.DB) (string, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	data, release, err := decodeRelease(raw)
	if err != nil {
		return "", err
	}
	if err := validateMembership(data, nil); err != nil {
		return "", err
	}
	if preview != nil {
		if err := importCatalog(preview, data, release); err != nil {
			return "", fmt.Errorf("catalog incompatible with installed data: %w", err)
		}
	}
	return release.SHA256, nil
}

// CheckReleaseAgainst runs the real import on a snapshot of the public tables.
// Read the two tables in one transaction, including any uncheckpointed WAL data.
// Detach the read-only source before testing changes. No personal rows are copied.
func CheckReleaseAgainst(path, databasePath, schemaPath string) (string, error) {
	schema, err := os.ReadFile(schemaPath)
	if err != nil {
		return "", err
	}
	absolute, err := filepath.Abs(databasePath)
	if err != nil {
		return "", err
	}
	source := url.URL{Scheme: "file", Path: filepath.ToSlash(absolute), RawQuery: "mode=ro"}
	preview, err := sql.Open("sqlite3", ":memory:?_foreign_keys=on")
	if err != nil {
		return "", err
	}
	defer preview.Close()
	preview.SetMaxOpenConns(1)
	if err := Migrate(preview, string(schema)); err != nil {
		return "", err
	}
	if _, err := preview.Exec("ATTACH DATABASE ? AS installed", source.String()); err != nil {
		return "", fmt.Errorf("open installed catalog read-only: %w", err)
	}
	// Explicit column names also support databases upgraded from older layouts.
	columns := "id," + strings.Join(entryImportColumns, ",")
	if _, err := preview.Exec(`BEGIN;
		INSERT INTO main.entries (` + columns + `) SELECT ` + columns + ` FROM installed.entries;
		INSERT INTO main.catalog_metadata(key, value) SELECT key, value FROM installed.catalog_metadata;
		COMMIT;
		DETACH DATABASE installed;`); err != nil {
		return "", fmt.Errorf("copy installed catalog: %w", err)
	}
	return checkRelease(path, preview)
}

// SyncCatalog prefers a mounted bundle. Once a bundle has been installed,
// losing the mount must not silently replace its metrics with an older image.
func SyncCatalog(db *sql.DB, legacyPath, bundlePath string) (CatalogStatus, error) {
	status := CatalogStatus{State: "stale"}
	var stored []byte
	err := db.QueryRow("SELECT value FROM catalog_metadata WHERE key='active_release'").Scan(&stored)
	if err == nil {
		if err := json.Unmarshal(stored, &status.Active); err != nil {
			return status, err
		}
	} else if err != sql.ErrNoRows {
		return status, err
	}

	if bundlePath != "" {
		raw, readErr := os.ReadFile(bundlePath)
		if readErr == nil {
			data, release, err := decodeRelease(raw)
			if err != nil {
				return status, err
			}
			if err := importCatalog(db, data, release); err != nil {
				return status, err
			}
			return CatalogStatus{State: "current", Active: release}, nil
		}
		if !errors.Is(readErr, os.ErrNotExist) {
			return status, readErr
		}
	}
	if status.Active != nil {
		return status, errors.New("previously mounted catalog bundle is missing")
	}
	if err := ImportFromJSON(db, legacyPath); err != nil {
		return status, err
	}
	return CatalogStatus{State: "legacy"}, nil
}

func saveRelease(tx *sql.Tx, release *ReleaseInfo, seen map[int]bool) error {
	var current, previous string
	if err := tx.QueryRow(`SELECT
		COALESCE((SELECT json_extract(value,'$.sha256') FROM catalog_metadata WHERE key='active_release'),''),
		COALESCE((SELECT value FROM catalog_metadata WHERE key='previous_release_sha256'),'')`).Scan(&current, &previous); err != nil {
		return err
	}

	// Only the exact preceding verified snapshot may retire journals added
	// since that snapshot without listing them in its original manifest.
	if release.SHA256 == previous && current != previous {
		ids := make([]int, 0, len(seen))
		for id := range seen {
			ids = append(ids, id)
		}
		encoded, err := json.Marshal(ids)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`UPDATE entries SET catalog_source='historical_non_ccf',
			inclusion_reason='当前回退版本未收录', updated_at=CURRENT_TIMESTAMP
			WHERE type='journal' AND is_ccf=0 AND catalog_source NOT IN ('historical_ccf','historical_non_ccf')
			AND id NOT IN (SELECT value FROM json_each(?))`, string(encoded)); err != nil {
			return err
		}
	}
	var total, ccf int
	if err := tx.QueryRow(`SELECT COUNT(*), COALESCE(SUM(is_ccf),0) FROM entries WHERE type='journal'
		AND catalog_source NOT IN ('historical_ccf','historical_non_ccf')`).Scan(&total, &ccf); err != nil {
		return err
	}
	if total != release.Counts.Journals || ccf != release.Counts.CCF {
		return fmt.Errorf("active journal counts %d/%d differ from release %d/%d, check Non-CCF retirements", total, ccf, release.Counts.Journals, release.Counts.CCF)
	}
	if current != release.SHA256 {
		previous = current
	}
	meta, err := json.Marshal(release)
	if err != nil {
		return err
	}
	_, err = tx.Exec(`INSERT INTO catalog_metadata(key,value) VALUES ('previous_release_sha256',?),('active_release',?)
		ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE value IS NOT excluded.value`, previous, string(meta))
	return err
}
