import { openPanel } from './editorPanels'
import { chromium, expect, test } from '@playwright/test'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'

test('Workspace migrates browser projects, isolates drafts, and saves exports to disk', async ({ baseURL }, testInfo) => {
  const root = testInfo.outputPath('workspace')
  const alternate = testInfo.outputPath('another-workspace')
  const profile = testInfo.outputPath('chrome-profile')
  const launch = async () => {
    const context = await chromium.launchPersistentContext(profile, { baseURL, channel: 'chrome' })
    await context.addInitScript(() => localStorage.setItem('cta-studio:ui-language', 'en'))
    return context
  }
  const id = 'christmas-jewelry'
  const originalKey = `cta-studio:project:${id}`
  const projectPath = join(root, 'Projects', `${id}.json`)
  const json = async (file: string) => JSON.parse(await readFile(file, 'utf8'))
  const goToProject = '/?project=' + id
  let browser = await launch()
  try {
    let page = browser.pages()[0]
    await page.goto(goToProject)
    await expect(page.getByRole('combobox', { name: 'Open project' })).toHaveValue(id)
    const baseline = await page.evaluate((key) => localStorage.getItem(key), originalKey)
    expect(baseline).toBeTruthy()

    await openPanel(page, 'Settings')
    await page.getByLabel('Workspace folder').fill(root)
    await page.getByRole('button', { name: 'Open Workspace', exact: true }).click()
    await openPanel(page, 'Settings')
    await expect(page.getByText(root, { exact: true })).toHaveCount(1)
    expect(await json(projectPath)).toEqual(JSON.parse(baseline!))
    const files = await readdir(root)
    expect(files).toEqual(expect.arrayContaining(['Projects', 'Templates', 'Assets', 'Exports', 'Backups', 'Cache']))
    const migration = (await readdir(join(root, 'Backups'))).find((name) => name.startsWith('browser-' + id))
    expect(migration).toBeTruthy()
    expect(await json(join(root, 'Backups', migration!))).toEqual(JSON.parse(baseline!))

    await page.getByRole('tab', { name: 'Format' }).click()
    await page.getByLabel('Ad Content Language').selectOption('ja')
    await expect.poll(async () => (await json(join(root, 'Cache', `draft-${id}.json`)).catch(() => null))?.locale).toBe('ja')
    expect((await json(projectPath)).locale).toBe('ko')
    await page.getByLabel('Project Name', { exact: true }).fill('Japan Workspace Campaign')
    await page.getByRole('button', { name: 'Save As', exact: true }).click()
    await expect(page.getByRole('combobox', { name: 'Open project' }).locator('option:checked')).toHaveText('Japan Workspace Campaign')
    const newId = await page.getByRole('combobox', { name: 'Open project' }).inputValue()
    expect(newId).not.toBe(id)
    const copyPath = join(root, 'Projects', `${newId}.json`)
    expect((await json(copyPath)).locale).toBe('ja')
    expect((await json(projectPath)).locale).toBe('ko')

    await page.getByLabel('Project Name', { exact: true }).fill('Japan Workspace Final')
    await page.getByRole('button', { name: 'Save Project', exact: true }).click()
    await expect(page.getByRole('combobox', { name: 'Open project' }).locator('option:checked')).toHaveText('Japan Workspace Final')
    await expect(page.getByRole('status').filter({ hasText: copyPath })).toBeVisible()
    expect((await json(copyPath)).project.name).toBe('Japan Workspace Final')
    expect(await page.evaluate((key) => localStorage.getItem(key), originalKey)).toBe(baseline)

    await browser.close()
    browser = await launch()
    page = browser.pages()[0]
    await page.goto('/?project=' + newId)
    await expect(page.getByRole('combobox', { name: 'Open project' })).toHaveValue(newId)
    await expect(page.getByLabel('Project Name', { exact: true })).toHaveValue('Japan Workspace Final')
    await page.getByRole('tab', { name: 'Format' }).click()
    await expect(page.getByLabel('Ad Content Language')).toHaveValue('ja')
    await expect(page.locator('.section-hero video')).toHaveAttribute('src', '/videos/reboa.mp4')
    await expect(page.locator('.visual-action-card[data-action-type="purchase"]')).toHaveAttribute('href', 'https://shopping.naver.com/')

    const draftName = 'Christmas Jewelry japan1 CTA'
    await page.getByLabel('Project Name', { exact: true }).fill(draftName)
    for (const [button, extension] of [['Export HTML', 'html'], ['Export HTML ZIP', 'zip']]) {
      const name = `${draftName}.${extension}`
      const file = join(root, 'Exports', name)
      await page.getByRole('tab', { name: 'Export' }).click()
      await page.getByRole('button', { name: button, exact: true }).click()
      await expect(page.getByRole('status').filter({ hasText: file })).toBeVisible()
      const bytes = await readFile(file)
      const html = extension === 'zip' ? strFromU8(unzipSync(bytes)['index.html']) : bytes.toString('utf8')
      expect(html).toContain('<html lang="ja">')
      expect(html).toContain(`<title>${draftName}</title>`)
    }
    expect((await readdir(join(root, 'Exports'))).sort()).toEqual([`${draftName}.html`, `${draftName}.zip`])
    expect((await json(copyPath)).project.name).toBe('Japan Workspace Final')

    await openPanel(page, 'Settings')
    await page.getByLabel('Workspace folder').fill(alternate)
    await page.getByRole('button', { name: 'Open Workspace', exact: true }).click()
    await openPanel(page, 'Settings')
    await expect(page.getByText(alternate, { exact: true })).toHaveCount(1)
    await openPanel(page, 'Settings')
    await page.getByLabel('Workspace folder').fill(root)
    await page.getByRole('button', { name: 'Open Workspace', exact: true }).click()
    await openPanel(page, 'Settings')
    await expect(page.getByText(root, { exact: true })).toHaveCount(1)
    await page.getByRole('combobox', { name: 'Open project' }).selectOption(newId)
    await expect(page.getByLabel('Project Name', { exact: true })).toHaveValue('Japan Workspace Final')
  } finally {
    await browser.close()
  }
})
