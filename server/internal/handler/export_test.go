package handler

import (
	"archive/zip"
	"bytes"
	"encoding/xml"
	"io"
	"strings"
	"testing"

	"ccf-directory/internal/model"
)

func TestFavoritesWorkbook(t *testing.T) {
	n := 0.0
	zone := `{"bigZone":"2区","isTop":true}`
	items := make([]model.EntryListItem, 115)
	items[114] = model.EntryListItem{CCFFull: "A & B", CAS2025: &zone, ImpactFactor: &n, SubmissionStatus: "返修", Tags: []string{"<tag>"}, Note: "=1+1\ntext"}
	b, err := favoritesWorkbook(items)
	if err != nil {
		t.Fatal(err)
	}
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
		for _, want := range []string{"A &amp; B", "2区", "返修", "&lt;tag&gt;", `<c r="M116"><v>0</v>`, `<c r="T116" t="inlineStr"><is><t xml:space="preserve">=1+1`} {
			if !strings.Contains(string(data), want) {
				t.Fatal(want)
			}
		}
	}
}

func TestExportLatestPartition(t *testing.T) {
	old, latest, year, xin := `{"bigZone":"1区","isTop":true}`, `{"bigZone":"3区","isTop":false}`, "2027", `{"year":"2028","bigZone":"4区"}`
	fields := exportFields(model.EntryListItem{CAS2025: &old, LatestCAS: &latest, LatestCASYear: &year, Xinrui: &xin})
	if fields[8] != "3区" || fields[9] != "" || fields[10] != "4区" || fields[22] != "2027" || fields[23] != "2028" {
		t.Fatalf("inconsistent edition: %v", fields)
	}
}
