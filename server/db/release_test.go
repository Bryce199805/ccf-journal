package db

import (
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	_ "github.com/mattn/go-sqlite3"
)

func testRelease(t *testing.T, nonCCF []string, retired []string, impact string) []byte {
	t.Helper()
	digest := sha256.Sum256([]byte("AI\tA\tJournal\tJ"))
	official, other := true, false
	data := ImportData{
		JournalCatalogComplete: true, RejectedNonCCF: retired, Conferences: []ConferenceImport{},
		JournalCatalog: json.RawMessage(fmt.Sprintf(`{"pdfAudit":{"uniqueJournalTitles":1,"verifiedRelations":1,"relationsSha256":"%x"}}`, digest)),
		Journals: []JournalImport{{JournalID: "1", CCFFull: "Journal", CCFAbbr: "J", CCFDomain: "AI", CCFLevel: "A", IsCCF: &official,
			ImpactFactor: impact, CCFRelations: []map[string]string{{"domain": "AI", "level": "A", "full": "Journal", "abbr": "J"}}}},
	}
	for _, id := range nonCCF {
		data.Journals = append(data.Journals, JournalImport{JournalID: id, Name: "Other " + id, IsCCF: &other, CatalogSource: "non_ccf"})
	}
	raw, err := json.Marshal(data)
	if err != nil {
		t.Fatal(err)
	}
	counts := ReleaseCounts{Journals: len(data.Journals), CCF: 1, NonCCF: len(nonCCF), Retirements: len(retired)}
	info := ReleaseInfo{Format: "ccf-directory/v1", SHA256: fmt.Sprintf("%x", sha256.Sum256(raw)), CreatedAt: time.Unix(1700000000, 0).UTC(), Counts: counts}
	packet, err := json.Marshal(struct {
		ReleaseInfo
		Payload json.RawMessage `json:"payload"`
	}{info, raw})
	if err != nil {
		t.Fatal(err)
	}
	return packet
}

func TestCatalogPacketValidation(t *testing.T) {
	valid := string(testRelease(t, []string{"2"}, []string{}, "2"))
	for _, bad := range []string{
		"{}", strings.Replace(valid, "ccf-directory/v1", "ccf-directory/v2", 1),
		strings.Replace(valid, `"journals":2`, `"journals":1`, 1),
		strings.Replace(valid, `"impactFactor":"2"`, `"impactFactor":"8"`, 1),
		string(testRelease(t, []string{"2"}, nil, "2")),
		string(testRelease(t, []string{"2"}, []string{"2"}, "2")),
		string(testRelease(t, []string{"2", "2"}, []string{}, "2")),
	} {
		if _, _, err := decodeRelease([]byte(bad)); err == nil {
			t.Fatalf("accepted damaged release %s", bad)
		}
	}
}

func TestPreviewUsesCommittedWALStateWithoutTouchingTheInstallation(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "catalog.json")
	database := filepath.Join(dir, "live catalog #1.db")
	write := func(packet []byte) {
		t.Helper()
		if err := os.WriteFile(file, packet, 0600); err != nil {
			t.Fatal(err)
		}
	}
	write(testRelease(t, []string{"2"}, []string{}, "1"))
	if _, err := CheckReleaseAgainst(file, database, "schema.sql"); err == nil {
		t.Fatal("preflight accepted a missing installation")
	}
	if _, err := os.Stat(database); !os.IsNotExist(err) {
		t.Fatalf("preflight created an application database: %v", err)
	}
	live, err := sql.Open("sqlite3", database+"?_journal_mode=WAL&_foreign_keys=1")
	if err != nil {
		t.Fatal(err)
	}
	defer live.Close()
	live.SetMaxOpenConns(1)
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(live, string(schema)); err != nil {
		t.Fatal(err)
	}
	current, err := SyncCatalog(live, "", file)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := live.Exec(`INSERT INTO notes(device_id,entry_id,content) SELECT 'device',id,'keep' FROM entries WHERE journalid='2'`); err != nil {
		t.Fatal(err)
	}

	// An incomplete retirement cannot be detected by the standalone decoder.
	write(testRelease(t, nil, []string{}, "2"))
	if _, err := CheckRelease(file); err != nil {
		t.Fatal(err)
	}
	if _, err := CheckReleaseAgainst(file, database, "schema.sql"); err == nil || !strings.Contains(err.Error(), "retirements") {
		t.Fatalf("expected current catalog conflict: %v", err)
	}
	write(testRelease(t, []string{"3"}, []string{"2"}, "3"))
	expected, err := CheckRelease(file)
	if err != nil {
		t.Fatal(err)
	}
	// A separate personal write can remain open throughout the preview.
	tx, err := live.Begin()
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err := tx.Exec("UPDATE notes SET content='pending'"); err != nil {
		t.Fatal(err)
	}
	got, err := CheckReleaseAgainst(file, database, "schema.sql")
	if err != nil || got != expected {
		t.Fatalf("preview %q, want %q: %v", got, expected, err)
	}
	if err := tx.Rollback(); err != nil {
		t.Fatal(err)
	}
	var ok bool
	err = live.QueryRow(`SELECT (SELECT count(*) FROM entries)=2
		AND (SELECT impact_factor FROM entries WHERE journalid='1')=1
		AND (SELECT content FROM notes JOIN entries ON entry_id=entries.id WHERE journalid='2')='keep'
		AND (SELECT json_extract(value,'$.sha256') FROM catalog_metadata WHERE key='active_release')=?`,
		current.Active.SHA256).Scan(&ok)
	if err != nil || !ok {
		t.Fatalf("preview changed live data: %v", err)
	}
}

func TestCatalogUpgradeRemovalAndRollback(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:?_foreign_keys=on")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	legacy, release := filepath.Join(dir, "legacy.json"), filepath.Join(dir, "catalog.json")
	write := func(file string, packet []byte) {
		t.Helper()
		if err := os.WriteFile(file, packet, 0600); err != nil {
			t.Fatal(err)
		}
	}
	sync := func(want string) CatalogStatus {
		t.Helper()
		s, err := SyncCatalog(db, legacy, release)
		if (err != nil) != (want == "stale") || s.State != want {
			t.Fatalf("state=%+v want %s: %v", s, want, err)
		}
		return s
	}
	check := func(want int, impact float64) {
		t.Helper()
		var got int
		var actual float64
		err := db.QueryRow(`SELECT count(*),max(impact_factor) FROM entries WHERE catalog_source NOT IN ('historical_ccf','historical_non_ccf')`).Scan(&got, &actual)
		if err != nil || got != want || actual != impact {
			t.Fatalf("catalog %d %f: %v", got, actual, err)
		}
	}
	write(legacy, []byte(`{"journals":[{"journalid":"1","ccfFull":"Journal","impactFactor":"1"}]}`))
	sync("legacy")
	check(1, 1)
	first := testRelease(t, []string{"2"}, []string{}, "2")
	write(release, first)
	digest, err := CheckRelease(release)
	if err != nil {
		t.Fatal(err)
	}
	before := sync("current")
	if before.Active.SHA256 != digest {
		t.Fatal("preflight digest mismatch")
	}
	check(2, 2)
	if err := os.Rename(release, release+".disabled"); err != nil {
		t.Fatal(err)
	}
	sync("stale")
	check(2, 2)
	write(release, []byte("partial upload"))
	if _, err := CheckRelease(release); err == nil {
		t.Fatal("invalid upload passed preflight")
	}
	sync("stale")
	write(release, testRelease(t, nil, []string{}, "99"))
	stale := sync("stale")
	if stale.Active == nil || stale.Active.SHA256 != before.Active.SHA256 {
		t.Fatal("failed import changed active version")
	}
	check(2, 2)
	write(release, testRelease(t, []string{"3"}, []string{"2"}, "3"))
	sync("current")
	sync("current")
	check(2, 3)
	if _, err := db.Exec(`INSERT INTO favorites(device_id,entry_id) SELECT 'device',id FROM entries WHERE journalid='3'`); err != nil {
		t.Fatal(err)
	}
	write(release, first)
	sync("current")
	check(2, 2)
	var id string
	if err := db.QueryRow(`SELECT journalid FROM favorites JOIN entries ON entry_id=entries.id WHERE catalog_source='historical_non_ccf'`).Scan(&id); err != nil || id != "3" {
		t.Fatalf("favorite changed: %s %v", id, err)
	}
}
