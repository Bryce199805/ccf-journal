package db

import (
	"database/sql"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	_ "github.com/mattn/go-sqlite3"
)

func TestRetiredProviderIdentityCannotReplaceItsSuccessorOrPersonalReferences(t *testing.T) {
	database, err := sql.Open("sqlite3", filepath.Join(t.TempDir(), "retirement.db")+"?_foreign_keys=1")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	input := filepath.Join(t.TempDir(), "import.json")
	write := func(data ImportData) error {
		t.Helper()
		payload, err := json.Marshal(data)
		if err != nil {
			return err
		}
		if err := os.WriteFile(input, payload, 0600); err != nil {
			return err
		}
		return ImportFromJSON(database, input)
	}
	if err := write(ImportData{Journals: []JournalImport{{
		CCFFull: "Current Journal", Name: "Previous Journal", JournalID: "old",
		ISSN: "1532-060X", ImpactFactor: "9", CCFLevel: "C",
	}}}); err != nil {
		t.Fatal(err)
	}
	var oldID int
	if err := database.QueryRow("SELECT id FROM entries WHERE journalid = 'old'").Scan(&oldID); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec("INSERT INTO favorites(device_id, entry_id) VALUES ('device', ?)", oldID); err != nil {
		t.Fatal(err)
	}
	retirement := JournalIdentityRetirement{
		JournalID: "old", ISSN: "1532-060X", ExpectedName: "Previous Journal",
		LegacyFull: "Previous Journal", SuccessorFull: "Current Journal", SuccessorISSN: "2047-7473",
		Reason: "Predecessor retained separately from the current serial",
	}
	packet := ImportData{JournalCatalogComplete: true,
		RetiredJournalIdentities: []JournalIdentityRetirement{retirement},
		Journals: []JournalImport{{CCFFull: "Current Journal", Name: "Current Journal", JournalID: "new",
			ISSN: "2047-7473", EISSN: "2047-7481", ImpactFactor: "2", CCFLevel: "C"}},
	}
	for i := 0; i < 2; i++ {
		if err := write(packet); err != nil {
			t.Fatal(err)
		}
	}
	var keptID, currentID, count int
	var legacyTitle, legacySource string
	var oldIF, currentIF float64
	if err := database.QueryRow(`SELECT entries.id, ccf_full, catalog_source, impact_factor
		FROM favorites JOIN entries ON entries.id = entry_id WHERE device_id = 'device'`).
		Scan(&keptID, &legacyTitle, &legacySource, &oldIF); err != nil {
		t.Fatal(err)
	}
	if keptID != oldID || legacyTitle != "Previous Journal" || legacySource != "historical_ccf" || oldIF != 9 {
		t.Fatal("retirement changed the predecessor or its personal references")
	}
	if err := database.QueryRow("SELECT id, impact_factor FROM entries WHERE journalid = 'new' AND is_ccf = 1").Scan(&currentID, &currentIF); err != nil {
		t.Fatal(err)
	}
	if currentID == oldID || currentIF != 2 {
		t.Fatal("current serial reused predecessor identity or metrics")
	}
	if err := database.QueryRow("SELECT count(*) FROM entries").Scan(&count); err != nil || count != 2 {
		t.Fatalf("retirement import was not idempotent: %d, %v", count, err)
	}
	packet.Journals[0].ISSN = "different-serial"
	packet.Journals[0].ImpactFactor = "999"
	if err := write(packet); err == nil {
		t.Fatal("retirement accepted a replacement without the verified current serial")
	}
	if err := database.QueryRow("SELECT impact_factor FROM entries WHERE id = ?", currentID).Scan(&currentIF); err != nil || currentIF != 2 {
		t.Fatal("failed retirement import changed the current journal")
	}
}

func TestImportedMetricNumbers(t *testing.T) {
	for _, raw := range []any{"NaN", "Inf", "-Inf", "2.4 points", "1,500", "~1", nil} {
		if toFloat64(raw) != nil || toInt(raw) != nil {
			t.Fatalf("accepted malformed metric %v", raw)
		}
	}
	if toInt(1.4) != nil || toInt("2.3") != nil || *toInt(" 0 ") != 0 || *toFloat64(" 1.4 ") != 1.4 {
		t.Fatal("invalid numeric conversion")
	}
	for _, status := range []string{"not_indexed", "partition_unavailable"} {
		if importedIF(JournalImport{ImpactFactor: "0.000", WoSStatus: status}) != nil {
			t.Fatal("missing IF was treated as zero")
		}
	}
	for _, j := range []JournalImport{
		{ImpactFactor: 0.0, WoSZone: "2区"},
		{ImpactFactor: "0.000", WoSStatus: "source_missing"},
		{ImpactFactor: "0.000", WoSStatus: "not_indexed", JIF: []any{map[string]any{"quartile": "Q4"}}},
		{ImpactFactor: "1.1", WoSStatus: "not_indexed"},
	} {
		if importedIF(j) == nil {
			t.Fatalf("lost metric %v for %q", j.ImpactFactor, j.WoSStatus)
		}
	}
}

func TestImportSupportsLegacyAndCurrentJournalData(t *testing.T) {
	database, err := sql.Open("sqlite3", filepath.Join(t.TempDir(), "test.db")+"?_foreign_keys=1")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()

	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}

	input := filepath.Join(t.TempDir(), "import.json")
	payload := `{
      "journals": [
        {"ccfDomain":"AI","ccfLevel":"A","ccfAbbr":"OLD","ccfFull":"Old Journal","impactFactor":"1.2"},
        {"ccfDomain":"AI","ccfLevel":"B","ccfAbbr":"NEW","ccfFull":"New Journal","journalid":"101","name":"NEW JOURNAL","journalAbbr":"NEW J","fetchedAt":"2026-09-03T00:00:00Z","wosZone":"","wosStatus":"not_indexed","wosReason":"not_in_latest_jcr","ccfRelations":[{"domain":"AI","level":"B","abbr":"NEW","full":"New Journal"}]}
      ],
      "conferences": [
        {"domain":"AI","level":"A","abbr":"CONF","full":"Conference","publisher":"ACM","url":"https://example.invalid/conf"}
      ]
    }`
	if err := os.WriteFile(input, []byte(payload), 0600); err != nil {
		t.Fatal(err)
	}
	if err := ImportFromJSON(database, input); err != nil {
		t.Fatal(err)
	}

	var status, reason, scrapedAt, relations string
	if err := database.QueryRow(
		"SELECT wos_status, wos_reason, last_scraped_at, ccf_relations FROM entries WHERE journalid = '101'",
	).Scan(&status, &reason, &scrapedAt, &relations); err != nil {
		t.Fatal(err)
	}
	if status != "not_indexed" || reason != "not_in_latest_jcr" {
		t.Fatalf("unexpected WOS state: %q %q", status, reason)
	}
	if scrapedAt != "2026-09-03T00:00:00Z" {
		t.Fatalf("fetchedAt compatibility failed: %q", scrapedAt)
	}
	if relations == "" || relations == "null" {
		t.Fatal("CCF relations were not preserved")
	}
	var journalAbbr string
	if err := database.QueryRow("SELECT journal_abbr FROM entries WHERE journalid = '101'").Scan(&journalAbbr); err != nil {
		t.Fatal(err)
	}
	if journalAbbr != "NEW J" {
		t.Fatalf("journal abbreviation was not preserved: %q", journalAbbr)
	}

	var entryType string
	var isCCF int
	var source, inclusion string
	if err := database.QueryRow(
		"SELECT type, is_ccf, catalog_source, inclusion_reason FROM entries WHERE ccf_abbr = 'CONF'",
	).Scan(&entryType, &isCCF, &source, &inclusion); err != nil {
		t.Fatal(err)
	}
	if entryType != "conference" || isCCF != 1 || source != "ccf" || inclusion != "CCF推荐目录" {
		t.Fatalf("conference compatibility failed: %q %d %q %q", entryType, isCCF, source, inclusion)
	}
}

func TestCompleteCatalogPreservesEntryIDsAndRetiresRemovedMembership(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	input := filepath.Join(t.TempDir(), "import.json")
	write := func(data ImportData) {
		t.Helper()
		payload, err := json.Marshal(data)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(input, payload, 0600); err != nil {
			t.Fatal(err)
		}
		if err := ImportFromJSON(database, input); err != nil {
			t.Fatal(err)
		}
	}
	write(ImportData{Journals: []JournalImport{
		{CCFAbbr: "KEEP", CCFFull: "Kept Journal", CCFLevel: "C"},
		{CCFAbbr: "DROP", CCFFull: "Removed Journal", CCFLevel: "A"},
	}})
	if _, err := database.Exec(`INSERT INTO favorites(device_id, entry_id) SELECT 'device', id FROM entries`); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		write(ImportData{JournalCatalogComplete: true, Journals: []JournalImport{
			{CCFAbbr: "KEEP", CCFFull: "Kept Journal", CCFLevel: "B"},
			{CCFFull: "Journal Without Abbreviation", CCFLevel: "C"},
			{CCFAbbr: "CC", CCFFull: "Computer Communications", CCFLevel: "C"},
			{CCFAbbr: "CC", CCFFull: "Computational Complexity", CCFLevel: "B"},
		}})
	}
	var count int
	if err := database.QueryRow(`SELECT count(*) FROM entries`).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 5 {
		t.Fatalf("repeated import created duplicates: %d", count)
	}
	if err := database.QueryRow(`SELECT count(*) FROM favorites JOIN entries ON entry_id = entries.id WHERE (ccf_abbr = 'KEEP' AND ccf_level = 'B' AND is_ccf = 1) OR (ccf_abbr = 'DROP' AND is_ccf = 0)`).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 2 {
		t.Fatal("favorite IDs or current membership were not preserved")
	}

	// A newly inserted placeholder can coexist with an old, renamed record until
	// its provider identity is resolved. Only the updated canonical ID is current.
	if _, err := database.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,journalid)
		VALUES ('journal','Old','A','OLD','Old Name','999')`); err != nil {
		t.Fatal(err)
	}
	write(ImportData{JournalCatalogComplete: true, Journals: []JournalImport{
		{CCFFull: "Journal Without Abbreviation", CCFLevel: "C", JournalID: "999"},
	}})
	if err := database.QueryRow(`SELECT count(*) FROM entries WHERE type='journal' AND is_ccf=1`).Scan(&count); err != nil {
		t.Fatal(err)
	}
	if count != 1 {
		t.Fatalf("resolved placeholder left duplicate CCF memberships: %d", count)
	}
	var identity string
	if err := database.QueryRow(`SELECT journalid FROM entries WHERE is_ccf=1 AND type='journal'`).Scan(&identity); err != nil {
		t.Fatal(err)
	}
	if identity != "999" {
		t.Fatal("resolved journal did not preserve its provider identity")
	}
}

func TestImportConflictsAndUnchangedRows(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	database.SetMaxOpenConns(1)
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "catalog.json")
	load := func(packet ImportData) error {
		payload, err := json.Marshal(packet)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, payload, 0600); err != nil {
			t.Fatal(err)
		}
		return ImportFromJSON(database, path)
	}
	alpha := JournalImport{CCFFull: "Alpha", JournalID: "101", ISSN: "1111-1111"}
	beta := JournalImport{CCFFull: "Beta", JournalID: "202", ISSN: "2222-2222"}
	packet := ImportData{JournalCatalogComplete: true, Journals: []JournalImport{alpha, beta}, Conferences: []ConferenceImport{{Abbr: "C", Full: "Conf"}}}
	if err := load(packet); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec("CREATE TRIGGER reject_rewrites BEFORE UPDATE ON entries BEGIN SELECT RAISE(ABORT,'unexpected write'); END"); err != nil {
		t.Fatal(err)
	}
	if err := load(packet); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec("DROP TRIGGER reject_rewrites; INSERT INTO favorites(device_id,entry_id) SELECT 'device',id FROM entries WHERE journalid='101'"); err != nil {
		t.Fatal(err)
	}
	for _, conferences := range [][]ConferenceImport{
		{{Abbr: "C", Full: "Another Conference"}},
		{{Abbr: "OTHER", Full: "Conf"}},
		{{Abbr: "D", Full: "First"}, {Abbr: " d ", Full: "Second"}},
		{{Full: "Missing abbreviation"}},
	} {
		if err := load(ImportData{Conferences: conferences}); err == nil {
			t.Fatal("accepted conflicting conference identity")
		}
		var count int
		var title string
		if err := database.QueryRow("SELECT count(*), min(ccf_full) FROM entries WHERE type='conference'").Scan(&count, &title); err != nil || count != 1 || title != "Conf" {
			t.Fatalf("conference conflict was not rolled back: %d %q %v", count, title, err)
		}
	}
	for _, conflict := range []JournalImport{
		{CCFFull: "Beta", JournalID: "101", ISSN: beta.ISSN},
		{CCFFull: "Beta", JournalID: "101"},
		{CCFFull: "Alpha", JournalID: "unknown", ISSN: "3333-3333"},
	} {
		if err := load(ImportData{Journals: []JournalImport{{CCFFull: "Prior insert"}, conflict}}); err == nil {
			t.Fatal("accepted conflicting identity")
		}
		var count int
		if err := database.QueryRow("SELECT count(*) FROM entries").Scan(&count); err != nil || count != 3 {
			t.Fatalf("partial import: %d %v", count, err)
		}
		var title string
		if err := database.QueryRow("SELECT ccf_full FROM entries JOIN favorites ON entry_id=entries.id").Scan(&title); err != nil || title != "Alpha" {
			t.Fatalf("favorite changed: %s %v", title, err)
		}
	}
}

func TestRejectedNonCCFIsArchivedWithoutRemovingReferences(t *testing.T) {
	database, err := sql.Open("sqlite3", filepath.Join(t.TempDir(), "catalog.db")+"?_foreign_keys=1")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	_, err = database.Exec(`INSERT INTO entries(type,ccf_full,ccf_abbr,ccf_level,ccf_domain,journalid,is_ccf,catalog_source)
	VALUES ('journal','Rejected','R','','','123',0,'letpub');
	INSERT INTO favorites(device_id,entry_id) VALUES ('guest',1)`)
	if err != nil {
		t.Fatal(err)
	}
	file := filepath.Join(t.TempDir(), "data.json")
	if err := os.WriteFile(file, []byte(`{"rejectedNonCCF":["123"]}`), 0600); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if err := ImportFromJSON(database, file); err != nil {
			t.Fatal(err)
		}
	}
	var count int
	if err := database.QueryRow(`SELECT COUNT(*) FROM entries e JOIN favorites f ON e.id=f.entry_id WHERE e.catalog_source='historical_non_ccf'`).Scan(&count); err != nil || count != 1 {
		t.Fatalf("archived favorite: %d, %v", count, err)
	}
}

func TestSelectLatestCASAndPreserveEvidence(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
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
	file := filepath.Join(t.TempDir(), "import.json")
	data := `{"journals":[{"ccfFull":"Annual","cas2025":{"bigZone":"1区","isTop":true},
	"casPartitions":{"2027":{"bigZone":"3区"},"2024":{"bigZone":"4区"},"other":{"bigZone":"1区"}},
	"latestCASYear":"2025","latestCAS":{"bigZone":"1区"},
	"journalAbbr":"A","journalAbbrSource":"community","journalAbbrSourceUrl":"https://example.com/ref","journalAbbrAliases":["AN"],
	"partitionCheckedAt":"2026-12-29T00:00:00Z","impactFactor":"4.5",
	"impactFactorReview":{"edition":2026,"previous":3.4,"checkedAt":"2026-12-28T23:00:00Z","sourceUrl":"https://example.org/report#page=2"}}]}`
	if err := os.WriteFile(file, []byte(data), 0600); err != nil {
		t.Fatal(err)
	}
	if err := ImportFromJSON(db, file); err != nil {
		t.Fatal(err)
	}
	var ok bool
	if err := db.QueryRow(`SELECT latest_cas_year='2027' AND json_extract(latest_cas,'$.bigZone')='3区'
		AND json_extract(cas2025,'$.bigZone')='1区' AND json_extract(cas_partitions,'$."2024".bigZone')='4区'
		AND json_extract(cas_partitions,'$.other') IS NULL AND journal_abbr_source='community'
		AND journal_abbr_source_url='https://example.com/ref' AND partition_checked_at='2026-12-29T00:00:00Z'
		AND json_extract(journal_abbr_aliases,'$[0]')='AN'
		AND json_extract(impact_factor_review,'$.edition')=2026 AND json_extract(impact_factor_review,'$.previous')=3.4
		FROM entries WHERE ccf_full='Annual'`).Scan(&ok); err != nil || !ok {
		t.Fatalf("inconsistent partition data: %v %v", ok, err)
	}
}

func TestImportedJournalAliasesMustBeDistinct(t *testing.T) {
	j := JournalImport{JournalID: "1", CCFAbbr: "TR", JournalAbbr: "T-RO"}
	for _, aliases := range [][]string{nil, {"OLD", "ex"}} {
		j.JournalAbbrAliases = aliases
		if err := validateMembership(ImportData{Journals: []JournalImport{j}}, nil); err != nil {
			t.Fatal(err)
		}
	}
	for _, aliases := range [][]string{{""}, {"-."}, {" tro"}, {"T.R.O."}, {"t r"}, {"OLD", "O-ld"}} {
		j.JournalAbbrAliases = aliases
		if err := validateMembership(ImportData{Journals: []JournalImport{j}}, nil); err == nil {
			t.Fatalf("accepted aliases %q", aliases)
		}
	}
	j.JournalAbbr, j.JournalAbbrAliases = "", []string{"OLD"}
	if err := validateMembership(ImportData{Journals: []JournalImport{j}}, nil); err == nil {
		t.Fatal("accepted alias without a display abbreviation")
	}
}

func TestImportedImpactFactorReviewIsOptionalAndRequiresAUsableReference(t *testing.T) {
	var data ImportData
	if err := json.Unmarshal([]byte(`{"journals":[{"impactFactor":"3.5","impactFactorReview":{"edition":2026,
		"previous":2.5,"checkedAt":"2026-12-29T00:00:00Z","sourceUrl":"https://example.com/report"}},{}]}`), &data); err != nil {
		t.Fatal(err)
	}
	if err := validateMembership(data, nil); err != nil {
		t.Fatal(err)
	}
	for _, value := range []string{"", "0.000", "NaN", "3.5x"} {
		data.Journals[0].ImpactFactor = value
		if err := validateMembership(data, nil); err == nil {
			t.Fatalf("accepted invalid IF %q", value)
		}
	}
	data.Journals[0].ImpactFactor = "3.5"
	review := data.Journals[0].ImpactFactorReview
	review.Edition = 2027
	if err := validateMembership(data, nil); err == nil {
		t.Fatal("unpublished edition")
	}
	review.Edition = 2026
	for _, source := range []string{"javascript:void(0)", "/relative", "https://user@host/path", "http://example.org/"} {
		review.SourceURL = source
		if err := validateMembership(data, nil); err == nil {
			t.Fatalf("accepted %q", source)
		}
	}
}

func TestNamesakeCorrectionKeepsReferencesAndDetachesCatalogLinks(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	legacy := JournalImport{CCFFull: "Science and Technology", Name: "Science & Technology", CCFAbbr: "ST", CCFUrl: "https://example.org/st", CCFPublisher: "Example",
		CCFDomain: "AI", CCFLevel: "B", JournalID: "500", ISSN: "1111-2222", EISSN: "2222-3333", JournalAbbr: "ST", JournalAbbrSource: "ccf", ImpactFactor: "0.7"}
	if err := importCatalog(database, ImportData{Journals: []JournalImport{legacy}}, nil); err != nil {
		t.Fatal(err)
	}
	if _, err = database.Exec(`INSERT INTO favorites(device_id,entry_id,tags) VALUES ('a',1,'["saved"]');
		INSERT INTO submissions(device_id,entry_id,status) VALUES ('a',1,'已投稿');
		INSERT INTO notes(device_id,entry_id,content) VALUES ('a',1,'my note')`); err != nil {
		t.Fatal(err)
	}
	replacement := JournalImport{JournalID: "600", ISSN: "4444-5555", CCFFull: legacy.CCFFull, Name: legacy.CCFFull, CCFLevel: "B", CCFAbbr: "ST"}
	rule := JournalIdentityRetirement{Kind: "same_title_mismatch", JournalID: legacy.JournalID, ISSN: legacy.ISSN, EISSN: "9999-9999",
		ExpectedName: legacy.Name, LegacyFull: "Science & Technology (independent)", SuccessorFull: replacement.CCFFull, SuccessorISSN: replacement.ISSN}
	current := ImportData{JournalCatalogComplete: true, Journals: []JournalImport{replacement}, RetiredJournalIdentities: []JournalIdentityRetirement{rule}}
	if err := importCatalog(database, current, nil); err == nil {
		t.Fatal("accepted contradictory eISSN")
	}
	current.RetiredJournalIdentities[0].EISSN = legacy.EISSN
	for i := 0; i < 2; i++ {
		if err := importCatalog(database, current, nil); err != nil {
			t.Fatal(err)
		}
	}
	var count int
	err = database.QueryRow(`SELECT count(*) FROM entries e
		JOIN favorites f ON e.id=f.entry_id JOIN submissions s ON e.id=s.entry_id JOIN notes n ON n.entry_id=e.id
		WHERE e.id=1 AND e.journalid='500' AND e.is_ccf=0 AND e.catalog_source='historical_ccf'
		AND e.ccf_url='' AND e.ccf_level='' AND e.ccf_domain='' AND e.ccf_abbr='' AND e.journal_abbr IS NULL
		AND e.impact_factor=0.7 AND f.tags='["saved"]' AND s.status='已投稿' AND n.content='my note'`).Scan(&count)
	if err != nil || count != 1 {
		t.Fatalf("lost the namesake snapshot or references: count %d, err %v", count, err)
	}
	err = database.QueryRow("SELECT count(*) FROM entries WHERE is_ccf=1 AND journalid='600' AND impact_factor IS NULL").Scan(&count)
	if err != nil || count != 1 {
		t.Fatalf("unexpected replacement: count %d, err %v", count, err)
	}
}
