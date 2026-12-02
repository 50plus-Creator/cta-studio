import { openPanel } from './editorPanels'
import { chromium, expect, test } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import jsQR from 'jsqr'
import { installTestSavePicker } from './savePicker'

test('save a named copy, reopen it after a Chrome restart, and export under its saved name', async ({ baseURL }, testInfo) => {
  const profile = testInfo.outputPath('chrome-profile')
  const launch = async () => {
    const context = await chromium.launchPersistentContext(profile, { baseURL, channel: 'chrome' })
    await context.addInitScript(() => localStorage.setItem('cta-studio:ui-language', 'en'))
    return context
  }
  const originalId = 'christmas-jewelry'
  const originalKey = 'cta-studio:project:' + originalId
  const first = await launch()
  let copyId: string
  let original: string | null
  try {
    const page = first.pages()[0]
    await page.goto('/?project=' + originalId)
    const picker = page.getByRole('combobox', { name: 'Open project' })
    const name = page.getByRole('textbox', { name: 'Project Name', exact: true })
    const save = page.getByRole('button', { name: 'Save Project', exact: true })
    const saveAs = page.getByRole('button', { name: 'Save As', exact: true })
    await expect(name).toHaveValue('Christmas Jewelry CTA')
    original = await page.evaluate((key) => localStorage.getItem(key), originalKey)
    expect(original).toBeTruthy()

    await name.fill('christmas jewelry cta')
    await saveAs.click()
    await expect(page.getByRole('alert')).toContainText('Enter a different name')
    await expect(picker).toHaveValue(originalId)
    await name.fill('December Campaign Copy')
    await saveAs.click()
    await expect(picker.locator('option:checked')).toHaveText('December Campaign Copy')
    copyId = await picker.inputValue()
    expect(copyId).toMatch(/^[\da-f-]{36}$/)
    expect(copyId).not.toBe(originalId)
    await expect(page.locator('.section-hero video')).toHaveAttribute('src', '/videos/reboa.mp4')
    await expect(page.locator('.visual-action-card[data-action-type="purchase"]')).toHaveAttribute('href', 'https://shopping.naver.com/')

    await name.fill('Demo Real Estate')
    await save.click()
    await expect(page.getByRole('alert')).toContainText('Enter a different name')
    await name.fill('December / Final Campaign')
    await save.click()
    await expect(page.getByRole('alert')).toContainText('valid filename')
    await name.fill('December Final Campaign')
    await openPanel(page, 'Content')
    await page.getByLabel('Headline', { exact: true }).fill('Copy headline')
    await save.click()
    await expect(picker.locator('option:checked')).toHaveText('December Final Campaign')
    await expect(picker).toHaveValue(copyId)
    expect(await page.evaluate((key) => localStorage.getItem(key), originalKey)).toBe(original)
  } finally {
    await first.close()
  }

  const reopened = await launch()
  await installTestSavePicker(reopened)
  try {
    const page = reopened.pages()[0]
    await page.goto('/?project=' + originalId)
    const picker = page.getByRole('combobox', { name: 'Open project' })
    await expect(picker).toHaveValue(originalId)
    await expect(page.getByRole('textbox', { name: 'Project Name', exact: true })).toHaveValue('Christmas Jewelry CTA')
    expect(await page.evaluate((key) => localStorage.getItem(key), originalKey)).toBe(original)
    await picker.selectOption(copyId)
    await openPanel(page, 'Content')
    await expect(page.getByLabel('Headline', { exact: true })).toHaveValue('Copy headline')
    await expect(page.getByRole('textbox', { name: 'Project Name', exact: true })).toHaveValue('December Final Campaign')
    const downloaded = page.waitForEvent('download')
    await page.getByRole('tab', { name: 'Export' }).click()
    await page.getByRole('button', { name: 'Export HTML ZIP', exact: true }).click()
    const zip = await downloaded
    expect(zip.suggestedFilename()).toBe('December Final Campaign.zip')
    const files = unzipSync(await readFile(await zip.path()))
    expect(strFromU8(files['index.html'])).toContain('<title>December Final Campaign</title>')
    expect(strFromU8(files['index.html'])).toContain('Copy headline')
    expect(Object.keys(files)).toContain('player.js')
  } finally {
    await reopened.close()
  }
})

test('Christmas Jewelry plays and saves independently of Demo Real Estate', async ({ page, context }, testInfo) => {
  await installTestSavePicker(context)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('response', (response) => { if (response.status() >= 400) errors.push(response.url()) })

  const picker = page.getByRole('combobox', { name: 'Open project' })
  const originalKey = 'cta-studio:project:demo-real-estate'
  const copyKey = 'cta-studio:project:christmas-jewelry'
  await page.goto('/?project=demo-real-estate')
  await page.getByRole('button', { name: 'Save Project' }).click()
  const original = await page.evaluate((key) => localStorage.getItem(key), originalKey)
  expect(original).toBeTruthy()

  await page.goto('/?project=christmas-jewelry')
  await expect(picker).toHaveValue('christmas-jewelry')
  const video = page.locator('.section-hero video')
  await expect(video).toHaveAttribute('src', '/videos/reboa.mp4')
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  expect(await video.evaluate((element: HTMLVideoElement) => element.loop && !element.paused && element.videoWidth > 0 && element.volume === 0.15)).toBe(true)
  const speaker = page.locator('.canvas-video-sound')
  if (await video.evaluate((element: HTMLVideoElement) => element.muted)) await speaker.click()
  await expect(speaker).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => video.evaluate((element: HTMLVideoElement & { webkitAudioDecodedByteCount: number }) => element.webkitAudioDecodedByteCount)).toBeGreaterThan(0)
  await video.evaluate((element: HTMLVideoElement) => { element.currentTime = element.duration - 0.25 })
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeLessThan(2)

  const cards = page.locator('.visual-action-card')
  const phone = cards.getByText('전화상담', { exact: true }).locator('..')
  const kakao = cards.getByText('카카오톡 상담', { exact: true }).locator('..')
  const purchase = cards.getByText('구매하기', { exact: true }).locator('..')
  await expect(phone).toHaveAttribute('href', 'tel:01000000000')
  await phone.evaluate((element) => element.addEventListener('click', (event) => {
    event.preventDefault()
    element.setAttribute('data-clicked', 'true')
  }, { once: true }))
  await phone.click()
  await expect(phone).toHaveAttribute('data-clicked', 'true')

  const shoppingUrl = 'https://shopping.naver.com/'
  const qr = page.locator('.visual-qr a')
  const qrImage = qr.getByRole('img', { name: 'Destination QR code' })
  await expect(qrImage).toBeVisible()
  const pixels = await qrImage.evaluate(async (element) => {
    const size = 256
    const image = new Image()
    image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(element))
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const drawing = canvas.getContext('2d')!
    drawing.drawImage(image, 0, 0, size, size)
    return Array.from(drawing.getImageData(0, 0, size, size).data)
  })
  expect(jsQR(Uint8ClampedArray.from(pixels), 256, 256)?.data).toBe(shoppingUrl)
  for (const [button, url] of [[kakao, 'https://www.kakaocorp.com/'], [purchase, shoppingUrl], [qr, shoppingUrl]] as const) {
    await context.route(url, (route) => route.fulfill({ body: 'Demo destination' }))
    const opened = page.waitForEvent('popup')
    await button.click()
    const popup = await opened
    await expect(popup).toHaveURL(url)
    expect(await video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false)
    await popup.close()
  }

  const newTab = context.waitForEvent('page')
  await page.getByRole('button', { name: 'Preview Export' }).click()
  const preview = await newTab
  preview.on('pageerror', (error) => errors.push(error.message))
  await expect(preview.locator('#main-ad')).toBeVisible()
  await expect(preview.locator('#cta-export-canvas')).toBeHidden()
  await preview.locator('#main-ad video').waitFor()
  await preview.close()

  const fontPath = '../../fonts/NotoSansKR-Regular.ttf'
  const logoPath = 'src/assets/real-estate-hero-v2.png'
  await page.route('**/package-test-font.ttf', (route) => route.fulfill({ path: fontPath, contentType: 'font/ttf' }))
  await openPanel(page, 'Media')
  await page.getByLabel('Main ad video path or URL').fill('/videos/kamangjigi.mp4')
  await openPanel(page, 'Assets')
  await page.getByLabel('Logo image reference').fill('/' + logoPath)
  await page.getByRole('button', { name: 'Edit Canvas' }).click()
  await page.getByRole('combobox', { name: 'Selected component' }).selectOption({ label: 'headline' })
  await page.getByRole('tab', { name: 'Edit' }).click()
  await openPanel(page, 'Project fonts')
  await page.getByLabel('Body font', { exact: true }).fill('PackageFont')
  await page.getByLabel('Body font URL').fill('/package-test-font.ttf')

  const incoming = page.waitForEvent('download')
  await page.getByRole('tab', { name: 'Export' }).click()
  await page.getByRole('button', { name: 'Export HTML ZIP' }).click()
  const exported = await incoming
  expect(exported.suggestedFilename()).toBe('Christmas Jewelry CTA.zip')
  const zipPath = testInfo.outputPath('christmas-jewelry-fixtures.zip')
  await exported.saveAs(zipPath)
  const files = unzipSync(await readFile(zipPath))
  const html = strFromU8(files['index.html'])
  expect(html).not.toMatch(/localhost|127\.0\.0\.1|<base\b|data:video/)
  expect(html).toContain('./styles.css')
  expect(html).toContain('./player.js')
  const mainFile = Object.keys(files).find((name) => name.startsWith('assets/main-ad-'))!
  const ctaFile = Object.keys(files).find((name) => name.startsWith('assets/cta-video-'))!
  const imageFile = Object.keys(files).find((name) => name.endsWith('.png'))!
  const fontFile = Object.keys(files).find((name) => name.endsWith('.ttf'))!
  for (const [entry, originalPath] of [[mainFile, 'public/videos/kamangjigi.mp4'], [ctaFile, 'public/videos/reboa.mp4'], [imageFile, logoPath], [fontFile, fontPath]]) {
    expect(Buffer.from(files[entry]).equals(await readFile(originalPath)), entry).toBe(true)
  }
  const extracted = testInfo.outputPath('unpacked', 'ad')
  for (const [name, bytes] of Object.entries(files)) {
    const file = join(extracted, name)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, bytes)
  }
  const exportPage = await context.newPage()
  exportPage.on('pageerror', (error) => errors.push(error.message))
  exportPage.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  exportPage.on('request', (request) => { if (/localhost|127\.0\.0\.1|package-test-font/.test(request.url())) errors.push(request.url()) })
  await exportPage.goto(pathToFileURL(join(extracted, 'index.html')).href)
  const exportedVideo = exportPage.locator('#cta-export-canvas video')
  const intro = exportPage.locator('#main-ad video')
  await expect(exportPage.locator('#cta-export-canvas')).toBeHidden()
  expect(await exportedVideo.getAttribute('src')).toBeNull()
  await expect.poll(() => intro.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  await intro.evaluate((element) => {
    element.parentElement!.querySelector('button')!.addEventListener('click', () => {
      void element.requestFullscreen()
    }, { once: true })
  })
  await exportPage.locator('#main-ad button').click()
  await expect.poll(() => intro.evaluate((element) => document.fullscreenElement === element)).toBe(true)
  await intro.evaluate((element: HTMLVideoElement) => { element.currentTime = element.duration - 0.2 })
  await expect(exportPage.locator('#main-ad')).toBeHidden()
  await expect(exportPage.locator('#cta-export-canvas')).toBeVisible()
  await expect.poll(() => exportPage.evaluate(() => document.fullscreenElement === null)).toBe(true)
  expect(await intro.getAttribute('src')).toBeNull()
  await expect(exportedVideo).toHaveAttribute('src', './' + ctaFile)
  await expect.poll(() => exportedVideo.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  expect(await exportedVideo.evaluate((element: HTMLVideoElement) => element.loop && element.volume === 0.15)).toBe(true)
  const exportSpeaker = exportPage.locator('#cta-export-canvas .canvas-video-sound')
  if (await exportedVideo.evaluate((element: HTMLVideoElement) => element.muted)) await exportSpeaker.click()
  await expect(exportSpeaker).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => exportedVideo.evaluate((element: HTMLVideoElement & { webkitAudioDecodedByteCount: number }) => element.webkitAudioDecodedByteCount)).toBeGreaterThan(0)
  await expect.poll(() => exportPage.locator('.canvas-brand-logo').evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
  await expect.poll(() => exportPage.evaluate(async () => (await document.fonts.load('18px PackageFont')).length)).toBeGreaterThan(0)
  const exportedQr = exportPage.locator('.visual-qr img')
  await expect(exportedQr).toHaveAttribute('src', './assets/qr-code.svg')
  await expect.poll(() => exportedQr.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0)
  await expect(exportPage.locator('a[href^="tel:"]')).toHaveAttribute('href', 'tel:01000000000')
  await expect(exportPage.getByRole('link', { name: '구매하기' })).toHaveAttribute('href', shoppingUrl)
  await expect(exportPage.locator('.visual-qr a')).toHaveAttribute('href', shoppingUrl)
  for (const [locator, destination] of [
    [exportPage.getByRole('link', { name: /카카오톡 상담/ }), 'https://www.kakaocorp.com/'],
    [exportPage.getByRole('link', { name: '구매하기' }), shoppingUrl],
    [exportPage.locator('.visual-qr a'), shoppingUrl],
  ] as const) {
    const opened = exportPage.waitForEvent('popup')
    await locator.click()
    const popup = await opened
    await expect(popup).toHaveURL(destination)
    expect(await exportedVideo.evaluate((element: HTMLVideoElement) => element.paused)).toBe(false)
    await popup.close()
  }
  await exportPage.close()

  const standaloneIncoming = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export HTML', exact: true }).click()
  const standalone = await standaloneIncoming
  expect(standalone.suggestedFilename()).toBe('Christmas Jewelry CTA.html')
  const standalonePath = testInfo.outputPath(standalone.suggestedFilename())
  await standalone.saveAs(standalonePath)
  const standalonePage = await context.newPage()
  standalonePage.on('pageerror', (error) => errors.push(error.message))
  standalonePage.on('request', (request) => {
    if (request.url().startsWith('http')) errors.push(request.url())
  })
  await standalonePage.goto(pathToFileURL(standalonePath).href)
  const standaloneIntro = standalonePage.locator('#main-ad video')
  const standaloneCanvas = standalonePage.locator('#cta-export-canvas')
  await expect(standaloneCanvas).toBeHidden()
  await expect.poll(() => standaloneIntro.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  expect(await standaloneIntro.evaluate((element: HTMLVideoElement) => element.src.startsWith('data:video/mp4;base64,'))).toBe(true)
  await standaloneIntro.evaluate((element: HTMLVideoElement) => { element.currentTime = element.duration - 0.2 })
  await expect(standaloneCanvas).toBeVisible()
  await expect(standaloneCanvas.locator('.visual-qr svg')).toBeVisible()
  await expect(standaloneCanvas.locator('a[href^="tel:"]')).toHaveAttribute('href', 'tel:01000000000')
  await expect(standaloneCanvas.locator('[data-action-type="purchase"]')).toHaveAttribute('href', shoppingUrl)
  await expect.poll(() => standaloneCanvas.locator('video').evaluate((element: HTMLVideoElement) =>
    element.currentTime > 0 && element.loop && element.volume === 0.15 && element.src.startsWith('data:video/mp4;base64,'),
  )).toBe(true)
  await expect.poll(() => standalonePage.evaluate(async () => (await document.fonts.load('18px PackageFont')).length)).toBeGreaterThan(0)
  await standalonePage.close()

  await page.getByLabel('Video path or URL', { exact: true }).fill('/videos/reboa.mp4?demo=1')
  await page.getByLabel('Purchase URL').fill('https://example.com/jewelry')
  await page.getByLabel('Action 3', { exact: true }).fill('선물 구매하기')
  await openPanel(page, 'Content')
  await page.getByLabel('Headline', { exact: true }).fill('Christmas demonstration')
  await page.getByLabel('Information title').fill('Event details')
  await page.getByLabel('QR destination').fill('https://example.com/event')
  await page.getByLabel('BGM volume (%)', { exact: true }).fill('25')
  await page.getByLabel('Show action 2').uncheck()
  await page.getByLabel('Section', { exact: true }).selectOption('contact')
  await page.getByLabel('Section height').fill('300')
  await expect(page.locator('.section-contact')).toHaveCSS('height', '300px')
  const background = page.getByRole('textbox', { name: 'Canvas background value' })
  await background.fill('#123456')
  await page.getByRole('button', { name: 'Save Project' }).click()
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), copyKey)).toContain('demo=1')
  await page.reload()
  await openPanel(page, 'Media')
  await expect(page.getByLabel('Main ad video path or URL')).toHaveValue('/videos/kamangjigi.mp4')
  await expect(video).toHaveAttribute('src', '/videos/reboa.mp4?demo=1')
  await expect(cards.and(page.getByRole('link', { name: '선물 구매하기' }))).toHaveAttribute('href', 'https://example.com/jewelry')
  await openPanel(page, 'Content')
  await expect(page.getByLabel('Headline', { exact: true })).toHaveValue('Christmas demonstration')
  await expect(page.getByLabel('Information title')).toHaveValue('Event details')
  await expect(qr).toHaveAttribute('href', 'https://example.com/event')
  await expect(page.getByLabel('BGM volume (%)', { exact: true })).toHaveValue('25')
  await expect(kakao).toHaveCount(0)
  await page.getByLabel('Section', { exact: true }).selectOption('contact')
  await page.getByLabel('Section visible').uncheck()
  await expect(page.locator('.section-contact')).toHaveCount(0)
  await expect(page.locator('#cta-export-canvas')).toHaveCSS('height', '1590px')
  await expect(background).toHaveValue('#123456')
  expect(await page.evaluate((key) => localStorage.getItem(key), originalKey)).toBe(original)
  expect(errors).toEqual([])
})
