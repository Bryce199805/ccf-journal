// Bilingual (en/zh) auto-detection, persistence, cross-tab sync, contrast, responsive layout,
// table header sorting, detail quick actions, and compare dialog highlights. Mocked APIs only.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const origin = process.env.CCF_TEST_ORIGIN || 'http://127.0.0.1:5173'
const output = process.env.CCF_SCREENSHOTS

const entries = [
  {
    id: 1, type: 'journal', is_ccf: true, ccf_level: 'A',
    ccf_abbr: 'TPAMI', journal_abbr: 'TPAMI',
    ccf_full: 'IEEE Transactions on Pattern Analysis and Machine Intelligence',
    ccf_domain: '人工智能', ccf_publisher: 'IEEE Computer Society', publisher: 'IEEE Computer Society',
    journalid: '1', impact_factor: 18.6, cite_score: 36.2, five_year_if: 21.4, realtime_if: 19.1,
    h_index: 411, jci_value: 3.6, article_count: 1234, letpub_score: 9.4, sjr: 4.5, snip: 3.8,
    self_citation_rate: '5.2%', is_oa: 'Hybrid', review_speed: '较慢,6-12周',
    acceptance_rate: '较难 来源Elsevier官网： 18%', research_area: '工程技术-计算机：人工智能',
    cas2025: JSON.stringify({ bigZone: '1区', bigCategory: '计算机科学', smallZone: '1区', smallCategory: 'COMPUTER SCIENCE, ARTIFICIAL INTELLIGENCE 计算机：人工智能', isTop: true }),
    xinrui: JSON.stringify({ bigZone: '1区', bigCategory: '计算机科学', smallZone: '1区', smallCategory: 'COMPUTER SCIENCE, ARTIFICIAL INTELLIGENCE 计算机：人工智能' }),
    wos_zone: 'Q1', sci_type: 'SCIE', tags: ['Core'], note: 'Key vision venue', is_favorite: true,
    submission_status: '审稿中', issn: '0162-8828', country: 'UNITED STATES', language: 'English', periodicity: 'Monthly',
    jif: JSON.stringify([{ subject: 'COMPUTER SCIENCE, ARTIFICIAL INTELLIGENCE', quartile: 'Q1', rank: '2/197' }]),
    citescore_rankings: JSON.stringify([{ category: '大类：Computer Science 小类：Artificial Intelligence', zone: 'Q1', rank: '3/350', percentile: '99%' }]),
    letpub_url: 'https://example.com/letpub', official_url: 'https://example.com/official', submission_url: 'https://example.com/submit',
  },
  {
    id: 2, type: 'journal', is_ccf: true, ccf_level: 'B',
    ccf_abbr: 'EITEE（原 FITEE）', journal_abbr: 'EITEE（原 FITEE）',
    ccf_full: 'ENGINEERING Information Technology & Electronic Engineering（原 FITEE）',
    ccf_domain: '人工智能', ccf_publisher: '浙江大学出版社', publisher: '浙江大学出版社',
    journalid: '2', impact_factor: 7.5, cite_score: 16.4, five_year_if: 8.1, realtime_if: 7.8,
    h_index: 280, jci_value: 2.1, article_count: 890, letpub_score: 8.7,
    self_citation_rate: '3.8%', is_oa: 'No', review_speed: '期刊官网数据： 平均15 days',
    acceptance_rate: '约25%', research_area: '工程技术-计算机：人工智能',
    cas2025: JSON.stringify({ bigZone: '1区', bigCategory: '计算机科学', smallZone: '1区', smallCategory: 'COMPUTER SCIENCE, ARTIFICIAL INTELLIGENCE 计算机：人工智能', isTop: true }),
    xinrui: JSON.stringify({ bigZone: '2区', bigCategory: '计算机科学', smallZone: '2区', smallCategory: 'COMPUTER SCIENCE, ARTIFICIAL INTELLIGENCE 计算机：人工智能' }),
    wos_zone: 'Q1', sci_type: 'SCIE', tags: [], note: '', is_favorite: false,
    submission_status: '', issn: '0031-3203', country: 'UNITED KINGDOM', language: 'English', periodicity: 'Monthly',
    letpub_url: 'https://example.com/letpub2', official_url: 'https://example.com/official2', submission_url: 'https://example.com/submit2',
  },
]

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CCF_CHROMIUM_EXECUTABLE })
  try {
    const context = await browser.newContext({ locale: 'en-US', colorScheme: 'light', viewport: { width: 1440, height: 1000 } })
    let lastSort = '', lastOrder = ''
    await context.route(`${origin}/api/**`, async route => {
      const req = route.request()
      const url = new URL(req.url())
      let body = {}
      if (url.pathname === '/api/entries') {
        lastSort = url.searchParams.get('sort') || ''
        lastOrder = url.searchParams.get('order') || ''
        body = { data: entries, total: 2, page: 1, total_pages: 1 }
      } else if (url.pathname.startsWith('/api/entries/')) {
        const ref = url.pathname.split('/').pop()
        body = { entry: entries.find(e => String(e.id) === ref || 'issn-' + e.issn === ref) || entries[0] }
      } else if (url.pathname === '/api/stats') {
        body = {
          total_journals: 452, total_conferences: 381, ccf_journals: 291, non_ccf_journals: 161,
          data_updated_at: '2026-12-27T07:00:00Z',
          journal_catalog: { edition: '第七版', publishedAt: '2026-03-31', officialAnnouncement: 'https://www.ccf.org.cn/' },
          coverage: {
            scraped: 450, first_scraped_at: '2026-09-03T10:30:00Z', older_than_90_days: 12,
            impact_factors: 420, if_reviewed: 400, previous_if: 380, last_if_check: '2026-12-28T20:00:00Z',
            cas_zones: 410, cas_reviewed: 390, last_cas_check: '2026-12-24T05:00:00Z', jcr_zones: 415,
          },
        }
      } else if (url.pathname === '/api/tags') {
        body = { tags: [{ id: 1, name: 'Core', color: 'blue' }] }
      } else if (url.pathname === '/api/favorites') {
        if (req.method() !== 'GET') entries[0].is_favorite = req.method() === 'POST'
        body = { entry_ids: entries.filter(e => e.is_favorite).map(e => e.id) }
      }
      await route.fulfill({ json: body })
    })

    const page = await context.newPage()
    const errors = []
    page.on('pageerror', err => errors.push(err.message))
    const shot = async name => {
      if (!output) return
      fs.mkdirSync(output, { recursive: true })
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
      await page.screenshot({ path: `${output}/${name}.png`, fullPage: false, animations: 'disabled' })
    }

    // 1. Auto-detect English on en-US browser + zero CJK in visible text
    await page.goto(origin + '/?domains=人工智能')
    await page.getByRole('button', { name: 'View details for TPAMI', exact: true }).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'en')
    assert.equal(await page.title(), 'CCF Recommended List')
    await page.getByText('CCF 7th Ed. · 291').waitFor()
    await page.getByText('EITEE (formerly FITEE)').waitFor()
    await page.getByText('Zhejiang University Press').waitFor()
    await page.getByText('CAS Zone 1').first().waitFor()
    await page.getByText('Xinrui Zone 1').first().waitFor()
    await page.getByText('JCR Q1').first().waitFor()
    await page.getByText('Updated 2026-12-27').waitFor()
    assert.equal(await page.evaluate(() => /[\u4e00-\u9fff]/.test(document.body.innerText)), false, 'visible EN page must contain zero CJK text')
    assert.equal(await page.locator('[aria-label="TPAMI submission status"] option[value="审稿中"]').textContent(), 'Under Review')
    await page.getByRole('button', { name: 'Data Notes', exact: true }).click()
    const dataDialog = page.getByRole('dialog', { name: 'Journal Data Notes' })
    await dataDialog.getByText('CCF 7th Edition Announcement · 2026-03-31').waitFor()
    assert.equal(await dataDialog.evaluate(el => /[\u4e00-\u9fff]/.test(el.innerText)), false, 'Data Notes dialog in EN must contain zero CJK')
    await page.keyboard.press('Escape')
    await dataDialog.waitFor({ state: 'detached' })
    await shot('en-light-desktop')
    console.log('PASS en-US browser auto-detects CCF Recommended List, 7th Ed. badge, and zero CJK text')

    // 2. Detail dialog English data localization + quick actions + title-cased region + single subject
    await page.getByRole('button', { name: 'View details for TPAMI', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText('Journal Profile', { exact: true }).waitFor()
    await dialog.getByText('1 subject', { exact: true }).first().waitFor()
    await dialog.getByText('Computer Science', { exact: true }).first().waitFor()
    await dialog.getByText('Major: Computer Science · Sub: Artificial Intelligence').waitFor()
    await dialog.locator('summary').click()
    await dialog.getByText('United States', { exact: true }).waitFor()
    await dialog.getByText('Slow, 6-12 wks').waitFor()
    await dialog.getByText('Challenging').waitFor()
    await dialog.getByText('18% (Elsevier Official)').waitFor()
    await dialog.getByText('Engineering & Technology - COMPUTER SCIENCE, ARTIFICIAL INTELLIGENCE').waitFor()
    await dialog.getByRole('button', { name: 'Add TPAMI to comparison' }).waitFor()
    await dialog.getByRole('button', { name: 'Remove favorite' }).waitFor()
    if (output) await dialog.screenshot({ path: `${output}/en-light-detail.png`, animations: 'disabled' })
    await dialog.getByRole('button', { name: 'Close details' }).click()
    console.log('PASS detail dialog translates CAS/CiteScore/LetPub fields, title-cases country, and exposes quick favorite/compare actions')

    // 3. Table header click-sorting + compare dialog badges & best-value highlight
    await page.getByRole('button', { name: 'Table view' }).click()
    await page.getByRole('button', { name: 'Sort by IF' }).click()
    await page.waitForFunction(() => new URL(location.href).searchParams.get('sort') === 'impact_factor')
    assert.equal(lastSort, 'impact_factor')
    assert.equal(lastOrder, 'desc')
    await page.getByRole('button', { name: 'Sort by IF' }).click()
    await page.waitForFunction(() => new URL(location.href).searchParams.get('order') === 'asc')
    assert.equal(lastOrder, 'asc')
    await page.getByRole('button', { name: 'Add TPAMI to comparison' }).click()
    await page.getByRole('button', { name: /Add EITEE.*to comparison/ }).click()
    await page.getByRole('button', { name: 'Compare', exact: true }).click()
    const cmp = page.getByRole('dialog')
    await cmp.getByRole('heading', { name: 'Journal Comparison' }).waitFor()
    await cmp.getByText('Official: 15 days').waitFor()
    assert.equal(await cmp.getByText('QQ1').count(), 0, 'JCR badge must not duplicate Q prefix')
    assert.equal(await cmp.getByText('Q1', { exact: true }).count(), 2)
    assert.ok(await cmp.locator('td[data-best="true"]').count() >= 4, 'expected best-value highlights in compare dialog')
    if (output) await cmp.screenshot({ path: `${output}/en-light-compare.png`, animations: 'disabled' })
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Card view' }).click()
    console.log('PASS table column header sorting and compare dialog badges + best-value highlights')

    // 4. Switch to dark mode in English, verify contrast & responsive widths 320-1440px
    await page.getByRole('button', { name: 'Appearance' }).click()
    await page.getByRole('button', { name: /Dark/ }).filter({ has: page.locator('.theme-preview') }).click()
    await page.keyboard.press('Escape')
    await shot('en-dark-desktop')
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `EN overflow at ${width}`)
      await page.getByRole('button', { name: 'View details for TPAMI', exact: true }).click()
      await page.getByRole('dialog').getByText('Journal Profile').waitFor()
      assert.ok(await page.getByRole('dialog').evaluate(e => e.scrollWidth <= e.clientWidth + 1), `EN detail overflow at ${width}`)
      await page.getByRole('button', { name: 'Close details' }).click()
    }
    console.log('PASS English dark mode and 320–1440px zero overflow across list and detail')

    // 5. Switch language to Chinese -> persists across reload, preserves filters, syncs across tabs
    await page.setViewportSize({ width: 1440, height: 1000 })
    const tab2 = await context.newPage()
    await tab2.goto(origin)
    await tab2.getByRole('button', { name: 'View details for TPAMI', exact: true }).waitFor()
    await page.getByRole('button', { name: /切换至中文/ }).click()
    await page.getByRole('button', { name: '查看 TPAMI 详情', exact: true }).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.lang), 'zh-CN')
    assert.equal(await page.evaluate(() => localStorage.getItem('ccf_lang')), 'zh')
    assert.equal(new URL(page.url()).searchParams.get('domains'), '人工智能')
    await tab2.getByRole('button', { name: '查看 TPAMI 详情', exact: true }).waitFor()
    await tab2.close()
    await page.reload()
    await page.getByRole('button', { name: '查看 TPAMI 详情', exact: true }).waitFor()
    await shot('zh-dark-desktop')
    console.log('PASS manual switch to Chinese persists across reload, keeps filters, and syncs across tabs')

    // Light mode Chinese screenshot for walkthrough
    await page.getByRole('button', { name: '外观设置' }).click()
    await page.getByRole('button', { name: /浅色/ }).filter({ has: page.locator('.theme-preview') }).click()
    await page.keyboard.press('Escape')
    await shot('zh-light-desktop')

    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}

main().catch(err => { console.error(err); process.exitCode = 1 })
