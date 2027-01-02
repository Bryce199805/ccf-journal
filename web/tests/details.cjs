// Detail reading and navigation regression; mocked data only.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.CCF_TEST_ORIGIN || 'http://127.0.0.1:5173'
async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CCF_CHROMIUM_EXECUTABLE })
  try {
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.copied = text } },
    }))
    let empty = false
    const entry = {
      id: 1, type: 'journal', is_ccf: true, ccf_level: 'A', ccf_abbr: 'TEST', ccf_domain: '人工智能',
      ccf_full: 'International Journal of Computer Science and Distributed Systems',
      publisher: 'Publisher'.repeat(20), impact_factor: 0, cite_score: 5.2, h_index: 234, article_count: 12345,
      realtime_if: 6.5, five_year_if: 5.8, jci_value: 1.5, letpub_score: 8.3, sjr: 1.25, snip: 2.34,
      journal_abbr: 'TEST', journal_abbr_source: 'official', journal_abbr_source_url: 'https://example.org/title',
      journal_abbr_aliases: ['OLD', 'E-X'],
      latest_cas_year: '2027', latest_cas: JSON.stringify({ bigZone: '2区', bigCategory: '跨年测试', isTop: false }),
      cas_partitions: JSON.stringify({ 2024: { bigZone: '3区', bigCategory: '另一年度' } }),
      partition_checked_at: '2026-12-29T00:00:00Z',
      last_scraped_at: '2026-09-21T23:23:06Z', previous_issns: ['1111-1111', '2222-2222'],
      journalid: '1', cas2025: JSON.stringify({ bigZone: '1区', bigCategory: '计算机科学', smallZone: '2区', smallCategory: 'VeryLongSubject'.repeat(10), isTop: true }),
      cas2023: JSON.stringify({ bigZone: '3区', bigCategory: '历史计算机科学', smallZone: '3区', smallCategory: '历史人工智能    历史视觉' }),
      xinrui: null, country: 'United States', issn: '1234-5678', eissn: '9876-5432',
      research_area: '研究方向'.repeat(100), review_speed: 'ReviewSpeed'.repeat(20), acceptance_rate: '50% 来源Elsevier官网： 20%', is_oa: 'No LetPub推广', wos_reason: 'partition_present',
      jif: JSON.stringify([{ subject: 'Computer Science / Artificial Intelligence'.repeat(5), quartile: 'Q1', rank: '3/180' }]),
      citescore_rankings: JSON.stringify([{ subject: 'CiteScore 学科', zone: 'Q1', rank: '1234/5678', percentile: '98%' }]),
      jci_json: '{}', tags: [], note: '', letpub_url: 'https://example.com/letpub', official_url: 'https://example.com/official', submission_url: 'https://example.com/submit', ccf_url: 'https://dblp.org/db/journals/test/',
    }
    await page.route(`${origin}/api/**`, async route => {
      const path = new URL(route.request().url()).pathname
      let body = {}
      if (path === '/api/entries') body = { data: [entry], total: 1, page: 1, total_pages: 1 }
      else if (path.startsWith('/api/entries/')) body = { entry: empty ? { id: 1, type: 'journal', name: '待补充期刊', is_ccf: false, publisher: null, jif: 'null', jci_json: '{}', citescore_rankings: 'null', cas2025: 'null' } : entry }
      else if (path === '/api/tags') body = { tags: [] }
      else if (path === '/api/favorites') body = { entry_ids: [] }
      await route.fulfill({ json: body })
    })
    const open = async () => {
      await page.goto(origin)
      await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).click()
      await page.getByText('期刊信息', { exact: true }).waitFor()
      assert.equal(new URL(page.url()).searchParams.get('entry'), 'issn-' + (entry.issn || entry.eissn))
    }
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 740 })
      await open()
      const dialog = page.getByRole('dialog')
      const close = page.getByRole('button', { name: '关闭详情', exact: true })
      const footer = page.locator('.detail-actions')
      const closeBefore = await close.boundingBox(), footerBefore = await footer.boundingBox()
      if (width < 640) {
        assert.ok(closeBefore.width >= 44 && closeBefore.height >= 44, 'phone close target')
        const bounds = await dialog.boundingBox()
        assert.equal(Math.round(bounds.width), width)
        assert.equal(Math.round(bounds.height), 740)
      }
      assert.ok(closeBefore.y >= 0)
      assert.ok(footerBefore.y + footerBefore.height <= 740)
      assert.ok(await dialog.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
      assert.ok(await dialog.getByText('指标采集日期 2026-09-22', { exact: true }).isVisible())
      assert.ok(await dialog.getByText('IF 发布版待核对', { exact: true }).isVisible())
      if (width >= 1280) assert.equal(new Set(await page.locator('.detail-metric-sm').evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)))).size, 1, 'secondary metrics share one row')
      if (width >= 768) assert.ok(await page.locator('.detail-body table td').evaluateAll(cells => cells.every(cell => { const range = document.createRange(); range.selectNodeContents(cell); return range.getClientRects().length === 1 })), 'ranking values stay on one line')
      assert.ok(await page.locator('.detail-metric-sm dt').evaluateAll(items => items.every(item => item.getBoundingClientRect().height < 20)), 'secondary metric labels stay on one line')
      const scroll = page.locator('[data-detail-scroll]')
      await scroll.evaluate(e => { e.scrollTop = e.scrollHeight })
      assert.ok(await scroll.evaluate(e => e.scrollTop > 0))
      assert.equal((await close.boundingBox()).y, closeBefore.y)
      assert.equal((await footer.boundingBox()).y, footerBefore.y)
      await close.click()
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).evaluate(e => e === document.activeElement), true)
      console.log(`PASS ${width}px: long fields wrap; close and links remain reachable while scrolling`)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await open()
    assert.equal(await page.locator('.detail-metric').count(), 4)
    assert.equal(await page.locator('.detail-metric dd').first().innerText(), '0.00')
    assert.equal(await page.locator('details').count(), 1)
    assert.equal(await page.locator('details').evaluate(e => e.open), false)
    await page.locator('summary').filter({ hasText: '期刊信息' }).click()
    for (const text of ['50%', '20%（Elsevier官网）', '非 OA', '历史视觉']) await page.getByText(text, { exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: '简称来源 · 官方用法' }).getAttribute('href'), 'https://example.org/title')
    await page.getByText('检索别名 · OLD、E-X', { exact: true }).waitFor()
    assert.equal(await page.getByText('CCF 标注 TEST', { exact: true }).count(), 0)
    for (const text of ['跨年测试', '2027', '另一年度', '2024 · 历史', '2025 · 历史', '中科院小类核对日期 2026-12-29', '1111-1111、2222-2222']) await page.getByText(text, { exact: true }).waitFor()
    assert.equal(await page.getByText('待核对', { exact: true }).count(), 2)
    assert.equal(await page.getByText('partition_present').count(), 0)
    assert.equal(await page.getByRole('link', { name: /DBLP/ }).count(), 1)
    await page.getByText('1234-5678', { exact: true }).waitFor()
    await page.getByRole('heading', { name: '研究方向', exact: true }).waitFor()
    for (const text of ['1.25', '2.34', '历史计算机科学', '3/180', 'CiteScore 学科']) await page.getByText(text, { exact: true }).waitFor()
    assert.ok(await page.getByRole('dialog').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
    console.log('PASS zero metric, secondary metrics, historical partitions and rankings visible; journal info collapsed by default')
    await page.getByRole('button', { name: '关闭详情' }).click()
    await page.goto(origin + '/?entry=1&query=private&favOnly=true')
    await page.getByRole('button', { name: '复制链接' }).click()
    assert.equal(await page.evaluate(() => window.copied), origin + '/?entry=issn-1234-5678')
    await page.getByRole('button', { name: '关闭详情' }).click()
    assert.equal(new URL(page.url()).searchParams.get('query'), 'private')
    entry.issn = null
    await open()
    await page.getByRole('button', { name: '关闭详情' }).click()
    await page.goto(origin + '/?entry=issn-1234-5678%2Fother')
    await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).waitFor()
    assert.equal(await page.getByRole('dialog').count(), 0)
    console.log('PASS ISSN links, legacy numeric copy without filters, eISSN fallback and invalid link rejection')
    entry.impact_factor = 1.8
    entry.impact_factor_review = { edition: 2026, previous: 1.3, checkedAt: '2026-12-23T19:00:00Z', sourceUrl: 'https://example.org/table#page=3' }
    entry.journal_abbr_source = 'generated'
    await page.setViewportSize({ width: 320, height: 740 })
    await open()
    await page.getByText('简称来源 · 实词首字母生成', { exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: /简称来源/ }).count(), 0)
    assert.equal(await page.getByRole('link', { name: '主刊名参考' }).getAttribute('href'), entry.journal_abbr_source_url)
    const source = page.getByRole('link', { name: 'IF 来源 · JCR 2026 版' })
    assert.equal(await source.getAttribute('href'), entry.impact_factor_review.sourceUrl)
    await page.getByText('IF 核对日期 2026-12-24', { exact: true }).waitFor()
    await page.getByText('JCR 2025 版 IF 1.30', { exact: true }).waitFor()
    assert.ok(await page.getByRole('dialog').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
    await page.getByRole('button', { name: '关闭详情' }).click()
    entry.impact_factor_review.sourceUrl = 'javascript:void(0)'
    entry.journal_abbr_source = 'official'
    entry.journal_abbr_source_url = 'https://user:secret@example.org/private'
    await open()
    await page.getByText('简称来源 · 官方用法', { exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: /主刊名参考|简称来源/ }).count(), 0)
    assert.equal(await source.count(), 0)
    assert.equal(await page.getByText('JCR 2025 版 IF 1.30', { exact: true }).count(), 0)
    await page.getByRole('button', { name: '关闭详情' }).click()
    console.log('PASS review editions, independent dates in Shanghai time and unsafe URL fallback')
    empty = true
    await open()
    await page.getByText('暂无期刊指标，待数据补充后展示。', { exact: true }).waitFor()
    assert.equal(await page.locator('.detail-metric').count(), 0)
    assert.equal(await page.locator('.detail-actions').count(), 0)
    console.log('PASS missing data: single quiet empty state, no empty colored tiles or footer')
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
