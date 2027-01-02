package repository

import (
	"database/sql"
	"os"
	"strings"
	"testing"

	dbpkg "ccf-directory/db"
	"ccf-directory/internal/model"
	_ "github.com/mattn/go-sqlite3"
)

func TestEntryReferences(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	_, err = database.Exec(`INSERT INTO entries (id,type,ccf_domain,ccf_level,ccf_abbr,ccf_full,issn,eissn,catalog_source) VALUES
		(1,'conference','','','C','Conference','1234-567X',NULL,'ccf'),
		(8,'journal','','','J','Journal','1234-567X','3210-1111','ccf'),
		(9,'journal','','','H','Archived','0123-2222','3210-1111','historical_ccf')`)
	if err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(database)
	for ref, id := range map[string]int{"1": 1, "issn-1234-567x": 8, "issn-0123-2222": 9} {
		item, err := repo.GetByRef(ref)
		if err != nil || item.ID != id {
			t.Fatalf("ref %q got %v, err %v", ref, item, err)
		}
	}
	for ref, want := range map[string]error{
		"issn-3210-1111": ErrAmbiguousEntryRef, "issn-0000-1000": sql.ErrNoRows, "100": sql.ErrNoRows,
		"issn-%": ErrInvalidEntryRef, "issn-1234-567X/fake": ErrInvalidEntryRef, "0": ErrInvalidEntryRef, "+1": ErrInvalidEntryRef,
	} {
		if _, err := repo.GetByRef(ref); err != want {
			t.Fatalf("ref %q got %v want %v", ref, err, want)
		}
	}
	if _, err = database.Exec("UPDATE entries SET issn=NULL, eissn='1234-567X' WHERE id=8"); err != nil {
		t.Fatal(err)
	}
	if item, err := repo.GetByRef("issn-1234-567X"); err != nil || item.ID != 8 {
		t.Fatalf("eISSN failed %v, %v", item, err)
	}
	if _, err := database.Exec(`UPDATE entries SET previous_issns='["0267-3649","1873-6734","0123-2222"]' WHERE id=8`); err != nil {
		t.Fatal(err)
	}
	for _, query := range []string{"02673649", "0267-3649", "1873 6734"} {
		items, count, err := repo.List(&model.ListQuery{Type: "journal", Q: query, Page: 1, PerPage: 10})
		if err != nil || count != 1 || len(items) != 1 || items[0].ID != 8 {
			t.Fatalf("former ISSN %s matched %v, %d, %v", query, items, count, err)
		}
	}
	if item, err := repo.GetByRef("issn-0267-3649"); err != nil || item.ID != 8 || len(item.PreviousISSNs) != 3 {
		t.Fatalf("former ISSN failed %v, %v", item, err)
	}
	if item, err := repo.GetByRef("issn-0123-2222"); err != nil || item.ID != 9 {
		t.Fatalf("direct match should keep precedence %v, %v", item, err)
	}
	if _, err := database.Exec(`UPDATE entries SET previous_issns='["0267-3649"]' WHERE id=9`); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.GetByRef("issn-0267-3649"); err != ErrAmbiguousEntryRef {
		t.Fatalf("ambiguous alias should not resolve: %v", err)
	}
}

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
	if err := dbpkg.Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := database.Exec(`INSERT INTO entries(type, ccf_domain, ccf_level, ccf_abbr, ccf_full, ccf_relations)
		VALUES ('journal', 'Networks', 'A', 'MULTI', 'Multiple Domains', '[{"domain":"Networks","level":"A"},{"domain":"Security","level":"B"}]')`); err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(database)
	for _, q := range []model.ListQuery{{Favorites: true}, {Status: "any"}, {Status: "审稿中"}, {HasNote: true}} {
		if _, _, err := repo.List(&q); err != ErrOwnerRequired {
			t.Fatalf("unexpected ownerless filter result: %v", err)
		}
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

func TestJournalCoverageUsesValidDatesAndActiveJournalsOnly(t *testing.T) {
	database, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer database.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(database, string(schema)); err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(database)
	empty, err := repo.GetStats()
	if err != nil || empty.DataUpdatedAt != nil || empty.Coverage.Scraped != 0 {
		t.Fatalf("empty stats %v, %v", empty, err)
	}
	_, err = database.Exec(`
		INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,is_ccf,catalog_source,last_scraped_at,impact_factor,wos_zone) VALUES
		('journal','','','A','Valid',1,'ccf','2001-01-01T07:00:00+08:00',2,'2区'),
		('journal','','','B','Second',0,'non_ccf','2000-12-31T23:30:00Z',0,''),
		('journal','','','C','Missing',1,'ccf','bad',NULL,'N/A'),
		('journal','','','D','Archived',1,'historical_ccf','2090-12-31',9,'1区'),
		('journal','','','E','Archived 2',0,'historical_non_ccf','1990-12-31',4,'3区'),
		('conference','','','F','Meeting',1,'ccf','2091-01-01',1,'1区');
		UPDATE entries SET partition_checked_at='2026-12-12T05:00:00Z', latest_cas='{"bigZone":"3区"}',
			impact_factor_review='{"edition":2026,"previous":1.5,"checkedAt":"2026-12-10T02:00:00Z","sourceUrl":"https://example.org/table"}'
			WHERE ccf_abbr IN ('A','D','E','F');`)
	if err != nil {
		t.Fatal(err)
	}
	stats, err := repo.GetStats()
	if err != nil {
		t.Fatal(err)
	}
	c := stats.Coverage
	if stats.TotalJournals != 3 || stats.CCFJournals != 2 || stats.NonCCFJournals != 1 || stats.TotalConferences != 1 ||
		c.Scraped != 2 || c.OlderThan90Days != 2 || c.ImpactFactors != 2 || c.IFReviewed != 1 || c.PreviousIF != 1 ||
		c.CASZones != 1 || c.CASReviewed != 1 || c.JCRZones != 1 {
		t.Fatalf("unexpected active coverage: %+v", stats)
	}
	for want, got := range map[string]*string{
		"2000-12-31T23:00:00.000Z": c.FirstScrapedAt, "2000-12-31T23:30:00.000Z": stats.DataUpdatedAt,
		"2026-12-10T02:00:00.000Z": c.LastIFCheck, "2026-12-12T05:00:00.000Z": c.LastCASCheck,
	} {
		if got == nil || *got != want {
			t.Fatalf("missing UTC date %s", want)
		}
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
	if err := dbpkg.Migrate(database, string(schema)); err != nil {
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
	if _, err := database.Exec(`UPDATE entries SET journal_abbr_aliases='["OLD","A-BC"]',
		ccf_publisher='IEEE' WHERE journal_abbr='T-RO'`); err != nil {
		t.Fatal(err)
	}
	for _, term := range []string{"old", "O.L.D.", "IEEE OLD", "ＯＬＤ", "O-L-D IEEE"} {
		matches, count, err := repo.List(&model.ListQuery{Q: term, Page: 1, PerPage: 20})
		if err != nil || count != 1 || *matches[0].JournalAbbr != "T-RO" ||
			matches[0].MatchedAbbrAlias == nil || *matches[0].MatchedAbbrAlias != "OLD" {
			t.Fatalf("alias lookup %q: %+v, %v", term, matches, err)
		}
	}
	for _, term := range []string{"OL", "ACM OLD"} {
		if _, count, err := repo.List(&model.ListQuery{Q: term, Page: 1, PerPage: 20}); err != nil || count != 0 {
			t.Fatalf("unexpected alias match %q: %d, %v", term, count, err)
		}
	}
	if _, err := database.Exec(`UPDATE entries SET ccf_publisher='IEEE' WHERE journal_abbr='ABC'`); err != nil {
		t.Fatal(err)
	}
	for _, term := range []string{"ABC", "IEEE ABC", "A B C IEEE"} {
		matches, count, err := repo.List(&model.ListQuery{Q: term, Page: 1, PerPage: 20})
		if err != nil || count != 2 || *matches[0].JournalAbbr != "ABC" || matches[0].MatchedAbbrAlias != nil ||
			*matches[1].JournalAbbr != "T-RO" || matches[1].MatchedAbbrAlias == nil || *matches[1].MatchedAbbrAlias != "A-BC" {
			t.Fatalf("exact display abbreviation should win for %q: %+v, %v", term, matches, err)
		}
	}
	for _, term := range []string{"", "TR", "TRO", "Robotics"} {
		matches, _, err := repo.List(&model.ListQuery{Q: term, Sort: "name", Page: 1, PerPage: 20})
		if err != nil || len(matches) == 0 || matches[len(matches)-1].MatchedAbbrAlias != nil {
			t.Fatalf("unrelated alias for %q: %+v, %v", term, matches, err)
		}
	}
	detail, err := repo.GetByID(items[1].ID)
	if err != nil || strings.Join(detail.JournalAbbrAliases, ",") != "OLD,A-BC" {
		t.Fatalf("alias detail: %+v, %v", detail, err)
	}
}

func TestAbbreviationOnlySearch(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,journal_abbr,journal_abbr_aliases,ccf_publisher,issn) VALUES
		('journal','','A','TR','IEEE Robotics','T-RO','["ABC"]','IEEE','0162-8828'),
		('journal','','A','TRO','Other','TRO',NULL,'IEEE',''),
		('journal','','A','TROS','TRO','TROS',NULL,'TRO',''),
		('journal','','B','（原 IR）','Discover Computing','DC',NULL,'',''),
		('journal','','C','EITEE（原 FITEE）','Other journal','EITEE',NULL,'',''),
		('journal','','B','ABC','Another journal','ABC',NULL,'IEEE',''),
		('conference','','B','ABCD','ABC',NULL,NULL,'','')`)
	if err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(db)
	for _, tc := range []struct {
		term string
		want string
	}{
		{"TRO", "TRO,T-RO"}, {"T-RO", "T-RO,TRO"}, {"TR", "T-RO"}, {"Ｔ．Ｒ．", "T-RO"},
		{"IEEE TR", "T-RO"}, {"TR ACM", ""}, {"ABC", "ABC,T-RO"}, {"a-b-c IEEE", "ABC,T-RO"},
		{"IR", "DC"}, {"I.R.", "DC"}, {"fitee", "EITEE"}, {"F.I.T.E.E.", "EITEE"},
		{"0162-8828", ""}, {"IEEE", ""}, {"Other", ""}, {"%", ""}, {"_", ""}, {"-.", ""},
		{"ABCD", "ABCD"},
	} {
		items, count, err := repo.List(&model.ListQuery{Q: tc.term, AbbrOnly: true, Page: 1, PerPage: 20})
		var names []string
		for _, row := range items {
			name := row.CCFAbbr
			if row.JournalAbbr != nil {
				name = *row.JournalAbbr
			}
			names = append(names, name)
		}
		if err != nil || int(count) != len(names) || strings.Join(names, ",") != tc.want {
			t.Errorf("abbreviations for %q: %v (%d) want %s, %v", tc.term, names, count, tc.want, err)
		}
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
	if err := dbpkg.Migrate(db, string(schema)); err != nil {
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
		{"ISSN: 0162–8828", "", 1, 1, "T-RO"}, {"ｅＩＳＳＮ：０１２３－４５６ｘ", "", 1, 1, "T-RO"},
		{"0123456X / 0162-8828", "", 1, 1, "T-RO"}, {"P-ISSN 01628828、eISSN: 0123-456X", "", 1, 1, "T-RO"},
	} {
		items, count, err := repo.List(&model.ListQuery{Type: "journal", Q: tc.q, Sort: tc.sort, Page: tc.page, PerPage: 1})
		if err != nil || int(count) != tc.total || len(items) != 1 || *items[0].JournalAbbr != tc.want {
			t.Fatalf("%+v: %v %d %+v", tc, err, count, items)
		}
	}
}

func TestCitationAndSerialSearch(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err = dbpkg.Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,journal_abbr,issn,eissn,previous_issns) VALUES
		('journal','','A','JAIR','Journal of Artificial Intelligence Research','JAIR','','',NULL),
		('journal','','C','（原 IR）','Discover Computing（原 Information Retrieval Journal）','DC','2948-2984','2948-2992',NULL),
		('journal','','B','JMLR','Journal of Machine Learning Research','JMLR','1532-4435','1533-7928',NULL),
		('journal','','A','TOMM','ACM Transactions on Multimedia Computing, Communications and Applications','TOMM','','',NULL),
		('journal','','C','CC','Computer Communications','CC','','',NULL),
		('journal','','B','TON','IEEE Transactions on Networking（原 IEEE/ACM Transactions on Networking）','TON','','2998-4157',NULL),
		('journal','','B','CLSR','Computer Law and Security Review','CLSR','2212-473X','2212-4748','["0267-3649"]')`)
	if err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(db)
	for _, tc := range []struct {
		query string
		count int64
		first string
	}{
		{"IR", 2, "DC"}, {"（原 IR）", 1, "DC"}, {"IEEE/ACM TON", 1, "TON"},
		{"J. Mach. Learn. Res.", 1, "JMLR"}, {"J Mach Learn Res", 1, "JMLR"},
		{"Comput. Commun.", 2, "CC"}, {"Comput Commun", 2, "CC"}, {"Comput% Commun", 0, ""},
		{"ISSN-L: 02673649", 1, "CLSR"}, {"0267-3649, eISSN 22124748", 1, "CLSR"},
		{"ISSN 1532-4435 / eISSN 2948-2992", 0, ""}, {"notes 1532-4435", 0, ""},
		{"15324435/15337928/29482992", 0, ""}, {"ISSN: %", 0, ""},
	} {
		items, total, err := repo.List(&model.ListQuery{Type: "journal", Q: tc.query, Page: 1, PerPage: 1})
		if err != nil || total != tc.count || (total > 0 && (len(items) != 1 || *items[0].JournalAbbr != tc.first)) {
			t.Errorf("query %q: got %d %+v (%v)", tc.query, total, items, err)
		}
	}
}

func TestJournalFilters(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,publisher,jif,wos_zone,sci_type,is_oa,xinrui,impact_factor,article_count,self_citation_rate,review_speed)
 VALUES ('journal','AI','B','X','X','A%B','[{"subject":"AI, ML","quartile":"Q3","subset":"SCIE, SSCI"},{"subject":"CS","quartile":"Q1","subset":"AHCI, SSCI"}]','1区','SCIE','Yes (Hybrid)','{"bigZone": "2区"}',2.5,200,'0.0%','较慢,6-12周'),
 ('journal','AI','A','Y','Y','AB','["bad"]','2区','ESCI','No LetPub','bad',NULL,NULL,'?%','>12周')`); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`UPDATE entries SET cas2025='{"bigZone":"1区","isTop":false,"smallCategories":[{"category":"Old","zone":"1区"}]}',latest_cas_year='2027',
		latest_cas='{"bigZone":"4区","isTop":true,"smallCategories":[{"category":"A, B 人工智能","zone":"2区"},{"category":"Networks","zone":"1区"},"bad",{"category":"Unknown","zone":"?"}]}',
		impact_factor_review='{"edition":2026,"checkedAt":"2026-12-20T00:00:00Z","sourceUrl":"https://example.org/annual"}' WHERE id=1;
		UPDATE entries SET cas2025='{"smallCategory":"A, B 人工智能    Networks","smallZone":"1区"}' WHERE id=2;`); err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(db)
	detail, err := repo.GetByID(1)
	if err != nil || strings.Join(detail.IndexTypes, ",") != "SCIE,SSCI,AHCI" || *detail.SCIType != "SCIE" {
		t.Fatalf("detail indexes: %#v %v", detail, err)
	}
	stats, err := repo.GetStats()
	if err != nil || len(stats.Subjects) != 2 || strings.Join(stats.CASSubjects, "|") != "A, B 人工智能|Networks" ||
		stats.ByCASZone["4区"] != 1 || stats.ByCASZone["1区"] != 0 {
		t.Fatalf("subjects: %+v %v", stats, err)
	}
	zero, limit, weeks, count := 0.0, 2.5, 12.0, 200
	for _, tc := range []struct {
		query model.ListQuery
		want  int64
	}{
		{model.ListQuery{IFReview: "reviewed", MinIF: &limit}, 1}, {model.ListQuery{IFReview: "unverified"}, 0},
		{model.ListQuery{IFReview: "missing"}, 1}, {model.ListQuery{IFReview: "missing", SCIType: "SCIE"}, 0},
		{model.ListQuery{CASZone: "4区", Top: true}, 1}, {model.ListQuery{CASZone: "1区"}, 0},
		{model.ListQuery{CASSubject: "A, B 人工智能"}, 1},
		{model.ListQuery{CASSubject: "A, B 人工智能", CASSubjectZone: "1区"}, 0},
		{model.ListQuery{CASSubject: "A, B 人工智能", CASZone: "2区"}, 0},
		{model.ListQuery{CASSubject: "Old"}, 0}, {model.ListQuery{CASSubject: "Unknown"}, 0},
		{model.ListQuery{CASSubject: "a, b 人工智能", CASSubjectZone: "1区,2区", CASZone: "4区",
			Subject: "AI, ML", WoSZone: "3区", DeviceID: "test", Q: "X"}, 1},
		{model.ListQuery{SCIType: "SSCI"}, 1}, {model.ListQuery{SCIType: "AHCI"}, 1},
		{model.ListQuery{SCIType: "ESCI"}, 1}, {model.ListQuery{SCIType: "SCI"}, 0},
		{model.ListQuery{WoSZone: "1区"}, 1},
		{model.ListQuery{Subject: "AI, ML", WoSZone: "1区"}, 0},
		{model.ListQuery{Subject: "AI, ML", WoSZone: "2区,3区", SCIType: "SCIE", OA: "Hybrid", Publisher: "%", XinruiZone: "2区", MinIF: &limit, MaxIF: &limit, MinArticles: &count, MaxArticles: &count, MaxSelf: &zero, MaxReviewWeeks: &weeks}, 1},
		{model.ListQuery{OA: "No"}, 1}, {model.ListQuery{MaxSelf: &zero}, 1}, {model.ListQuery{Publisher: "%"}, 1}, {model.ListQuery{MaxIF: &zero}, 0},
	} {
		q := tc.query
		q.Page = 1
		q.PerPage = 5
		items, total, err := repo.List(&q)
		if err != nil || total != tc.want || int64(len(items)) != tc.want {
			t.Fatalf("%+v: %d %v", q, total, err)
		}
		if q.SCIType == "SSCI" && strings.Join(items[0].IndexTypes, ",") != "SCIE,SSCI,AHCI" {
			t.Fatal("list indexes differ from detail")
		}
		if q.Subject != "" && len(items) > 0 && (items[0].SubjectQuartile == nil || *items[0].SubjectQuartile != "Q3" || *items[0].WoSZone != "1区") {
			t.Fatal("subject quartile must be independent from the best quartile")
		}
		if q.CASSubject != "" && len(items) > 0 && (items[0].CASSubjectZone == nil || *items[0].CASSubjectZone != "2区") {
			t.Fatal("must return the zone of the selected CAS subject")
		}
	}
}

func TestReviewWeeks(t *testing.T) {
	for s, w := range map[string]float64{"6 Weeks": 6, "较慢,6-12周": 12, "平均3.0个月": 13, ">12周": 0, "平均6月 来源Elsevier官网： 平均10.9周": 10.9, "Time to first decision: 1 days; Review time: 56 days; 平均6月": 8, "约稿": 0} {
		n, ok := reviewWeeks(s)
		if n != w || ok != (w > 0) {
			t.Errorf("%s: %v %v", s, n, ok)
		}
	}
}

func TestPublisherAliasesAndQualifiedSearch(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	schema, err := os.ReadFile("../../db/schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	if err := dbpkg.Migrate(db, string(schema)); err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(`INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,journal_abbr,ccf_publisher,publisher) VALUES
		('journal','','','TR','IEEE Transactions on Robotics','T-RO','IEEE',''),
		('journal','','','','IEEE Transactions on Antennas and Propagation','TAP','','Institute of Electrical and Electronics Engineers Inc.'),
		('journal','','','','ACM Transactions on Applied Perception','TAP','','Association for Computing Machinery'),
		('journal','','','TOCS','ACM Transactions on Computer Systems','TOCS','ACM',''),
		('journal','','','','Theory of Computing Systems','TOCS','','Springer'),
		('journal','','','','IEEE Transactions on Pattern Analysis and Machine Intelligence','TPAMI','IEEE','IEEE Computer Society'),
		('journal','','','','Pattern Recognition','PR','','Elsevier'),
		('journal','','','','A & B','AB','','XYZ%_')`); err != nil {
		t.Fatal(err)
	}
	repo := NewEntryRepo(db)
	for _, tc := range []struct {
		term, publisher string
		total           int
		first           int
	}{
		{"ieee t–ro", "", 1, 1}, {"IEEE TAP", "", 1, 2}, {"tap acm", "", 1, 3}, {"TAP", "ACM", 1, 3},
		{"ACM TOCS", "", 1, 4}, {"TOCS", "", 2, 0}, {"TOCS", "ieee", 0, 0},
		{"IEEE TPAMI", "", 1, 6}, {"T.P.A.M.I.", "", 1, 6}, {"IEEE Transactions on Pattern Analysis & Machine Intelligence", "", 1, 6},
		{"IEEE Trans. Pattern Anal. Mach. Intell.", "", 1, 6}, {" Pattern  \t Recognition ", "", 1, 7},
		{"IEEE Trans Pattern Anal Mach Intell", "", 1, 6}, {"ＴＰＡＭＩ", "", 1, 6},
		{"I.E.E.E. T-RO", "", 1, 1}, {"IEEE/ACM TAP", "", 0, 0},
		{"A and B", "", 1, 8}, {"%_", "", 1, 8}, {"", "%_", 1, 8}, {"_", "", 1, 8},
		{"", "IEEE", 3, 0}, {"", "Institute of Electrical and Electronics Engineers", 3, 0},
		{"ACM", "", 2, 0}, {"", "Association  for Computing Machinery", 2, 0},
	} {
		items, total, err := repo.List(&model.ListQuery{Q: tc.term, Publisher: tc.publisher, Page: 1, PerPage: 10})
		for _, item := range items {
			if item.AmbiguousAbbr != (item.ID >= 2 && item.ID <= 5) {
				t.Errorf("wrong ambiguity for entry %d after filtering by %+v", item.ID, tc)
			}
		}
		if err != nil || int(total) != tc.total || len(items) != tc.total || (tc.first > 0 && items[0].ID != tc.first) {
			t.Errorf("%+v got %d %v (%v)", tc, total, items, err)
		}
	}
}
