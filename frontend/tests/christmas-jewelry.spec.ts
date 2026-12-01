import { expect, test } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import jsQR from 'jsqr'

test('Christmas Jewelry plays and saves independently of Demo Real Estate', async ({ page, context }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  page.on('response', (response) => { if (response.status() >= 400) errors.push(response.url()) })

  const picker = page.getByLabel('CTA project')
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
  await page.getByLabel('Main ad video path or URL').fill('/videos/kamangjigi.mp4')
  await page.getByLabel('Logo image reference').fill('/' + logoPath)
  await page.getByLabel('Body font', { exact: true }).fill('PackageFont')
  await page.getByLabel('Body font URL').fill('/package-test-font.ttf')

  const incoming = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export HTML ZIP' }).click()
  const exported = await incoming
  expect(exported.suggestedFilename()).toBe('christmas-jewelry.zip')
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
  await expect.poll(() => intro.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  await intro.evaluate((element: HTMLVideoElement) => { element.currentTime = element.duration - 0.2 })
  await expect(exportPage.locator('#main-ad')).toBeHidden()
  await expect(exportPage.locator('#cta-export-canvas')).toBeVisible()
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

  await page.getByLabel('Video path or URL', { exact: true }).fill('/videos/reboa.mp4?demo=1')
  await page.getByLabel('Purchase URL').fill('https://example.com/jewelry')
  await page.getByLabel('Action 3', { exact: true }).fill('선물 구매하기')
  await page.getByLabel('Headline', { exact: true }).fill('Christmas demonstration')
  await page.getByLabel('Information title').fill('Event details')
  await page.getByLabel('QR destination').fill('https://example.com/event')
  await page.getByLabel('BGM volume (%)', { exact: true }).fill('25')
  await page.getByLabel('Show action 2').uncheck()
  await page.getByLabel('Section', { exact: true }).selectOption('contact')
  await page.getByLabel('Section height').fill('300')
  await expect(page.locator('.section-contact')).toHaveCSS('height', '300px')
  const background = page.locator('label').filter({ hasText: 'Canvas background' }).locator('input:not([type="color"])')
  await background.fill('#123456')
  await page.getByRole('button', { name: 'Save Project' }).click()
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), copyKey)).toContain('demo=1')
  await page.reload()
  await expect(page.getByLabel('Main ad video path or URL')).toHaveValue('/videos/kamangjigi.mp4')
  await expect(video).toHaveAttribute('src', '/videos/reboa.mp4?demo=1')
  await expect(cards.and(page.getByRole('link', { name: '선물 구매하기' }))).toHaveAttribute('href', 'https://example.com/jewelry')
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
