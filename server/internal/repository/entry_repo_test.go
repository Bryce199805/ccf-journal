package repository

import (
	"database/sql"
	"os"
	"testing"

	"ccf-directory/internal/model"
	_ "github.com/mattn/go-sqlite3"
)

func TestDomainAndLevelMustMatchSameRelation(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec(string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec(`INSERT INTO entries(type, ccf_domain, ccf_level, ccf_abbr, ccf_full, ccf_relations)
		VALUES ('journal', 'Networks', 'A', 'MULTI', 'Multiple Domains', '[{"domain":"Networks","level":"A"},{"domain":"Security","level":"B"}]')`); err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(database)
	if _, _, err := repo.List(&model.ListQuery{Favorites: true}); err != ErrFavoriteOwnerRequired {
		t.Fatalf("unexpected ownerless favorites result: %v", err)
	}
	for _, testcase := range []struct {
		domain, level string
		count         int64
	}{
		{"Security", "B", 1}, {"Security", "A", 0}, {"Networks", "A", 1},
		{"Security", "", 1}, {"", "B", 1}, {"Networks,Security", "B", 1},
	} {
		items, count, err := repo.List(&model.ListQuery{Domain: testcase.domain, Level: testcase.level, Page: 1, PerPage: 10})
		if err != nil {
			t.Fatal(err)
		}
		if count != testcase.count {
			t.Fatalf("domain=%s level=%s: got %d want %d", testcase.domain, testcase.level, count, testcase.count)
		}
		if count > 0 && (len(items) != 1 || items[0].CCFRelations == nil) {
			t.Fatal("list lost multi-domain relations")
		}
	}
	if _, err := database.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,is_ccf,catalog_source)
		VALUES ('journal','','','','Archived',0,'historical_ccf'), ('journal','','','','Non-CCF',0,'cas-computer-science-1-2')`); err != nil {
		t.Fatal(err)
	}
	items, count, err := repo.List(&model.ListQuery{Catalog: "non_ccf", Page: 1, PerPage: 10})
	if err != nil {
		t.Fatal(err)
	}
	if count != 1 || items[0].CatalogSource == "historical_ccf" {
		t.Fatal("historical CCF entries were mixed into the curated Non-CCF catalog")
	}
	_, count, err = repo.List(&model.ListQuery{Page: 1, PerPage: 10})
	if err != nil {
		t.Fatal(err)
	}
	if count != 2 {
		t.Fatalf("normal browsing included archived rows: %d", count)
	}
	stats, err := repo.GetStats()
	if err != nil {
		t.Fatal(err)
	}
	if stats.ByDomain["Security"] != 1 || stats.ByDomain["Networks"] != 1 || stats.ByLevel["B"] != 1 || stats.ByLevel["A"] != 1 {
		t.Fatalf("overlapping memberships counted incorrectly: %+v", stats)
	}
	if stats.TotalJournals != 2 || stats.NonCCFJournals != 1 {
		t.Fatal("catalog totals included archived rows")
	}
}

func TestDisplayAndCatalogAbbreviationsRemainSearchable(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec(string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,journal_abbr)
		VALUES ('journal','AI','A','TR','Robotics','T-RO'), ('journal','AI','A','ZZ','Other','ABC')`); err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(database)
	for _, term := range []string{"TR", "T-RO", " tro ", "T RO"} {
		items, count, err := repo.List(&model.ListQuery{Q: term, Page: 1, PerPage: 20})
		if err != nil || count != 1 || items[0].CCFAbbr != "TR" || *items[0].JournalAbbr != "T-RO" {
			t.Fatalf("abbreviation lookup %q: %+v, %v", term, items, err)
		}
	}
	items, _, err := repo.List(&model.ListQuery{Sort: "name", Page: 1, PerPage: 20})
	if err != nil || len(items) != 2 || *items[0].JournalAbbr != "ABC" {
		t.Fatalf("display order: %+v, %v", items, err)
	}
}

func TestSearchRelevanceBeforePagination(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,journal_abbr,impact_factor,issn,eissn)
		VALUES ('journal','AI','A','A','Control','A',20,'',''),
		       ('journal','AI','A','B','TRO','B',12,'',''),
		       ('journal','AI','C','TROS','Other','TROS',10,'',''),
		       ('journal','AI','C','TR','Robotics','T-RO',3,'0162-8828','0123-456X'),
		       ('journal','AI','C','TRO','Example','TRO',1,'','')`); err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(db)
	for _, tc := range []struct {
		q, sort     string
		page, total int
		want        string
	}{
		{"tro", "", 1, 5, "TRO"}, {"tro", "", 2, 5, "T-RO"}, {"tro", "", 3, 5, "B"},
		{"tro", "", 4, 5, "TROS"}, {"tro", "impact_factor", 1, 5, "A"},
		{"01628828", "", 1, 1, "T-RO"}, {"0123 456x", "", 1, 1, "T-RO"},
	} {
		items, count, err := repo.List(&model.ListQuery{Type: "journal", Q: tc.q, Sort: tc.sort, Page: tc.page, PerPage: 1})
		if err != nil || int(count) != tc.total || len(items) != 1 || *items[0].JournalAbbr != tc.want {
			t.Fatalf("%+v: %v %d %+v", tc, err, count, items)
		}
	}
}
