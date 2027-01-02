package handler

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"encoding/xml"
	"fmt"
	"net/http"
	"regexp"
	"strings"
	"time"

	"ccf-directory/internal/middleware"
	"ccf-directory/internal/model"
	"ccf-directory/internal/repository"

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

var abbreviationSources = map[string]string{
	"ccf": "CCF 目录", "official": "官方用法", "community": "社区惯用", "generated": "实词首字母生成",
}

var abbreviationSourcesEN = map[string]string{
	"ccf": "CCF Catalog", "official": "Official", "community": "Community", "generated": "Initialism",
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
	q := &model.ListQuery{UserID: middleware.GetUserID(c), DeviceID: c.Query("device_id"), Favorites: true}
	if !validateGuestDevice(c, q.UserID, q.DeviceID, true) {
		return
	}
	h.exportEntries(c, q, exportOptions{personal: true, lang: c.Query("lang")})
}

func (h *Handler) ExportResults(c *gin.Context) {
	q := bindListQuery(c)
	if q == nil {
		return
	}
	// Personal filters can select rows without including private columns.
	if !q.RequiresOwner() {
		q.UserID, q.DeviceID = nil, ""
	}
	h.exportEntries(c, q, exportOptions{subject: strings.TrimSpace(q.Subject), casSubject: q.CASSubject, lang: c.Query("lang")})
}

type exportOptions struct {
	personal   bool
	subject    string
	casSubject string
	lang       string
}

func (h *Handler) exportEntries(c *gin.Context, q *model.ListQuery, opts exportOptions) {
	q.Page, q.PerPage = 1, -1
	items, _, err := h.entryRepo.List(q)
	if err == repository.ErrOwnerRequired {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err != nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	data, err := catalogWorkbook(items, opts)
	if err != nil {
		c.AbortWithStatus(http.StatusInternalServerError)
		return
	}
	filename := "ccf-results.xlsx"
	if opts.personal {
		if opts.lang == "en" {
			filename = "ccf-favorites-en.xlsx"
		} else {
			filename = "ccf-favorites.xlsx"
		}
	} else if opts.lang == "en" {
		filename = "ccf-results-en.xlsx"
	}
	c.Header("Cache-Control", "private, no-store")
	c.Header("Content-Disposition", `attachment; filename="`+filename+`"`)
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

type exportPartition struct {
	BigZone, BigCategory, Year string
	IsTop                      bool
	SmallCategory, SmallZone   string
	SmallCategories            []struct{ Category, Zone string }
}

var subjectSeparator = regexp.MustCompile(`\s{3,}`)

func (p exportPartition) subjects(english bool) string {
	pending := "待核对"
	if english {
		pending = "Pending"
	}
	var subjects []string
	add := func(name, zone string) {
		if name = strings.TrimSpace(name); name != "" {
			z := formatExportZone(zone, english)
			subjects = append(subjects, name+" · "+firstText(z, pending))
		}
	}
	if len(p.SmallCategories) > 0 {
		for _, row := range p.SmallCategories {
			add(row.Category, row.Zone)
		}
	} else {
		// Old snapshots retained only one zone across multiple subjects.
		names := subjectSeparator.Split(strings.TrimSpace(p.SmallCategory), -1)
		if len(names) > 1 {
			p.SmallZone = ""
		}
		for _, name := range names {
			add(name, p.SmallZone)
		}
	}
	return strings.Join(subjects, " / ")
}

func (opts exportOptions) fields(e model.EntryListItem) []any {
	english := opts.lang == "en"
	sep := "、"
	if english {
		sep = "; "
	}
	var cas, xin exportPartition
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
			domains = append(domains, strings.TrimSpace(formatExportDomain(r.Domain, english)+" "+r.Level))
		}
		if len(domains) == 0 {
			domains = append(domains, strings.TrimSpace(formatExportDomain(e.CCFDomain, english)+" "+e.CCFLevel))
		}
	} else if strings.HasPrefix(e.CatalogSource, "historical_") {
		if english {
			domains = append(domains, "Historical")
		} else {
			domains = append(domains, "历史条目")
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
		jcr = "Q" + strings.TrimPrefix(strings.TrimPrefix(strings.TrimSuffix(zone, "区"), "Q"), "q")
	}
	row := []any{kind, firstText(textValue(e.JournalAbbr), e.CCFAbbr), firstText(e.CCFFull, textValue(e.Name)),
		strings.Join(domains, sep), textValue(e.ISSN), textValue(e.EISSN), firstText(textValue(e.Publisher), e.CCFPublisher), firstText(strings.Join(e.IndexTypes, sep), textValue(e.SCIType)),
		formatExportZone(cas.BigZone, english), top, formatExportZone(xin.BigZone, english), jcr, e.ImpactFactor, e.CiteScore, e.HIndex, e.ArticleCount, e.LetPubScore}
	if opts.personal {
		row = append(row, formatExportStatus(e.SubmissionStatus, english), strings.Join(e.Tags, sep), e.Note)
	}
	row = append(row, textValue(e.LetPubUrl), textValue(e.LastScrapedAt), casYear, xin.Year, textValue(e.PartitionCheckedAt),
		cas.BigCategory, cas.subjects(english), xin.BigCategory, xin.subjects(english), e.CCFUrl)
	if opts.subject != "" {
		row = append(row, opts.subject, strings.ReplaceAll(textValue(e.SubjectQuartile), ",", sep))
	}
	if opts.casSubject != "" {
		zones := strings.Split(textValue(e.CASSubjectZone), ",")
		for i, z := range zones {
			zones[i] = formatExportZone(z, english)
		}
		row = append(row, opts.casSubject, strings.Join(zones, sep))
	}
	var edition, previousEdition, checkedAt, reviewURL string
	var previous *float64
	if review := e.ImpactFactorReview; review != nil {
		edition = fmt.Sprintf("JCR %d", review.Edition)
		checkedAt, reviewURL = review.CheckedAt.UTC().Format(time.RFC3339Nano), review.SourceURL
		if review.Previous != nil {
			previousEdition = fmt.Sprintf("JCR %d", review.Edition-1)
			previous = review.Previous
		}
	} else if e.ImpactFactor != nil {
		if english {
			edition = "Pending"
		} else {
			edition = "待核对"
		}
	}
	row = append(row, edition, previousEdition, previous, checkedAt, reviewURL)
	var catalogAbbr, source, sourceURL string
	if e.Type == "journal" {
		if e.IsCCF {
			catalogAbbr = e.CCFAbbr
		}
		key := textValue(e.JournalAbbrSource)
		if english {
			source = abbreviationSourcesEN[key]
		} else {
			source = abbreviationSources[key]
		}
		// A title reference alone does not establish use of an acronym.
		if link := textValue(e.JournalAbbrSourceURL); source != "" && key != "generated" && model.ValidSourceURL(link) {
			sourceURL = link
		}
	}
	return append(row, catalogAbbr, source, sourceURL)
}

func (opts exportOptions) headers() []any {
	if opts.lang == "en" {
		headers := []any{"Type", "Abbr", "Full Title", "CCF Domain & Tier", "ISSN", "eISSN", "Publisher", "Index", "CAS Major", "CAS TOP", "Xinrui Major", "JCR Quartile", "Impact Factor", "CiteScore", "H-index", "Annual Articles", "LetPub Score"}
		if opts.personal {
			headers = append(headers, "Submission Status", "Tags", "Notes")
		}
		headers = append(headers, "LetPub URL", "Scraped At", "CAS Year", "Xinrui Year", "CAS Subcategory Checked At",
			"CAS Major Category", "CAS Subcategories", "Xinrui Major Category", "Xinrui Subcategories", "Catalog URL")
		if opts.subject != "" {
			headers = append(headers, "Selected JIF Subject", "Subject JCR")
		}
		if opts.casSubject != "" {
			headers = append(headers, "Selected CAS Subcategory", "Selected Subcategory Zone")
		}
		return append(headers, "IF Edition", "Previous IF Edition", "Previous IF", "IF Checked At", "IF Source",
			"CCF Listed Abbr", "Abbr Source", "Abbr Source URL")
	}
	headers := []any{"类型", "简称", "全称", "CCF 领域与等级", "ISSN", "eISSN", "出版商", "收录索引", "中科院大类分区", "中科院 TOP", "新锐大类分区", "JCR 分区", "影响因子", "CiteScore", "H-index", "年发文量", "LetPub 评分"}
	if opts.personal {
		headers = append(headers, "投稿状态", "标签", "备注")
	}
	headers = append(headers, "LetPub 链接", "指标采集时间", "中科院年份", "新锐年份", "中科院小类核对时间",
		"中科院大类名称", "中科院小类分区", "新锐大类名称", "新锐小类分区", "目录链接")
	if opts.subject != "" {
		headers = append(headers, "所选 JIF 学科", "所选学科 JCR")
	}
	if opts.casSubject != "" {
		headers = append(headers, "所选中科院小类", "所选小类分区")
	}
	return append(headers, "IF 发布版", "上版 IF 发布版", "上版 IF", "IF 核对时间", "IF 核对来源",
		"CCF 目录标注", "简称来源", "简称来源链接")
}

func columnName(index int) string {
	name := ""
	for n := index + 1; n > 0; n = (n - 1) / 26 {
		name = string(rune('A'+(n-1)%26)) + name
	}
	return name
}

// Inline text cells keep ISSNs intact and never interpret notes or tags as formulas.
func sheetRow(w *bytes.Buffer, row int, cells []any) {
	fmt.Fprintf(w, `<row r="%d">`, row)
	for i, cell := range cells {
		ref := fmt.Sprintf("%s%d", columnName(i), row)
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

func catalogWorkbook(items []model.EntryListItem, opts exportOptions) ([]byte, error) {
	var sheet, book bytes.Buffer
	sheet.WriteString(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultColWidth="16" defaultRowHeight="16"/><cols>`)
	headers := opts.headers()
	// Keep frozen columns compact unless a longer journal name needs the space.
	abbrWidth := 16
	for _, item := range items {
		abbr := firstText(textValue(item.JournalAbbr), item.CCFAbbr)
		abbrWidth = max(abbrWidth, min(36, len(abbr)+3))
	}
	widths := map[string]int{
		"类型": 10, "Type": 12,
		"简称": abbrWidth, "Abbr": abbrWidth,
		"全称": 60, "Full Title": 60,
		"CCF 领域与等级": 38, "CCF Domain & Tier": 42,
		"出版商": 30, "Publisher": 30,
		"标签": 28, "Tags": 28,
		"备注": 56, "Notes": 56,
		"LetPub 链接": 42, "LetPub URL": 42,
		"目录链接": 42, "Catalog URL": 42,
		"指标采集时间": 28, "Scraped At": 28,
		"中科院小类核对时间": 28, "CAS Subcategory Checked At": 28,
		"中科院小类分区": 80, "CAS Subcategories": 80,
		"新锐小类分区": 80, "Xinrui Subcategories": 80,
		"所选 JIF 学科": 50, "Selected JIF Subject": 50,
		"所选中科院小类": 60, "Selected CAS Subcategory": 60,
		"IF 核对时间": 28, "IF Checked At": 28,
		"IF 核对来源": 60, "IF Source": 60,
		"CCF 目录标注": 23, "CCF Listed Abbr": 23,
		"简称来源": 20, "Abbr Source": 20,
		"简称来源链接": 60, "Abbr Source URL": 60,
	}
	for i, name := range headers {
		if width := widths[name.(string)]; width > 0 {
			fmt.Fprintf(&sheet, `<col min="%d" max="%d" width="%d" customWidth="1"/>`, i+1, i+1, width)
		}
	}
	sheet.WriteString("</cols><sheetData>")
	sheetRow(&sheet, 1, headers)
	for i, item := range items {
		sheetRow(&sheet, i+2, opts.fields(item))
	}
	fmt.Fprintf(&sheet, `</sheetData><autoFilter ref="A1:%s%d"/></worksheet>`, columnName(len(headers)-1), len(items)+1)
	sheetName := "筛选结果"
	if opts.personal {
		if opts.lang == "en" {
			sheetName = "Favorites"
		} else {
			sheetName = "收藏"
		}
	} else if opts.lang == "en" {
		sheetName = "Results"
	}
	archive := zip.NewWriter(&book)
	for _, part := range []struct{ name, xml string }{
		{"[Content_Types].xml", `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`},
		{"_rels/.rels", `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
		{"xl/workbook.xml", `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="` + sheetName + `" sheetId="1" r:id="rId1"/></sheets></workbook>`},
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
