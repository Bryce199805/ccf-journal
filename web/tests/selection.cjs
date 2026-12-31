// Journal selection workflow with mocked APIs. Run as described in tests/README.md.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { readFile } = require('node:fs/promises')
const origin = process.env.CCF_TEST_ORIGIN || 'http://127.0.0.1:5173'
async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CCF_CHROMIUM_EXECUTABLE })
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 740 } })
    page.setDefaultTimeout(5000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    let stale = false, exportParams, missingRef
    const casSubject = 'CS, ML 计算机：人工智能'
    const entries = Array.from({ length: 5 }, (_, i) => ({
      id: i + 1, type: 'journal', ccf_abbr: 'J' + i, ccf_full: 'Journal ' + i, is_ccf: true,
      index_types: ['SCIE', 'SSCI'], ccf_level: 'B', ccf_domain: '人工智能', journalid: String(i + 1), impact_factor: i,
      is_favorite: true, tags: [], note: '', is_oa: 'Yes', acceptance_rate: i ? '较难' : '约25%',
    }))
    await page.route(origin + '/api/**', async route => {
      const req = route.request(), url = new URL(req.url())
      let json = {}
      if (url.pathname === '/api/entries/export') {
        exportParams = url.searchParams
        return route.fulfill({ body: 'test', contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      }
      if (url.pathname === '/api/favorites/status') {
        const body = req.postDataJSON()
        entries[body.entry_id - 1].submission_status = body.status
      }
      if (url.pathname === '/api/stats') json = {
        catalog_stale: stale, subjects: ['CS, ML', 'MULTIDISCIPLINARY APPLICATIONS'.repeat(3)],
        cas_subjects: [casSubject, 'OTHER 其他'],
        total_journals: 5, total_conferences: 20, ccf_journals: 4, non_ccf_journals: 1,
        data_updated_at: '2026-10-22T18:00:00Z',
        coverage: { scraped: 4, first_scraped_at: '2026-09-03T10:30:00Z', older_than_90_days: 2,
          impact_factors: 4, if_reviewed: 3, previous_if: 1, last_if_check: '2026-12-28T20:00:00Z',
          cas_zones: 3, cas_reviewed: 2, last_cas_check: '2026-12-24T05:00:00Z', jcr_zones: 4 },
      }
      if (url.pathname === '/api/entries') json = {
        data: entries.map(e => ({
          ...e,
          ...(url.searchParams.get('subject') && { subject_quartile: 'Q3', wos_zone: '1区' }),
          ...(url.searchParams.get('cas_subject') && { cas_subject_zone: '2区', latest_cas: '{"bigZone":"4区"}' }),
        })),
        total: 5, page: 1, total_pages: 1,
      }
      if (url.pathname.startsWith('/api/entries/')) {
        const ref = url.pathname.split('/').pop()
        if (ref === missingRef) return route.fulfill({ status: 404, json: { error: 'unknown journal' } })
        json = { entry: entries.find(e => String(e.id) === ref || 'issn-' + e.issn === ref) }
      }
      if (url.pathname === '/api/tags') json = { tags: [] }
      if (url.pathname === '/api/favorites') json = { entry_ids: entries.map(e => e.id) }
      await route.fulfill({ json })
    })
    const button = name => page.getByRole('button', { name, exact: true })
    const download = async name => {
      const file = page.waitForEvent('download')
      await button(name).click()
      return file
    }
    await page.goto(origin)
    await button('数据说明').click()
    const info = page.getByRole('dialog', { name: '期刊数据说明' })
    await info.getByText('2026-09-03 至 2026-10-23').waitFor()
    await info.getByText(/2 本采集已超过 90 天，1 本暂无采集日期/).waitFor()
    await info.getByText('最近核对 2026-12-29').waitFor()
    await info.getByText(/1 本发布版待核对，1 本暂无 IF/).waitFor()
    await info.getByText('最近核对 2026-12-24').waitFor()
    assert.ok(await info.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
    await page.keyboard.press('Escape')
    await info.waitFor({ state: 'detached' })
    await page.waitForFunction(() => document.activeElement?.textContent === '数据说明')
    console.log('PASS independent coverage dates, compact data dialog and keyboard focus restoration')
    await button('高级筛选').click()
    const casSelect = page.locator('[name=cas_subject]')
    const two = page.getByLabel('中科院小类 2区')
    assert.ok(await two.isDisabled())
    await casSelect.selectOption(casSubject)
    await two.check()
    await casSelect.selectOption('')
    assert.ok(!(await two.isChecked()))
    await casSelect.selectOption(casSubject)
    await two.check()
    await page.getByLabel('中科院小类 1区').check()
    await page.locator('[name=subject]').selectOption('CS, ML')
    await page.locator('[name=sci_type]').selectOption('SSCI')
    await page.locator('[name=oa]').selectOption('Hybrid')
    await page.locator('[name=min_if]').fill('3')
    await page.locator('[name=max_if]').fill('0')
    await button('应用筛选').click()
    await page.getByText('影响因子下限不能高于上限').waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const review = page.locator('[name=if_review]')
    await review.selectOption('missing')
    assert.ok(await page.locator('[name=min_if]').isDisabled())
    assert.ok(await page.locator('[name=max_if]').isDisabled())
    assert.equal(await page.getByText('影响因子下限不能高于上限').count(), 0)
    await review.selectOption('unverified')
    await page.locator('[name=min_if]').fill('0')
    const fetch = page.waitForRequest(req => req.url().includes('max_if=0'))
    await button('应用筛选').click()
    const query = new URL((await fetch).url()).searchParams
    assert.equal(query.get('subject'), 'CS, ML')
    assert.equal(query.get('cas_subject'), casSubject)
    assert.equal(query.get('cas_subject_zone'), '1区,2区')
    await page.getByText('中科院大类 4区').first().waitFor()
    await page.getByText('所选小类 2区').first().waitFor()
    assert.equal(query.get('if_review'), 'unverified')
    await page.getByText('所选学科 Q3').first().waitFor()
    await page.getByText('最高 JCR Q1').first().waitFor()
    const sort = page.getByRole('combobox', { name: '排序方式' })
    const descending = button('当前降序，切换升序')
    const controls = [button('筛选方案与历史'), page.getByRole('button', { name: /^高级筛选/ }), sort, descending]
    const boundsOf = async locators => Promise.all(locators.map(locator => locator.boundingBox()))
    const row = await boundsOf(controls)
    assert.ok(row.every(box => box.y === row[0].y && box.height >= 44), 'controls should fit one row at 320px')
    await sort.click()
    await page.getByRole('option', { name: 'CiteScore' }).click()
    const largeText = await page.addStyleTag({ content: 'html { font-size: 20px; }' })
    const [sortBox, arrowBox] = await boundsOf([sort, descending])
    assert.equal(Math.round(sortBox.y + sortBox.height / 2), Math.round(arrowBox.y + arrowBox.height / 2))
    assert.ok(await sort.locator('[data-slot=select-value]').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
    await largeText.evaluate(e => e.remove())
    await descending.click()
    await button('当前升序，切换降序').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('order'), 'asc')
    console.log('PASS sort direction and compact toolbar with active filters and larger text')
    const results = await download('导出结果 Excel')
    assert.equal(results.suggestedFilename(), 'ccf-results.xlsx')
    assert.equal(exportParams.get('subject'), 'CS, ML')
    assert.equal(exportParams.get('cas_subject'), casSubject)
    assert.equal(exportParams.get('cas_subject_zone'), '1区,2区')
    assert.equal(exportParams.get('max_if'), '0')
    assert.equal(exportParams.get('if_review'), 'unverified')
    assert.equal(exportParams.get('sort'), 'cite_score')
    assert.equal(exportParams.get('order'), 'asc')
    for (const key of ['page', 'per_page', 'device_id']) assert.equal(exportParams.has(key), false)
    await page.reload()
    await page.getByText('SCIE · SSCI', { exact: true }).first().waitFor()
    assert.equal(new URL(page.url()).searchParams.get('sci_type'), 'SSCI')
    await button('移除中科院小类 · 计算机：人工智能 · CS, ML · 1区、2区').click()
    for (const key of ['cas_subject', 'cas_subject_zone']) assert.ok(!new URL(page.url()).searchParams.has(key))
    await button('移除IF 发布版待核对').click()
    assert.ok(!new URL(page.url()).searchParams.has('if_review'))
    await button('移除SSCI').click()
    await button('移除Hybrid').click()
    assert.ok(!new URL(page.url()).searchParams.has('oa'))
    await page.getByRole('button', { name: /^高级筛选/ }).click()
    await casSelect.selectOption(casSubject)
    await review.selectOption('missing')
    const missing = page.waitForRequest(req => req.url().includes('if_review=missing'))
    await button('应用筛选').click()
    const missingParams = new URL((await missing).url()).searchParams
    for (const key of ['min_if', 'max_if']) assert.ok(!missingParams.has(key))
    await button('移除暂无 IF').waitFor()
    await button('会议').click()
    assert.ok(!new URL(page.url()).searchParams.has('cas_subject'))
    assert.ok(!new URL(page.url()).searchParams.has('if_review'))
    assert.ok(!new URL(page.url()).searchParams.has('subject'))
    await button('期刊').click()
    console.log('PASS advanced filter ranges, literal subject, URL restoration and conference switch')
    const progress = page.getByLabel('J0 投稿状态')
    await progress.selectOption('审稿中')
    await page.waitForFunction(() => document.querySelector('[aria-label="J0 投稿状态"]:enabled')?.value === '审稿中')
    await page.goto(origin + '/?favOnly=true&layout=table')
    await page.getByLabel('筛选投稿状态').selectOption('审稿中')
    await button('移除审稿中').waitFor()
    await download('导出结果 Excel')
    assert.equal(exportParams.get('favorites'), '1')
    assert.equal(exportParams.get('status'), '审稿中')
    assert.ok(exportParams.get('device_id'))
    assert.equal(await progress.inputValue(), '审稿中')
    await progress.selectOption('')
    await page.waitForFunction(() => document.querySelector('[aria-label="J0 投稿状态"]:enabled')?.value === '')
    console.log('PASS submission status update, favorite filter and clearing from table')
    await button('加入对比 J0').click()
    assert.equal(await button('开始对比').isDisabled(), true)
    await button('卡片视图').click()
    for (const i of [1, 2, 3]) await button('加入对比 J' + i).click()
    assert.equal(await button('加入对比 J4').isDisabled(), true)
    await button('开始对比').click()
    const comparison = page.getByRole('dialog')
    await comparison.getByText('约25%').waitFor()
    assert.equal(await comparison.getByText('0', { exact: true }).count(), 1)
    await comparison.getByLabel('只看差异').check()
    assert.equal(await comparison.getByText('开放获取').count(), 0)
    assert.equal(await comparison.getByText('影响因子', { exact: true }).count(), 1)
    assert.ok(await comparison.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
    await page.keyboard.press('Escape')
    await button('移除对比 J2').click()
    await button('移除对比 J3').click()
    await button('开始对比').click()
    await comparison.getByText('约25%').waitFor()
    assert.ok(await comparison.locator('table').evaluate(e => e.scrollWidth <= e.parentElement.clientWidth + 1))
    await page.keyboard.press('Escape')
    await button('清空').click()
    await page.getByLabel('期刊对比栏').waitFor({ state: 'detached' })
    console.log('PASS comparison across views, 2–4 limit, zero metric and differences')
    for (const i of [2, 3]) Object.assign(entries[i], {
      journal_abbr: 'SR', ambiguous_abbr: true, issn: '0000-000' + i,
      impact_factor_review: i === 2 ? { edition: 2026, previous: 1.2, checkedAt: '2026-12-29T00:00:00Z', sourceUrl: 'https://example.org/jcr' } : undefined,
      publisher: i === 2 ? '=3+4' : 'A, "B"', note: 'private note',
      latest_cas: JSON.stringify({ bigZone: '1区', smallCategories: [
        { category: 'OTHER 其他', zone: '1区' }, { category: casSubject, zone: i + '区' },
      ] }),
      wos_zone: '1区', jif: JSON.stringify([{ subject: 'OTHER', quartile: 'Q1' },
        { subject: 'cs, ml', quartile: 'Q' + i }, { subject: 'CS, ML', quartile: 'Q' + i }]),
    })
    await page.goto(origin + '/?subject=CS%2C+ML&cas_subject=' + encodeURIComponent(casSubject))
    for (const i of [2, 3]) await button('加入对比 SR · 0000-000' + i).click()
    await page.reload()
    await button('移除对比 SR · 0000-0002').waitFor()
    await button('开始对比').click()
    await comparison.getByText('所选学科 JCR').waitFor()
    assert.deepEqual(await comparison.getByRole('row', { name: /所选小类分区/ }).getByRole('cell').allTextContents(), ['2区', '3区'])
    assert.deepEqual(await comparison.getByRole('row', { name: /所选学科 JCR/ }).getByRole('cell').allTextContents(), ['Q2', 'Q3'])
    assert.deepEqual(await comparison.getByRole('row', { name: /最高 JCR/ }).getByRole('cell').allTextContents(), ['Q1', 'Q1'])
    assert.deepEqual(await comparison.getByRole('row', { name: /IF 发布版/ }).getByRole('cell').allTextContents(), ['JCR 2026', '待核对'])
    assert.deepEqual(await comparison.getByRole('row', { name: /上版 IF/ }).getByRole('cell').allTextContents(), ['1.2（JCR 2025）', '—'])
    assert.deepEqual(await comparison.getByRole('columnheader').allTextContents(), ['指标', 'SR · 0000-0002', 'SR · 0000-0003'])
    assert.equal(await comparison.getByText('5 年影响因子').count(), 0)
    assert.ok(await comparison.locator('table').evaluate(e => e.scrollWidth <= e.parentElement.clientWidth + 1))
    await comparison.getByLabel('只看差异').check()
    const csv = await download('导出对比 CSV')
    assert.equal(csv.suggestedFilename(), 'ccf-comparison.csv')
    const text = await readFile(await csv.path(), 'utf8')
    assert.ok(text.startsWith('\uFEFF"指标","SR · 0000-0002","SR · 0000-0003"'))
    assert.ok(text.includes('"所选 JIF 学科","CS, ML","CS, ML"'))
    assert.ok(text.includes(`"所选中科院小类","${casSubject}","${casSubject}"`))
    assert.ok(text.includes('"所选小类分区","2区","3区"'))
    assert.ok(text.includes('"所选学科 JCR","Q2","Q3"'))
    assert.ok(text.includes('"IF 发布版","JCR 2026","待核对"'))
    assert.ok(text.includes(`"出版商","'=3+4","A, ""B"""`))
    assert.ok(!text.includes('最高 JCR') && !text.includes('private note'))
    console.log('PASS filtered export scope and comparison CSV with visible differences, quotes and safe text')
    await button('保存组合').click()
    const name = page.getByRole('textbox', { name: '对比组合名称', exact: true })
    await name.fill('  同名刊  ')
    await page.evaluate(() => {
      window.originalSet = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('ccf:library:') && this === localStorage) throw new DOMException('Quota', 'QuotaExceededError')
        return window.originalSet.call(this, key, value)
      }
    })
    await button('保存').click()
    await comparison.getByRole('alert').filter({ hasText: '本地存储设置' }).waitFor()
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSet })
    await button('保存').click()
    await comparison.getByRole('status').filter({ hasText: '同名刊' }).waitFor()
    const record = await page.evaluate(() => JSON.parse(localStorage['ccf:library:guest:' + localStorage.ccf_devid]).comparisons[0])
    assert.deepEqual(record.choices.map(c => c.id), ['issn-0000-0002','issn-0000-0003'])
    assert.equal(record.name, '同名刊')
    assert.ok(!JSON.stringify(record).includes('private note') && !JSON.stringify(record).includes('impact_factor'))
    await button('保存组合').click()
    await name.fill('同名刊')
    await button('保存').click()
    await comparison.getByRole('alert').filter({ hasText: '已有同名对比组合' }).waitFor()
    await button('取消').click()
    await page.keyboard.press('Escape')
    await button('会议').click()
    assert.equal(await page.getByLabel('期刊对比栏').count(), 0)
    await button('期刊').click()
    await button('移除对比 SR · 0000-0003').waitFor()
    await button('清空').click()
    await page.getByLabel('期刊对比栏').waitFor({ state: 'detached' })
    console.log('PASS distinct ISSNs, selected subject and best JCR, missing rows, reload and switching')
    await page.goto(origin + '/?min_if=2&oa=Hybrid')
    await page.getByRole('textbox', { name: '搜索名称、简称、ISSN、出版社' }).fill('My journal')
    await page.waitForFunction(() => Object.keys(localStorage).some(key => key.startsWith('ccf:library:') && JSON.parse(localStorage[key]).searches.includes('My journal')))
    await button('查看 J0 详情').click()
    await page.getByText('期刊信息', { exact: true }).waitFor()
    await button('关闭详情').click()
    await button('筛选方案与历史').click()
    await button('My journal').waitFor()
    await button('J0 · Journal 0').waitFor()
    await page.getByLabel('方案名称').fill('备选')
    await button('保存当前筛选').click()
    await button('备选').waitFor()
    await button('清空历史').click()
    assert.equal(await button('My journal').count(), 0)
    await button('查看对比 同名刊').waitFor()
    entries[2].impact_factor = 8.9
    await button('查看对比 同名刊').click()
    const saved = page.getByRole('dialog', { name: '同名刊' })
    await saved.getByText('8.9', { exact: true }).waitFor()
    assert.ok(await saved.getByLabel('只看差异').isChecked())
    assert.deepEqual(await saved.getByRole('row', { name: /所选学科 JCR/ }).getByRole('cell').allTextContents(), ['Q2', 'Q3'])
    assert.deepEqual(await saved.getByRole('row', { name: /所选小类分区/ }).getByRole('cell').allTextContents(), ['2区', '3区'])
    assert.equal(await saved.getByText('最高 JCR', { exact: true }).count(), 0)
    assert.ok(await saved.evaluate(e => e.scrollWidth <= e.clientWidth + 1))
    await page.keyboard.press('Escape')
    await button('查看对比 同名刊').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('query'), 'My journal')
    assert.equal(await page.getByLabel('期刊对比栏').count(), 0)
    console.log('PASS local comparison, refreshed values, stable order, selected subject, history and storage failure')
    await page.goto(origin)
    await button('筛选方案与历史').click()
    await button('备选').click()
    await button('移除Hybrid').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('min_if'), '2')
    assert.equal(new URL(page.url()).searchParams.get('query'), 'My journal')
    const device = await page.evaluate(() => localStorage.ccf_devid)
    await page.evaluate(() => localStorage.setItem('ccf_devid', 'different-device'))
    await page.reload()
    await button('筛选方案与历史').click()
    await button('保存当前筛选').waitFor()
    assert.equal(await button('备选').count(), 0)
    assert.equal(await button('查看对比 同名刊').count(), 0)
    await page.evaluate(device => {
      localStorage.setItem('ccf_devid', device)
      const key = 'ccf:library:guest:' + device
      const data = JSON.parse(localStorage[key])
      data.searches = 'invalid'
      data.comparisons.push({ name: '损坏组合', choices: [data.comparisons[0].choices[0], { id: '../other' }] })
      localStorage.setItem(key, JSON.stringify(data))
    }, device)
    await page.reload()
    await button('筛选方案与历史').click()
    await button('查看对比 同名刊').waitFor()
    assert.equal(await button('查看对比 损坏组合').count(), 0)
    missingRef = 'issn-0000-0003'
    await button('查看对比 同名刊').click()
    await saved.getByRole('alert').filter({ hasText: '找不到 SR · 0000-0003' }).waitFor()
    assert.ok(await saved.getByRole('button', { name: '导出对比 CSV' }).isDisabled())
    await page.keyboard.press('Escape')
    await saved.waitFor({ state: 'detached' })
    missingRef = undefined
    await button('删除对比 同名刊').click()
    await button('查看对比 同名刊').waitFor({ state: 'detached' })
    await button('备选').waitFor()
    console.log('PASS saved filters, search and reading history, clear and per-device storage')
    stale = true
    await page.reload()
    const warning = page.getByRole('alert').filter({ hasText: '本次目录更新失败' })
    await warning.waitFor()
    const bounds = await warning.boundingBox()
    assert.ok((await page.getByRole('link', { name: '查看 GitHub 仓库' }).boundingBox()).y >= bounds.y + bounds.height)
    console.log('PASS visible stale catalog warning')
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
main().catch(err => { console.error(err); process.exitCode = 1 })
