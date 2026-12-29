package handler

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"net/http"
	"strings"

	"ccf-directory/internal/middleware"
	"ccf-directory/internal/model"

	"github.com/gin-gonic/gin"
)

func (h *Handler) ExportFavorites(c *gin.Context) {
	q := &model.ListQuery{UserID: middleware.GetUserID(c), DeviceID: c.Query("device_id"), Favorites: true, Page: 1, PerPage: -1}
	if q.UserID == nil && q.DeviceID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "device_id or auth required"})
		return
	}
	items, _, err := h.entryRepo.List(q)
	if err != nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	data, err := favoritesWorkbook(items)
	if err != nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	c.Header("Cache-Control", "private, no-store")
	c.Header("Content-Disposition", `attachment; filename="ccf-favorites.xlsx"`)
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", data)
}

func firstText(values ...string) string {
	for _, s := range values {
		if s != "" {
			return s
		}
	}
	return ""
}

func textValue(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func exportFields(e model.EntryListItem) []any {
	var cas, xin struct {
		BigZone string
		Year    string
		IsTop   bool
	}
	json.Unmarshal([]byte(firstText(textValue(e.LatestCAS), textValue(e.CAS2025))), &cas)
	casYear := textValue(e.LatestCASYear)
	if casYear == "" && cas.BigZone != "" && e.CAS2025 != nil {
		casYear = "2025"
	}
	json.Unmarshal([]byte(textValue(e.Xinrui)), &xin)
	var relations []struct{ Domain, Level string }
	json.Unmarshal([]byte(textValue(e.CCFRelations)), &relations)
	var domains []string
	if e.IsCCF {
		for _, r := range relations {
			domains = append(domains, strings.TrimSpace(r.Domain+" "+r.Level))
		}
		if len(domains) == 0 {
			domains = append(domains, strings.TrimSpace(e.CCFDomain+" "+e.CCFLevel))
		}
	} else {
		domains = append(domains, "Non-CCF")
	}
	kind := "期刊"
	if e.Type == "conference" {
		kind = "会议"
	}
	top := ""
	if cas.IsTop {
		top = "TOP"
	}
	jcr := ""
	if zone := textValue(e.WoSZone); zone != "" {
		jcr = "Q" + strings.TrimSuffix(zone, "区")
	}
	return []any{kind, firstText(textValue(e.JournalAbbr), e.CCFAbbr), firstText(e.CCFFull, textValue(e.Name)),
		strings.Join(domains, "、"), textValue(e.ISSN), textValue(e.EISSN), firstText(textValue(e.Publisher), e.CCFPublisher), firstText(strings.Join(e.IndexTypes, "、"), textValue(e.SCIType)),
		cas.BigZone, top, xin.BigZone, jcr, e.ImpactFactor, e.CiteScore, e.HIndex, e.ArticleCount, e.LetPubScore,
		e.SubmissionStatus, strings.Join(e.Tags, "、"), e.Note, textValue(e.LetPubUrl), textValue(e.LastScrapedAt), casYear, xin.Year, textValue(e.PartitionCheckedAt)}
}

// Inline text cells keep ISSNs intact and never interpret notes or tags as formulas.
func sheetRow(w *bytes.Buffer, row int, cells []any) {
	fmt.Fprintf(w, `<row r="%d">`, row)
	for i, cell := range cells {
		ref := fmt.Sprintf("%c%d", 'A'+i, row)
		switch v := cell.(type) {
		case string:
			fmt.Fprintf(w, `<c r="%s" t="inlineStr"><is><t xml:space="preserve">`, ref)
			xml.EscapeText(w, []byte(v))
			w.WriteString("</t></is></c>")
		case *float64:
			if v != nil {
				fmt.Fprintf(w, `<c r="%s"><v>%g</v></c>`, ref, *v)
			}
		case *int:
			if v != nil {
				fmt.Fprintf(w, `<c r="%s"><v>%d</v></c>`, ref, *v)
			}
		}
	}
	w.WriteString("</row>")
}

func favoritesWorkbook(items []model.EntryListItem) ([]byte, error) {
	var sheet, book bytes.Buffer
	sheet.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultColWidth="16" defaultRowHeight="16"/><cols>`)
	for _, col := range []struct{ idx, width int }{{3, 60}, {4, 38}, {7, 30}, {19, 28}, {20, 56}, {21, 42}, {22, 26}, {25, 26}} {
		fmt.Fprintf(&sheet, `<col min="%d" max="%d" width="%d" customWidth="1"/>`, col.idx, col.idx, col.width)
	}
	sheet.WriteString("</cols><sheetData>")
	sheetRow(&sheet, 1, []any{"类型", "简称", "全称", "CCF 领域与等级", "ISSN", "eISSN", "出版商", "收录索引", "中科院大类分区", "中科院 TOP", "新锐大类分区", "最高 JCR", "影响因子", "CiteScore", "H-index", "年发文量", "LetPub 评分", "投稿状态", "标签", "备注", "LetPub 链接", "指标采集时间", "中科院年份", "新锐年份", "中科院小类核对时间"})
	for i, item := range items {
		sheetRow(&sheet, i+2, exportFields(item))
	}
	fmt.Fprintf(&sheet, `</sheetData><autoFilter ref="A1:Y%d"/></worksheet>`, len(items)+1)
	archive := zip.NewWriter(&book)
	for _, part := range []struct{ name, xml string }{
		{"[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`},
		{"_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
		{"xl/workbook.xml", `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="收藏" sheetId="1" r:id="rId1"/></sheets></workbook>`},
		{"xl/_rels/workbook.xml.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`},
		{"xl/worksheets/sheet1.xml", sheet.String()},
	} {
		file, err := archive.Create(part.name)
		if err != nil {
			return nil, err
		}
		if _, err = file.Write([]byte(part.xml)); err != nil {
			return nil, err
		}
	}
	if err := archive.Close(); err != nil {
		return nil, err
	}
	return book.Bytes(), nil
}
