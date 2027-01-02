// Run against Vite with Playwright available: node web/tests/experience.cjs
// All API calls are mocked; no account or production data is modified.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const origin = process.env.CCF_TEST_ORIGIN || 'http://127.0.0.1:5173'

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CCF_CHROMIUM_EXECUTABLE })
  try {
    const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 390, height: 844 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    let listFailure = false, detailFailure = false, mutationFailure = false, delay = 0
    let favoriteReads = 0, favorite = false, note = '原始备注', favoriteWrites = 0, noteWrites = 0, lastParams
    const entry = {
      id: 1, type: 'journal', is_ccf: true, ccf_level: 'A', ccf_abbr: 'CATALOG', journal_abbr: 'TEST',
      ccf_full: 'International Journal of Computer Science and Distributed Systems',
      ccf_domain: '人工智能', publisher: 'Test Publisher', tags: ['研究'], note,
      is_favorite: false, journalid: '1', wos_status: 'source_missing', wos_reason: '暂无分区来源，请稍后查看',
      cas2025: JSON.stringify({ bigZone: '1区', bigCategory: '计算机科学', smallZone: '2区', smallCategory: '人工智能', isTop: true }),
    }
    await page.route(`${origin}/api/**`, async route => {
      const request = route.request(), url = new URL(request.url()), path = url.pathname
      let body = {}, status = 200
      if (path === '/api/auth/me') body = { user: { id: 1, username: 'reader' } }
      else if (path === '/api/entries') {
        lastParams = url.searchParams
        const type = lastParams.get('type')
        const query = lastParams.get('q')
        const pageNumber = Number(lastParams.get('page') || 1)
        if (delay) await new Promise(resolve => setTimeout(resolve, delay))
        status = listFailure ? 503 : 200
        body = { data: query === 'missing' ? [] : [{ ...entry, type, ccf_abbr: type === 'conference' ? 'CONF' : 'CATALOG', journal_abbr: type === 'conference' ? null : 'TEST', note, is_favorite: favorite }], total: query === 'missing' ? 0 : 999, page: pageNumber, total_pages: 50 }
        if (query === 'old') body.data[0].matched_abbr_alias = 'OLD'
      } else if (path === '/api/entries/1') {
        status = detailFailure ? 503 : 200
        body = { entry: { ...entry, note, is_favorite: favorite } }
      } else if (path === '/api/stats') body = { total_journals: 452, total_conferences: 381 }
      else if (path === '/api/tags') body = { tags: [{ id: 1, name: '研究', color: 'blue' }] }
      else if (path === '/api/favorites' && request.method() === 'GET') {
        favoriteReads++
        body = { entry_ids: favorite ? [1] : [] }
      }
      else if (path === '/api/favorites' && request.method() !== 'GET') {
        favoriteWrites++
        await new Promise(resolve => setTimeout(resolve, 300))
        status = mutationFailure ? 503 : 200
        if (!mutationFailure) favorite = request.method() === 'POST'
      } else if (path === '/api/notes' && request.method() !== 'GET') {
        noteWrites++
        await new Promise(resolve => setTimeout(resolve, 300))
        status = mutationFailure ? 503 : 200
        if (!mutationFailure) note = request.postDataJSON().content
      }
      await route.fulfill({ status, json: body })
    })
    const openList = async (query = '') => {
      await page.goto(origin + query)
      await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).waitFor()
    }
    const check = async (name, test) => { await test(); console.log('PASS', name) }
    await check('cards and table explain only a matched abbreviation alias', async () => {
      await openList('?query=old')
      await page.getByText('检索别名 OLD', { exact: true }).waitFor()
      await page.getByRole('button', { name: '表格视图' }).click()
      await page.locator('table').getByText('检索别名 OLD', { exact: true }).waitFor()
      await page.getByRole('button', { name: '卡片视图' }).click()
      await openList()
      assert.equal(await page.getByText('检索别名 OLD', { exact: true }).count(), 0)
    })
    await check('hidden favorite tag is removed; view switch keeps page; URL restores filters', async () => {
      await openList('?favOnly=true&tag=研究&page=3')
      await page.getByText('CCF 标注 CATALOG', { exact: true }).waitFor()
      assert.equal(lastParams.get('tag'), '研究')
      await page.locator('header').getByRole('button', { name: '收藏', exact: true }).click()
      await page.waitForFunction(() => !location.search.includes('tag='))
      await page.waitForTimeout(150)
      assert.equal(lastParams.get('tag'), null)
      await openList('?page=3')
      await page.getByRole('button', { name: '表格视图' }).click()
      await page.locator('table').getByText('CCF 标注 CATALOG', { exact: true }).waitFor()
      assert.equal(new URL(page.url()).searchParams.get('page'), '3')
      await page.reload()
      await page.locator('table').waitFor()
      assert.equal(await page.getByRole('button', { name: '表格视图' }).getAttribute('aria-pressed'), 'true')
      await page.goBack()
      await page.locator('h2').filter({ hasText: /^TEST$/ }).waitFor()
      assert.equal(new URL(page.url()).searchParams.get('page'), '3')
    })
    await check('detail link shares only the entry and restores list history', async () => {
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
      await openList('?favOnly=true&tag=研究&page=3')
      const listUrl = page.url()
      await page.getByRole('button', { name: '查看 TEST 详情' }).click()
      await page.getByRole('dialog').getByText('TEST', { exact: true }).waitFor()
      await page.getByRole('dialog').getByText('CCF 标注 CATALOG', { exact: true }).waitFor()
      await page.getByRole('button', { name: '复制链接' }).click()
      await page.getByRole('button', { name: '已复制' }).waitFor()
      const link = await page.evaluate(() => navigator.clipboard.readText())
      assert.equal(link, origin + '/?entry=1')
      await page.reload()
      await page.getByRole('dialog').getByText(entry.ccf_full, { exact: true }).waitFor()
      await page.goBack()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      assert.equal(page.url(), listUrl)
      await page.goForward()
      await page.getByRole('dialog').waitFor()
      await page.goto(link)
      await page.getByRole('dialog').getByText(entry.ccf_full, { exact: true }).waitFor()
      await page.getByRole('button', { name: '关闭详情' }).click()
      assert.equal(page.url(), origin + '/')
    })
    await check('search clear, no-result recovery, and selected filter removal', async () => {
      await openList('?catalog=ccf')
      await page.getByRole('textbox', { name: '搜索名称、简称、ISSN、出版社' }).fill('missing')
      await page.getByRole('button', { name: '仅匹配简称' }).click()
      await page.getByRole('button', { name: '恢复普通搜索' }).click()
      const restored = new URL(page.url()).searchParams
      assert.equal(restored.get('query'), 'missing')
      assert.equal(restored.get('catalog'), 'ccf')
      assert.equal(restored.has('abbrOnly'), false)
      await page.getByRole('heading', { name: '没有匹配结果' }).waitFor()
      await page.getByRole('button', { name: '清除搜索和筛选' }).click()
      await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).waitFor()
      await page.getByRole('button', { name: /筛选条件/ }).click()
      await page.getByRole('button', { name: '人工智能', exact: true }).click()
      await page.getByRole('button', { name: '移除人工智能' }).click()
      assert.equal(new URL(page.url()).searchParams.has('domains'), false)
    })
    await check('slow type switch does not render journal data as conference data', async () => {
      delay = 700
      await page.getByRole('button', { name: '会议', exact: true }).click()
      await page.getByText('正在加载目录…').waitFor()
      assert.equal(await page.locator('h2').filter({ hasText: /^TEST$/ }).count(), 0)
      await page.getByRole('heading', { name: 'CONF', exact: true }).waitFor()
      delay = 0
    })
    await check('list and detail failures offer working retries', async () => {
      listFailure = true
      await page.goto(origin)
      await page.getByRole('alert').filter({ hasText: '加载失败' }).waitFor()
      assert.equal(await page.getByText('没有匹配结果', { exact: true }).count(), 0)
      listFailure = false
      await page.getByRole('button', { name: '重试', exact: true }).click()
      await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).waitFor()
      detailFailure = true
      await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).focus()
      await page.keyboard.press('Enter')
      await page.getByRole('dialog').getByRole('alert').waitFor()
      detailFailure = false
      await page.getByRole('dialog').getByRole('button', { name: '重试', exact: true }).click()
      await page.getByText('期刊信息', { exact: true }).waitFor()
      await page.getByText(entry.wos_reason, { exact: true }).waitFor()
      await page.keyboard.press('Escape')
      assert.equal(await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).evaluate(e => e === document.activeElement), true)
    })
    await check('tagging a journal requires a favorite', async () => {
      await page.getByRole('button', { name: '标签', exact: true }).click()
      await page.getByText('请先收藏此期刊，再添加标签。').waitFor()
      assert.equal(await page.getByRole('button', { name: '研究', exact: true, pressed: true }).count(), 0)
      await page.keyboard.press('Escape')
    })
    await check('favorite blocks duplicate writes and recovers after failure', async () => {
      mutationFailure = true
      const star = page.locator('[data-slot="card"]').getByRole('button', { name: '收藏', exact: true })
      await star.evaluate(element => { element.click(); element.click() })
      await page.getByRole('alert').filter({ hasText: '收藏操作失败' }).waitFor()
      assert.equal(favoriteWrites, 1)
      mutationFailure = false
      const before = favoriteReads
      await star.click()
      await page.locator('[data-slot="card"]').getByRole('button', { name: '取消收藏', exact: true }).waitFor()
      assert.equal(favoriteWrites, 2)
      await page.locator('header').getByText('(1)', { exact: true }).waitFor()
      assert.equal(favoriteReads, before)
    })
    await check('tagged favorite removal needs confirmation and sends the visible labels', async () => {
      const remove = page.locator('[data-slot="card"]').getByRole('button', { name: '取消收藏', exact: true })
      await remove.click()
      await page.getByRole('dialog').getByText(/研究.*投稿状态和备注会保留/).waitFor()
      await page.getByRole('button', { name: '保留收藏' }).click()
      assert.equal(favoriteWrites, 2)
      await remove.click()
      const deletion = page.waitForRequest(r => r.method() === 'DELETE' && r.url().includes('/favorites'))
      await page.getByRole('button', { name: '确认取消收藏' }).click()
      assert.deepEqual((await deletion).postDataJSON().tags, ['研究'])
      await page.locator('[data-slot="card"]').getByRole('button', { name: '收藏', exact: true }).click()
      await remove.waitFor()
      assert.equal(await page.getByRole('dialog').count(), 0)
    })
    await check('IME composition and newline do not save; failed note draft survives retry', async () => {
      await page.getByRole('button', { name: '备注', exact: true }).click()
      const editor = page.getByRole('textbox', { name: '备注内容' })
      await editor.fill('新的中文备注')
      await editor.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', ctrlKey: true, isComposing: true })
      await page.keyboard.press('Enter')
      assert.equal(noteWrites, 0)
      mutationFailure = true
      await page.getByRole('button', { name: '保存备注', exact: true }).click()
      await page.getByRole('alert').filter({ hasText: '保存失败' }).waitFor()
      assert.ok((await editor.inputValue()).includes('新的中文备注'))
      mutationFailure = false
      await page.getByRole('button', { name: '保存备注', exact: true }).click()
      await editor.waitFor({ state: 'hidden' })
      assert.equal(note, '新的中文备注')
    })
    await check('draft survives layout, page and refresh, with explicit conflict resolution and discard', async () => {
      const editor = page.getByLabel('备注内容', { exact: true })
      const edit = () => page.getByRole('button', { name: '备注', exact: true }).click()
      await edit()
      await editor.fill('卡片中的草稿')
      await page.getByRole('button', { name: '表格视图' }).click()
      await edit()
      assert.equal(await editor.inputValue(), '卡片中的草稿')
      await editor.fill('表格中的草稿')
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await openList('?page=2')
      await page.reload()
      await edit()
      assert.equal(await editor.inputValue(), '表格中的草稿')
      const writes = noteWrites
      note = '其他设备刚保存的内容'
      await page.reload()
      await edit()
      await page.getByRole('alert').getByText(note, { exact: true }).waitFor()
      assert.equal(await editor.inputValue(), '表格中的草稿')
      assert.ok(await page.getByRole('button', { name: '保存备注' }).isDisabled())
      await editor.press('Control+Enter')
      assert.equal(noteWrites, writes)
      await page.getByRole('button', { name: '继续编辑草稿' }).click()
      const saving = page.waitForRequest(r => r.method() === 'PUT' && r.url().includes('/notes'))
      await page.getByRole('button', { name: '保存备注' }).click()
      assert.equal((await saving).postDataJSON().base, '其他设备刚保存的内容')
      await editor.waitFor({ state: 'hidden' })
      await page.getByText('表格中的草稿', { exact: true }).waitFor()
      await edit()
      await editor.fill('不要保存')
      await page.getByRole('button', { name: '取消编辑备注' }).click()
      await page.reload()
      await edit()
      assert.equal(await editor.inputValue(), '表格中的草稿')
      await page.getByRole('button', { name: '取消编辑备注' }).click()
      assert.ok(await page.evaluate(() => !Object.keys(sessionStorage).some(k => k.startsWith('ccf:draft:'))))
    })
    await check('tag manager opens from picker without opening journal details', async () => {
      await page.getByRole('button', { name: '标签', exact: true }).click()
      await page.getByRole('button', { name: '新建 / 管理标签', exact: true }).click()
      await page.getByRole('dialog', { name: '管理标签' }).waitFor()
      assert.equal(await page.getByLabel('新标签名称').count(), 0)
      await page.getByRole('dialog').getByRole('button', { name: '登录或注册' }).click()
      await page.getByRole('dialog', { name: '登录' }).waitFor()
      assert.equal(await page.getByRole('dialog').count(), 1)
      await page.keyboard.press('Escape')
    })
    await check('jump to page updates URL and results', async () => {
      await page.getByRole('spinbutton', { name: '跳至' }).fill('25')
      await page.getByRole('button', { name: '跳转', exact: true }).click()
      await page.getByText('第 25 / 50 页', { exact: true }).waitFor()
      assert.equal(new URL(page.url()).searchParams.get('page'), '25')
    })
    for (const width of [320, 390, 768, 1440]) {
      await check(`responsive overflow ${width}px`, async () => {
        await page.setViewportSize({ width, height: 844 })
        await openList('?domains=人工智能&levels=A')
        const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
        assert.ok(await fits())
        if (process.env.CCF_SCREENSHOTS) {
          require('node:fs').mkdirSync(process.env.CCF_SCREENSHOTS, { recursive: true })
          await page.screenshot({ path: `${process.env.CCF_SCREENSHOTS}/list-${width}.png`, fullPage: true })
        }
        await page.getByRole('button', { name: '查看 TEST 详情', exact: true }).click()
        await page.getByText('期刊信息', { exact: true }).waitFor()
        assert.ok(await page.getByRole('dialog').evaluate(e => e.scrollWidth <= e.clientWidth + 1))
        if (process.env.CCF_SCREENSHOTS) await page.screenshot({ path: `${process.env.CCF_SCREENSHOTS}/detail-${width}.png`, fullPage: true })
        await page.keyboard.press('Escape')
      })
    }
    await check('expired note write keeps the draft through same-account reauthentication', async () => {
      await page.evaluate(() => localStorage.setItem('ccf_token', 'old-session'))
      await openList()
      await page.route('**/api/notes', route => route.fulfill({ status: 401, json: {} }), { times: 1 })
      await page.route('**/api/auth/login**', route => {
        assert.equal(route.request().headers().authorization, undefined)
        return route.fulfill({ json: { token: 'renewed', user: { id: 1, username: 'reader' } } })
      })
      await page.getByRole('button', { name: '备注', exact: true }).click()
      const editor = page.getByLabel('备注内容', { exact: true })
      await editor.fill('保留我的草稿')
      await page.getByRole('button', { name: '保存备注' }).click()
      const dialog = page.getByRole('dialog', { name: '登录' })
      await dialog.getByLabel('用户名').fill('reader')
      await dialog.getByLabel('密码').fill('fixture-only')
      await dialog.locator('button[type=submit]').click()
      await dialog.waitFor({ state: 'hidden' })
      assert.equal(await editor.inputValue(), '保留我的草稿')
      await page.getByRole('button', { name: '保存备注' }).click()
      await editor.waitFor({ state: 'hidden' })
      assert.equal(note, '保留我的草稿')
    })
    await check('table notes and tags work without opening journal details', async () => {
      await openList('?layout=table')
      const row = page.locator('tbody tr').first()
      await row.getByRole('button', { name: '备注' }).click()
      await page.getByLabel('备注内容', { exact: true }).fill('表格备注')
      await page.getByRole('button', { name: '保存备注' }).click()
      await row.getByTitle('表格备注').waitFor()
      await row.getByRole('button', { name: '标签' }).click()
      await page.getByRole('button', { name: '研究', pressed: true }).waitFor()
      await page.getByRole('button', { name: '新建 / 管理标签' }).click()
      await page.getByLabel('新标签名称').fill('新标签')
      await page.route('**/api/tags/1', route => route.fulfill({ status: 409, json: {} }))
      await page.getByRole('button', { name: '删除标签 研究' }).click()
      await page.getByRole('alert').filter({ hasText: '标签正在使用中' }).waitFor()
      assert.equal(new URL(page.url()).searchParams.has('entry'), false)
      await page.keyboard.press('Escape')
    })
    await check('logout clears account notes before the guest list arrives', async () => {
      await page.evaluate(() => localStorage.setItem('ccf_token', 'mock-session'))
      note = '账号专属备注'
      await openList()
      await page.getByText(note, { exact: true }).waitFor()
      await page.getByRole('button', { name: '备注', exact: true }).click()
      await page.getByLabel('备注内容', { exact: true }).fill('账号专属草稿')
      delay = 500
      note = '游客备注'
      await page.getByRole('button', { name: '退出登录' }).click()
      assert.equal(await page.getByText('账号专属备注', { exact: true }).count(), 0)
      await page.getByText(note, { exact: true }).waitFor()
      await page.getByRole('button', { name: '备注', exact: true }).click()
      assert.equal(await page.getByLabel('备注内容', { exact: true }).inputValue(), '游客备注')
    })
    await check('registration submits the current guest device', async () => {
      const device = await page.evaluate(() => localStorage.getItem('ccf_devid'))
      let submittedDevice
      await page.route('**/api/auth/register**', route => {
        submittedDevice = new URL(route.request().url()).searchParams.get('device_id')
        return route.fulfill({ json: { token: 'registered-session', user: { id: 2, username: 'newreader' } } })
      })
      await page.getByRole('button', { name: '登录或注册' }).click()
      const dialog = page.getByRole('dialog')
      await dialog.getByRole('button', { name: '注册', exact: true }).click()
      await dialog.getByLabel('用户名').fill('newreader')
      await dialog.getByLabel('密码').fill('fixture-only')
      await dialog.locator('button[type=submit]').click()
      await page.getByRole('button', { name: '退出登录' }).waitFor()
      assert.ok(device)
      assert.equal(submittedDevice, device)
    })
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
