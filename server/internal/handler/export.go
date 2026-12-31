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

func (h *Handler) ExportFavorites(c *gin.Context) {
	q := &model.ListQuery{UserID: middleware.GetUserID(c), DeviceID: c.Query("device_id"), Favorites: true}
	h.exportEntries(c, q, exportOptions{personal: true})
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
	h.exportEntries(c, q, exportOptions{subject: strings.TrimSpace(q.Subject), casSubject: q.CASSubject})
}

type exportOptions struct {
	personal   bool
	subject    string
	casSubject string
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
		filename = "ccf-favorites.xlsx"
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

func (p exportPartition) subjects() string {
	var subjects []string
	add := func(name, zone string) {
		if name = strings.TrimSpace(name); name != "" {
			subjects = append(subjects, name+" · "+firstText(zone, "待核对"))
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
			domains = append(domains, strings.TrimSpace(r.Domain+" "+r.Level))
		}
		if len(domains) == 0 {
			domains = append(domains, strings.TrimSpace(e.CCFDomain+" "+e.CCFLevel))
		}
	} else if strings.HasPrefix(e.CatalogSource, "historical_") {
		domains = append(domains, "历史条目")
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
	row := []any{kind, firstText(textValue(e.JournalAbbr), e.CCFAbbr), firstText(e.CCFFull, textValue(e.Name)),
		strings.Join(domains, "、"), textValue(e.ISSN), textValue(e.EISSN), firstText(textValue(e.Publisher), e.CCFPublisher), firstText(strings.Join(e.IndexTypes, "、"), textValue(e.SCIType)),
		cas.BigZone, top, xin.BigZone, jcr, e.ImpactFactor, e.CiteScore, e.HIndex, e.ArticleCount, e.LetPubScore}
	if opts.personal {
		row = append(row, e.SubmissionStatus, strings.Join(e.Tags, "、"), e.Note)
	}
	row = append(row, textValue(e.LetPubUrl), textValue(e.LastScrapedAt), casYear, xin.Year, textValue(e.PartitionCheckedAt),
		cas.BigCategory, cas.subjects(), xin.BigCategory, xin.subjects(), e.CCFUrl)
	if opts.subject != "" {
		row = append(row, opts.subject, strings.ReplaceAll(textValue(e.SubjectQuartile), ",", "、"))
	}
	if opts.casSubject != "" {
		row = append(row, opts.casSubject, strings.ReplaceAll(textValue(e.CASSubjectZone), ",", "、"))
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
		edition = "待核对"
	}
	row = append(row, edition, previousEdition, previous, checkedAt, reviewURL)
	var catalogAbbr, source, sourceURL string
	if e.Type == "journal" {
		if e.IsCCF {
			catalogAbbr = e.CCFAbbr
		}
		key := textValue(e.JournalAbbrSource)
		source = abbreviationSources[key]
		// A title reference alone does not establish use of an acronym.
		if link := textValue(e.JournalAbbrSourceURL); source != "" && key != "generated" && model.ValidSourceURL(link) {
			sourceURL = link
		}
	}
	return append(row, catalogAbbr, source, sourceURL)
}

var abbreviationSources = map[string]string{
	"ccf": "CCF 目录", "official": "官方用法", "community": "社区惯用", "generated": "实词首字母生成",
}

func (opts exportOptions) headers() []any {
	headers := []any{"类型", "简称", "全称", "CCF 领域与等级", "ISSN", "eISSN", "出版商", "收录索引", "中科院大类分区", "中科院 TOP", "新锐大类分区", "最高 JCR", "影响因子", "CiteScore", "H-index", "年发文量", "LetPub 评分"}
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
	widths := map[string]int{"类型": 10, "简称": abbrWidth, "全称": 60, "CCF 领域与等级": 38, "出版商": 30, "标签": 28, "备注": 56, "LetPub 链接": 42, "目录链接": 42,
		"指标采集时间": 28, "中科院小类核对时间": 28, "中科院小类分区": 80, "新锐小类分区": 80, "所选 JIF 学科": 50,
		"所选中科院小类": 60, "IF 核对时间": 28, "IF 核对来源": 60, "CCF 目录标注": 23, "简称来源": 20, "简称来源链接": 60}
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
		sheetName = "收藏"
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
