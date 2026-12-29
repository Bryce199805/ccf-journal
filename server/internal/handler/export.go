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

var exportDomainEN = map[string]string{
	"计算机体系结构/并行与分布计算/存储系统": "Computer Architecture / Parallel & Distributed / Storage",
	"计算机网络":                 "Computer Networks",
	"网络与信息安全":               "Network & Information Security",
	"软件工程/系统软件/程序设计语言":     "Software Engineering / Systems / Programming Languages",
	"数据库/数据挖掘/内容检索":        "Databases / Data Mining / Information Retrieval",
	"计算机科学理论":               "Computer Science Theory",
	"计算机图形学与多媒体":            "Computer Graphics & Multimedia",
	"人工智能":                  "Artificial Intelligence",
	"人机交互与普适计算":             "Human-Computer Interaction & Pervasive Computing",
	"交叉/综合/新兴":              "Interdisciplinary / Comprehensive / Emerging",
}

var exportStatusEN = map[string]string{
	"待投稿": "Planned",
	"已投稿": "Submitted",
	"审稿中": "Under Review",
	"返修":  "Revision",
	"录用":  "Accepted",
	"拒稿":  "Rejected",
}

func formatExportZone(zone string, english bool) string {
	if !english || zone == "" {
		return zone
	}
	trimmed := strings.TrimSuffix(zone, "区")
	if trimmed != zone && trimmed != "" {
		return "Zone " + trimmed
	}
	return zone
}

func formatExportDomain(domain string, english bool) string {
	if !english {
		return domain
	}
	if mapped, ok := exportDomainEN[domain]; ok {
		return mapped
	}
	return domain
}

func formatExportStatus(status string, english bool) string {
	if !english {
		return status
	}
	if mapped, ok := exportStatusEN[status]; ok {
		return mapped
	}
	return status
}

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
	lang := c.Query("lang")
	data, err := favoritesWorkbook(items, lang)
	if err != nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	filename := "ccf-favorites.xlsx"
	if lang == "en" {
		filename = "ccf-favorites-en.xlsx"
	}
	c.Header("Cache-Control", "private, no-store")
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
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

func exportFields(e model.EntryListItem, english bool) []any {
	var cas, xin struct {
		BigZone string
		IsTop   bool
	}
	json.Unmarshal([]byte(textValue(e.CAS2025)), &cas)
	json.Unmarshal([]byte(textValue(e.Xinrui)), &xin)
	var relations []struct{ Domain, Level string }
	json.Unmarshal([]byte(textValue(e.CCFRelations)), &relations)
	var domains []string
	if e.IsCCF {
		for _, r := range relations {
			domains = append(domains, strings.TrimSpace(formatExportDomain(r.Domain, english)+" "+r.Level))
		}
		if len(domains) == 0 {
			domains = append(domains, strings.TrimSpace(formatExportDomain(e.CCFDomain, english)+" "+e.CCFLevel))
		}
	} else {
		domains = append(domains, "Non-CCF")
	}
	kind := "期刊"
	if english {
		kind = "Journal"
	}
	if e.Type == "conference" {
		if english {
			kind = "Conference"
		} else {
			kind = "会议"
		}
	}
	top := ""
	if cas.IsTop {
		top = "TOP"
	}
	jcr := ""
	if zone := textValue(e.WoSZone); zone != "" {
		jcr = "Q" + strings.TrimSuffix(zone, "区")
	}
	sep := "、"
	if english {
		sep = "; "
	}
	return []any{kind, firstText(textValue(e.JournalAbbr), e.CCFAbbr), firstText(e.CCFFull, textValue(e.Name)),
		strings.Join(domains, sep), textValue(e.ISSN), textValue(e.EISSN), firstText(textValue(e.Publisher), e.CCFPublisher), textValue(e.SCIType),
		formatExportZone(cas.BigZone, english), top, formatExportZone(xin.BigZone, english), jcr, e.ImpactFactor, e.CiteScore, e.HIndex, e.ArticleCount, e.LetPubScore,
		formatExportStatus(e.SubmissionStatus, english), strings.Join(e.Tags, sep), e.Note, textValue(e.LetPubUrl), textValue(e.LastScrapedAt)}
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

func favoritesWorkbook(items []model.EntryListItem, langs ...string) ([]byte, error) {
	english := len(langs) > 0 && langs[0] == "en"
	var sheet, book bytes.Buffer
	sheet.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultColWidth="16" defaultRowHeight="16"/><cols>`)
	for _, col := range []struct{ idx, width int }{{3, 60}, {4, 38}, {7, 30}, {19, 28}, {20, 56}, {21, 42}, {22, 26}} {
		fmt.Fprintf(&sheet, `<col min="%d" max="%d" width="%d" customWidth="1"/>`, col.idx, col.idx, col.width)
	}
	sheet.WriteString("</cols><sheetData>")
	headers := []any{"类型", "简称", "全称", "CCF 领域与等级", "ISSN", "eISSN", "出版商", "收录索引", "中科院 2025", "中科院 TOP", "新锐 2026", "JCR 分区", "影响因子", "CiteScore", "H-index", "年发文量", "LetPub 评分", "投稿状态", "标签", "备注", "LetPub 链接", "数据更新时间"}
	sheetName := "收藏"
	if english {
		headers = []any{"Type", "Abbr", "Full Title", "CCF Domain & Tier", "ISSN", "eISSN", "Publisher", "Index", "CAS 2025", "CAS TOP", "Xinrui 2026", "JCR Quartile", "Impact Factor", "CiteScore", "H-index", "Annual Articles", "LetPub Score", "Submission Status", "Tags", "Notes", "LetPub URL", "Data Updated"}
		sheetName = "Favorites"
	}
	sheetRow(&sheet, 1, headers)
	for i, item := range items {
		sheetRow(&sheet, i+2, exportFields(item, english))
	}
	fmt.Fprintf(&sheet, `</sheetData><autoFilter ref="A1:V%d"/></worksheet>`, len(items)+1)
	archive := zip.NewWriter(&book)
	for _, part := range []struct{ name, xml string }{
		{"[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`},
		{"_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
		{"xl/workbook.xml", fmt.Sprintf(`<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="%s" sheetId="1" r:id="rId1"/></sheets></workbook>`, sheetName)},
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
