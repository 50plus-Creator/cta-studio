import { openPanel } from './editorPanels'
import { expect, test } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'

test('advertising presets keep CTA data and render the saved sizes in HTML and ZIP', async ({ page, browser }, testInfo) => {
  await page.goto('/?project=christmas-jewelry')
  const workspace = testInfo.outputPath('workspace')
  await openPanel(page, 'Settings')
  await page.getByLabel('Workspace folder').fill(workspace)
  await page.getByRole('button', { name: 'Open Workspace', exact: true }).click()
  await openPanel(page, 'Settings')
  await expect(page.getByText(workspace, { exact: true })).toHaveCount(1)

  const advertising = page.getByLabel('Advertising Type', { exact: true })
  const ratio = page.getByLabel('Canvas Size', { exact: true })
  const canvas = page.locator('#cta-export-canvas')
  const expectedSize = async (width: number, height: number) => {
    await expect(canvas).toHaveCSS('width', width + 'px')
    await expect(canvas).toHaveCSS('height', height + 'px')
  }
  await expect(advertising).toHaveValue('mobile')
  await expectedSize(1080, 1920)
  const actions = canvas.locator('.visual-action-card')
  await expect(actions).toHaveCount(3)
  await expect(canvas.locator('video')).toHaveJSProperty('controls', true)

  for (const [type, formats] of [
    ['digital-signage', ['16:9', '9:16']],
    ['kiosk', ['9:16', '16:9']],
    ['web', ['16:9', '1:1', '4:5']],
    ['sns', ['9:16', '1:1', '4:5']],
  ] as const) {
    await advertising.selectOption(type)
    expect(await ratio.locator('option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value))).toEqual(formats)
    await expect(ratio).toHaveValue(formats[0])
  }
  await ratio.selectOption('4:5')
  await expectedSize(1080, 1350)
  await expect(actions).toHaveCount(3)

  await advertising.selectOption('digital-signage')
  await expectedSize(1920, 1080)
  await expect(actions).toHaveCount(0)
  await expect(page.getByText('CTA actions', { exact: true })).toHaveCount(0)
  await expect(canvas.locator('.visual-contact-item')).toContainText('01000000000')
  await expect(canvas.locator('.visual-qr svg')).toBeVisible()
  await expect(canvas.locator('.visual-qr a')).toHaveCount(0)
  await expect(canvas.locator('video')).toHaveCSS('object-fit', 'contain')
  await expect(canvas.locator('video')).toHaveJSProperty('controls', false)
  const placement = await canvas.evaluate((element) => {
    const media = element.querySelector('.section-hero')!.getBoundingClientRect()
    const contact = element.querySelector('.section-contact')!.getBoundingClientRect()
    return media.right <= contact.left + 1
  })
  expect(placement).toBe(true)
  await ratio.selectOption('9:16')
  await expectedSize(1080, 1920)
  await ratio.selectOption('16:9')

  const name = 'Signage ratio verification'
  await page.getByLabel('Project Name', { exact: true }).fill(name)
  await page.getByRole('button', { name: 'Save As', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Open project' }).locator('option:checked')).toHaveText(name)
  const id = await page.getByRole('combobox', { name: 'Open project' }).inputValue()
  const readProject = async (key: string) => JSON.parse(await readFile(join(workspace, 'Projects', key + '.json'), 'utf8'))
  const copy = await readProject(id)
  const original = await readProject('christmas-jewelry')
  expect(copy.advertising).toEqual({ type: 'digital-signage', ratio: '16:9' })
  expect(original.advertising).toBeUndefined()
  expect(copy.actions).toEqual(original.actions)
  await ratio.selectOption('9:16')
  await page.getByRole('button', { name: 'Save Project', exact: true }).click()
  await expect.poll(async () => (await readProject(id)).advertising.ratio).toBe('9:16')
  await page.reload()
  await expect(advertising).toHaveValue('digital-signage')
  await expect(ratio).toHaveValue('9:16')
  await ratio.selectOption('16:9')

  for (const [label, extension] of [['Export HTML', 'html'], ['Export HTML ZIP', 'zip']]) {
    const output = join(workspace, 'Exports', `${name}.${extension}`)
    await page.getByRole('tab', { name: 'Export' }).click()
    await page.getByRole('button', { name: label, exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: output })).toBeVisible()
    let html = output
    if (extension === 'zip') {
      const unpacked = testInfo.outputPath('unpacked')
      for (const [file, bytes] of Object.entries(unzipSync(await readFile(output)))) {
        const destination = join(unpacked, file)
        await mkdir(dirname(destination), { recursive: true })
        await writeFile(destination, bytes)
      }
      html = join(unpacked, 'index.html')
    }
    const offline = await browser.newPage({ offline: true })
    await offline.goto(pathToFileURL(html).href)
    const ad = offline.locator('#main-ad video')
    await expect(ad).toHaveJSProperty('controls', false)
    await expect.poll(() => ad.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0)
    await ad.evaluate((video: HTMLVideoElement) => { video.currentTime = video.duration - 0.2 })
    const exportedCanvas = offline.locator('#cta-export-canvas')
    await expect(exportedCanvas).toBeVisible()
    await expect(exportedCanvas).toHaveCSS('width', '1920px')
    await expect(exportedCanvas).toHaveCSS('height', '1080px')
    await expect(exportedCanvas.locator('a, button')).toHaveCount(0)
    await expect(exportedCanvas.locator('video')).toHaveJSProperty('loop', true)
    await offline.close()
  }
})
