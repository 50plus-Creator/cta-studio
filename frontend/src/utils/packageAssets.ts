import { strToU8, type Zippable } from 'fflate'
import type { FontReference } from '../types/template'
import { fontFaceCss } from './fonts'

const extensions: Record<string, string> = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a',
  'image/svg+xml': 'svg', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'font/woff2': 'woff2', 'font/woff': 'woff', 'font/ttf': 'ttf',
}

const cssUrls = /url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)]+))\s*\)/gi

export class PackageAssets {
  readonly files: Zippable = {}
  private readonly sources = new Map<string, Promise<string>>()
  private fileNumber = 0

  addText(path: string, text: string) {
    this.files[path] = strToU8(text)
  }

  async add(source: string, role = 'asset') {
    const url = new URL(source, document.baseURI)
    if (!['http:', 'https:', 'data:', 'blob:'].includes(url.protocol)) throw new Error('Unsupported media or asset URL.')
    const key = `${role}:${url.href}`
    let pending = this.sources.get(key)
    if (!pending) {
      pending = this.fetchAsset(url, role, ++this.fileNumber)
      this.sources.set(key, pending)
    }
    return pending
  }

  private async fetchAsset(url: URL, role: string, number: number) {
    const display = url.protocol === 'data:' ? 'embedded resource' : decodeURI(url.pathname)
    let response: Response
    try {
      response = await fetch(url)
    } catch {
      throw new Error(`Cannot copy ${display}. Upload the original file or use a URL that permits downloads.`)
    }
    if (!response.ok) throw new Error(`Cannot copy ${display} (HTTP ${response.status}).`)
    const type = response.headers.get('Content-Type')?.split(';')[0] ?? ''
    if (type === 'text/html') throw new Error(`${display} returned an HTML page instead of a resource.`)
    const extension = extensions[type] ?? /\.([a-z0-9]{1,8})$/i.exec(url.pathname)?.[1].toLowerCase() ?? 'bin'
    if (role === 'main-ad' && (extension !== 'mp4' || (type && !['video/mp4', 'application/octet-stream'].includes(type)))) {
      throw new Error('The main advertisement must be an MP4 file.')
    }
    const path = `assets/${role}-${number}.${extension}`
    this.files[path] = [new Uint8Array(await response.arrayBuffer()), { level: 0 }]
    return path
  }

  async rewriteCss(css: string) {
    if (/@import\s/i.test(css)) throw new Error('Imported stylesheets must be included directly before export.')
    const replacements = await Promise.all([...css.matchAll(cssUrls)].map(async (match) => {
      const source = match[1] ?? match[2] ?? match[3]
      return source.startsWith('#') ? match[0] : `url("./${await this.add(source)}")`
    }))
    let index = 0
    return css.replace(cssUrls, () => replacements[index++])
  }

  async rewriteMarkup(snapshot: HTMLElement) {
    if (snapshot.querySelector('iframe')) throw new Error('Embedded video needs a local MP4 or WebM source for ZIP export.')
    const elements = [...snapshot.querySelectorAll<HTMLElement>('[src], [poster], [style]'), snapshot]
    await Promise.all(elements.map(async (element) => {
      for (const attribute of ['src', 'poster']) {
        const source = element.getAttribute(attribute)
        if (source) element.setAttribute(attribute, `./${await this.add(source, element.tagName === 'VIDEO' ? 'cta-video' : 'asset')}`)
      }
      const style = element.getAttribute('style')
      if (style) element.setAttribute('style', await this.rewriteCss(style))
    }))
    const qr = snapshot.querySelector('svg.qr-image')
    if (qr) {
      const path = 'assets/qr-code.svg'
      this.addText(path, new XMLSerializer().serializeToString(qr))
      const image = document.createElement('img')
      for (const attribute of ['class', 'width', 'height']) image.setAttribute(attribute, qr.getAttribute(attribute) ?? '')
      image.alt = qr.getAttribute('aria-label') ?? 'QR code'
      image.setAttribute('src', `./${path}`)
      qr.replaceWith(image)
    }
    snapshot.querySelectorAll('[data-target]').forEach((element) => element.removeAttribute('data-target'))
    for (const link of snapshot.querySelectorAll<HTMLAnchorElement>('a[href]')) {
      if (['localhost', '127.0.0.1', '[::1]'].includes(link.hostname)) {
        throw new Error('Replace local CTA destinations with public addresses before exporting.')
      }
    }
  }

  async fontStyles(fonts: FontReference[]) {
    const hosted: string[] = [], local: string[] = []
    for (const font of fonts) {
      if (font.source === 'system' || !font.url) continue
      const path = await this.add(font.url, 'font')
      const fontFile = this.files[path] as [Uint8Array<ArrayBuffer>, object]
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(new Blob([fontFile[0]]))
      })
      const face = (source: string) => fontFaceCss(font.family, source)
      hosted.push(face(`./${path}`))
      local.push(face(data))
    }
    return { hosted: hosted.join('\n'), local: local.join('\n') }
  }
}
