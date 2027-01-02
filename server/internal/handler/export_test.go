package handler

import (
	"archive/zip"
	"bytes"
	"database/sql"
	"encoding/xml"
	"io"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	dbpkg "ccf-directory/db"
	"ccf-directory/internal/model"

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

func TestHistoricalExportLabel(t *testing.T) {
	for _, source := range []string{"historical_ccf", "historical_non_ccf", "non_ccf"} {
		want := "历史条目"
		if source == "non_ccf" {
			want = "Non-CCF"
		}
		for _, personal := range []bool{false, true} {
			row := exportOptions{personal: personal}.fields(model.EntryListItem{Type: "journal", CatalogSource: source})
			if row[3] != want {
				t.Errorf("source %q exported as %v", source, row[3])
			}
		}
	}
}

func TestAbbreviationColumnAndSource(t *testing.T) {
	abbr, source, link := "FSI Digital Investigation", "official", "https://user:secret@example.org/source"
	item := model.EntryListItem{Type: "journal", JournalAbbr: &abbr, JournalAbbrSource: &source, JournalAbbrSourceURL: &link}
	for _, tc := range []struct{ abbr, column string }{
		{abbr, `min="2" max="2" width="28"`}, {"JFR", `min="2" max="2" width="16"`},
	} {
		abbr = tc.abbr
		b, err := catalogWorkbook([]model.EntryListItem{item}, exportOptions{})
		if err != nil {
			t.Fatal(err)
		}
		sheet := workbookSheet(t, b)
		if !strings.Contains(sheet, tc.column) || !strings.Contains(sheet, abbr) || !strings.Contains(sheet, "官方用法") || strings.Contains(sheet, "secret") {
			t.Fatalf("invalid width, label or source URL for %q", abbr)
		}
	}
}

func TestFavoritesWorkbook(t *testing.T) {
	n := 0.0
	zone := `{"bigZone":"2区","isTop":true}`
	items := make([]model.EntryListItem, 115)
	items[114] = model.EntryListItem{CCFFull: "A & B", CAS2025: &zone, ImpactFactor: &n, SubmissionStatus: "返修", Tags: []string{"<tag>"}, Note: "=1+1\ntext"}
	b, err := catalogWorkbook(items, exportOptions{personal: true})
	if err != nil {
		t.Fatal(err)
	}
	sheet := workbookSheet(t, b)
	for _, want := range []string{"A &amp; B", "2区", "返修", "&lt;tag&gt;", `<c r="M116"><v>0</v>`, `<c r="T116" t="inlineStr"><is><t xml:space="preserve">=1+1`, `autoFilter ref="A1:AL116"`} {
		if !strings.Contains(sheet, want) {
			t.Fatal(want)
		}
	}
}

func workbookSheet(t *testing.T, b []byte) string {
	t.Helper()
	var sheet string
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		t.Fatal(err)
	}
	if len(z.File) != 5 {
		t.Fatal("missing package members")
	}
	for _, f := range z.File {
		r, err := f.Open()
		if err != nil {
			t.Fatal(err)
		}
		data, err := io.ReadAll(r)
		r.Close()
		if err != nil {
			t.Fatal(err)
		}
		if err = xml.Unmarshal(data, new(struct{})); err != nil {
			t.Fatal(f.Name, err)
		}
		if f.Name != "xl/worksheets/sheet1.xml" {
			continue
		}
		sheet = string(data)
	}
	if sheet == "" {
		t.Fatal("missing worksheet")
	}
	return sheet
}

func TestExportLatestPartition(t *testing.T) {
	old, latest, year, xin := `{"bigZone":"1区","isTop":true}`, `{"bigZone":"3区","isTop":false}`, "2027", `{"year":"2028","bigZone":"4区"}`
	fields := exportOptions{personal: true}.fields(model.EntryListItem{CAS2025: &old, LatestCAS: &latest, LatestCASYear: &year, Xinrui: &xin})
	if fields[8] != "3区" || fields[9] != "" || fields[10] != "4区" || fields[22] != "2027" || fields[23] != "2028" {
		t.Fatalf("inconsistent edition: %v", fields)
	}
}

func TestResultsExport(t *testing.T) {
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
	_, err = database.Exec(`
	INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full,impact_factor,jif,wos_zone,latest_cas) VALUES
	('journal','','','J1','First',0,'[{"subject":"CS, ML","quartile":"Q2"}]','1区','{"smallCategory":"A    B","smallZone":"1区"}'),
	('journal','','','J2','Second',3,'[{"subject":"CS, ML","quartile":"Q2"}]','2区','{"smallCategories":[{"category":"AA","zone":"3区"},{"category":"BB","zone":"4区"}]}'),
	('journal','','','J3','Third',8,'[{"subject":"OTHER","quartile":"Q2"}]','1区',NULL);
	UPDATE entries SET impact_factor_review='{"edition":2026,"previous":1.5,"checkedAt":"2026-12-20T00:00:00Z","sourceUrl":"https://example.org/annual"}' WHERE id=2;
	UPDATE entries SET journal_abbr='OFF',journal_abbr_source='official',journal_abbr_source_url='https://example.org/abbr',journal_abbr_aliases='["First"]' WHERE id=2;
	UPDATE entries SET journal_abbr='T',journal_abbr_source='generated',journal_abbr_source_url='https://example.org/title' WHERE id=3;
	INSERT INTO entries(type,ccf_domain,ccf_level,ccf_abbr,ccf_full) VALUES
	('journal','','','J4','Fourth'), ('conference','','','C5','Fifth');
	INSERT INTO favorites (device_id,entry_id,tags) VALUES ('a',1,'["private-tag"]'),('b',2,'[]');
	INSERT INTO notes(device_id,entry_id,content) VALUES ('a',1,'private-note'),('a',3,'private-note'),('b',2,'other-note');
	INSERT INTO submissions(device_id,entry_id,status) VALUES ('a',1,'返修'),('a',3,'审稿中'),('b',2,'审稿中');`)
	if err != nil {
		t.Fatal(err)
	}
	r := gin.New()
	New(database).RegisterRoutes(r.Group("/api"))
	get := func(query string, status int) string {
		t.Helper()
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest("GET", "/api/entries/export?"+query, nil))
		if w.Code != status {
			t.Fatalf("query %q: %d, want %d", query, w.Code, status)
		}
		if status != 200 {
			return ""
		}
		if w.Header().Get("Cache-Control") != "private, no-store" || !strings.Contains(w.Header().Get("Content-Disposition"), "ccf-results.xlsx") {
			t.Fatal(w.Header())
		}
		return workbookSheet(t, w.Body.Bytes())
	}
	get("favorites=1", 400)
	get("status=any", 400)
	get("status=已投稿", 400)
	get("has_note=1", 400)
	get("device_id=a&status=unknown", 400)
	get("min_if=3&max_if=0", 400)
	get("if_review=unknown", 400)
	get("abbr_source=unknown", 400)
	get("abbr_only=1", 400)
	get("abbr_only=1&q=+", 400)
	get("abbr_only=invalid&q=First", 400)
	exact := get("abbr_only=1&q=First&subject=CS%2C+ML&sort=name", 200)
	if !strings.Contains(exact, ">Second</t>") || strings.Contains(exact, ">First</t>") {
		t.Fatal("abbreviation-only export must include the alias, excluding title-only matches")
	}
	official := get("abbr_source=official", 200)
	for _, want := range []string{"CCF 目录标注", "简称来源", "简称来源链接", ">OFF</t>", ">J2</t>", "官方用法", "https://example.org/abbr"} {
		if !strings.Contains(official, want) {
			t.Fatalf("missing abbreviation provenance %q", want)
		}
	}
	generated := get("abbr_source=generated", 200)
	if !strings.Contains(generated, "实词首字母生成") || strings.Contains(generated, "https://example.org/title") ||
		strings.Contains(generated, "Second") || strings.Contains(official, "Third") {
		t.Fatal("abbreviation filters or source links do not match their provenance")
	}
	get("if_review=missing&min_if=0", 400)
	get("if_review=missing&max_if=10", 400)
	get("cas_subject_zone=1区", 400)
	get("cas_subject=AA&cas_subject_zone=1区,5区", 400)
	get("cas_subject=AA&cas_subject_zone=,2区", 400)
	get("cas_subject=+&cas_subject_zone=2区", 400)
	combined := get("subject=CS%2C+ML&cas_subject=AA&cas_subject_zone=2区,3区", 200)
	for _, want := range []string{"Second", "所选中科院小类", "所选小类分区", "所选 JIF 学科",
		`<c r="AD2" t="inlineStr"><is><t xml:space="preserve">AA</t>`,
		`<c r="AE2" t="inlineStr"><is><t xml:space="preserve">3区</t>`, `autoFilter ref="A1:AM2"`} {
		if !strings.Contains(combined, want) {
			t.Fatalf("missing CAS subject selection %q", want)
		}
	}
	get("per_page=-1", 400)
	missing := get("if_review=missing", 200)
	if !strings.Contains(missing, "Fourth") || strings.Contains(missing, "Fifth") || strings.Contains(missing, "待核对") || !strings.Contains(missing, `autoFilter ref="A1:AI2"`) {
		t.Fatal("missing IF export must only include journals without a value")
	}
	verified := get("if_review=reviewed&min_if=3", 200)
	if !strings.Contains(verified, "Second") || strings.Contains(verified, "First") || strings.Contains(verified, "Third") {
		t.Fatal("verified IF export included a journal without an edition")
	}
	pending := get("if_review=unverified&max_if=0", 200)
	if !strings.Contains(pending, `<c r="AB2" t="inlineStr"><is><t xml:space="preserve">待核对</t>`) {
		t.Fatal("an unverified numeric IF should have an explicit edition label")
	}
	if !strings.Contains(pending, "First") || strings.Contains(pending, "Second") || strings.Contains(pending, "Third") {
		t.Fatal("unverified IF export should respect a zero upper limit")
	}
	sheet := get("device_id=a&subject=CS%2C+ML&sort=impact_factor&order=desc&page=2&per_page=1", 200)
	for _, want := range []string{"CS, ML", "Q1", "Q2", "AA · 3区", "BB · 4区", "A · 待核对 / B · 待核对", `autoFilter ref="A1:AK3"`, `<c r="M3"><v>0</v>`,
		"JCR 2026", "JCR 2025", "https://example.org/annual", "2026-12-20T00:00:00Z", `<c r="AF2"><v>1.5</v>`} {
		if !strings.Contains(sheet, want) {
			t.Fatalf("missing %q", want)
		}
	}
	if strings.Index(sheet, "Second") < 0 || strings.Index(sheet, "First") < strings.Index(sheet, "Second") || strings.Contains(sheet, "Third") {
		t.Fatal("unexpected row order or filter")
	}
	favs := get("device_id=a&favorites=1&tag=private-tag&status=返修", 200)
	if !strings.Contains(favs, "First") || strings.Contains(favs, "Second") || !strings.Contains(favs, `autoFilter ref="A1:AI2"`) {
		t.Fatal("wrong favorites or column count")
	}
	tracked := get("device_id=a&status=any&per_page=1&page=2", 200)
	notes := get("device_id=a&has_note=1", 200)
	review := get("device_id=a&status=审稿中&has_note=1", 200)
	for _, result := range []string{tracked, notes} {
		if !strings.Contains(result, "Third") || strings.Contains(result, "Second") || strings.Contains(result, "Fourth") ||
			!strings.Contains(result, "First") || !strings.Contains(result, `autoFilter ref="A1:AI3"`) {
			t.Fatal("personal filters did not select the owner's rows")
		}
	}
	if !strings.Contains(review, "Third") || !strings.Contains(review, `autoFilter ref="A1:AI2"`) {
		t.Fatal("combined personal filters did not match the unfavorited journal")
	}
	sheets := strings.Join([]string{favs, sheet, tracked, notes, review}, "\n")
	for _, private := range []string{"private-note", "other-note", "private-tag", "返修", "审稿中", "备注", "标签", "投稿状态"} {
		if strings.Contains(sheets, private) {
			t.Fatalf("leaked %q", private)
		}
	}
}

func TestFavoritesWorkbookEnglish(t *testing.T) {
	zone := `{"bigZone":"1区","isTop":true}`
	items := []model.EntryListItem{{
		Type:             "journal",
		IsCCF:            true,
		CCFDomain:        "人工智能",
		CCFLevel:         "A",
		CCFAbbr:          "TPAMI",
		CCFFull:          "IEEE TPAMI",
		CAS2025:          &zone,
		SubmissionStatus: "审稿中",
		Tags:             []string{"vision", "core"},
	}}
	b, err := catalogWorkbook(items, exportOptions{personal: true, lang: "en"})
	if err != nil {
		t.Fatal(err)
	}
	z, err := zip.NewReader(bytes.NewReader(b), int64(len(b)))
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range z.File {
		r, err := f.Open()
		if err != nil {
			t.Fatal(err)
		}
		data, err := io.ReadAll(r)
		r.Close()
		if err != nil {
			t.Fatal(err)
		}
		if err = xml.Unmarshal(data, new(struct{})); err != nil {
			t.Fatal(f.Name, err)
		}
		if f.Name == "xl/workbook.xml" && !strings.Contains(string(data), `name="Favorites"`) {
			t.Fatal("expected Favorites sheet name")
		}
		if f.Name == "xl/worksheets/sheet1.xml" {
			for _, want := range []string{"CCF Domain &amp; Tier", "Journal", "Artificial Intelligence A", "Zone 1", "Under Review", "vision; core"} {
				if !strings.Contains(string(data), want) {
					t.Fatalf("missing %q in english export", want)
				}
			}
		}
	}
}
