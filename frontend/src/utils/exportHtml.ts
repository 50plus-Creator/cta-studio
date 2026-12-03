import { validateFilename } from './filename'
import { zip } from 'fflate'
import canvasCss from '../App.css?inline'
import baseCss from '../index.css?inline'
import type { CTAProject, CTATemplateDefinition } from '../types/template'
import { bindVideoSound } from './videoSound'
import { PackageAssets } from './packageAssets'
import { isWorkspaceAssetUrl } from './workspaceApi'
import { canvasWidth } from './canvasSections'
import { isDigitalSignage } from './advertising'

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)

const exportName = (project: CTAProject) => validateFilename(project.project.name)

type ExportFormat = 'html' | 'zip'
type SavePicker = (options: {
  id: string
  suggestedName: string
  excludeAcceptAllOption: boolean
  types: { description: string; accept: Record<string, string[]> }[]
}) => Promise<FileSystemFileHandle>

export const chooseNamedFile = (name: string, format: ExportFormat | 'json' | 'png') => {
  const browser = window as Window & { showSaveFilePicker?: SavePicker }
  if (!browser.showSaveFilePicker) throw new Error('Use Chrome with the Save As dialog to export this file.')
  const extension = `.${format}`
  return browser.showSaveFilePicker({
    id: 'cta-export',
    suggestedName: validateFilename(name) + extension,
    excludeAcceptAllOption: true,
    types: [{
      description: format === 'html' ? 'HTML document' : 'ZIP archive',
      accept: { [format === 'html' ? 'text/html' : 'application/zip']: [extension] },
    }],
  })
}

export const chooseExportFile = (project: CTAProject, format: ExportFormat) =>
  chooseNamedFile(project.project.name, format)

export const writeExportFile = async (file: FileSystemFileHandle, blob: Blob) => {
  const stream = await file.createWritable()
  try {
    await stream.write(blob)
    await stream.close()
  } catch (error) {
    await stream.abort().catch(() => {})
    throw error
  }
}

const layoutCss = `
body { display:grid; place-items:center; margin:0; min-height:100vh; background:#071827; }
#frame { position:relative; overflow:hidden; }
#cta-export-canvas { position:absolute; transform-origin:top left; }
#main-ad { position:absolute; inset:0; background:#071827; }
#main-ad video { width:100%; height:100%; object-fit:contain; }
#main-ad .canvas-video-sound { width:40px; height:40px; padding:8px; }
[hidden] { display:none !important; }
`

const copyCanvas = (canvas: HTMLElement, project: CTAProject) => {
  const snapshot = canvas.cloneNode(true) as HTMLElement
  const video = snapshot.querySelector('video')
  if (video) {
    video.toggleAttribute('muted', project.assets.media?.muted !== false || video.hasAttribute('data-volume'))
    if (project.assets.mainAdVideo?.src?.trim() && video.autoplay) {
      video.dataset.resumeAutoplay = 'true'
      video.removeAttribute('autoplay')
    }
  }
  snapshot.querySelectorAll('.media-playback-error').forEach((element) => element.remove())
  snapshot.style.backgroundColor = project.visual.background
  snapshot.hidden = Boolean(project.assets.mainAdVideo?.src?.trim())
  return snapshot
}

const runtime = (width: number, height: number) => `
  const canvas = document.getElementById('cta-export-canvas');
  const frame = document.getElementById('frame');
  const fit = () => {
    const scale = Math.min(innerWidth / ${width}, innerHeight / ${height}, 1);
    canvas.style.transform = 'scale(' + scale + ')';
    frame.style.width = (${width} * scale) + 'px';
    frame.style.height = (${height} * scale) + 'px';
  };
  addEventListener('resize', fit);
  fit();
  const bindSound = ${bindVideoSound.toString()};
  const video = canvas.querySelector('video');
  const overlay = canvas.querySelector('[data-video-overlay]');

  const showCta = () => {
    canvas.hidden = false;
    if (!video) return;
    if (video.dataset.deferredSrc) {
      video.src = video.dataset.deferredSrc;
      delete video.dataset.deferredSrc;
    }
    if (video.dataset.resumeAutoplay === 'true') video.autoplay = true;
    const speaker = canvas.querySelector('.canvas-video-sound');
    if (speaker) bindSound(video, speaker);
    else if (video.autoplay) {
      if (canvas.dataset.advertisingType === 'digital-signage') {
        if (video.dataset.volume !== undefined) video.volume = Math.min(1, Math.max(0, Number(video.dataset.volume)));
      }
      void video.play().catch(() => {});
    }
    if (!overlay) return;
    const syncOverlay = () => {
      const mode = video.dataset.ctaMode;
      const seconds = Number(video.dataset.ctaSeconds);
      const visible = !video.error && (mode === 'always' || (mode === 'last-seconds' &&
        Number.isFinite(video.duration) && video.currentTime >= Math.max(0, video.duration - seconds)));
      overlay.hidden = !visible;
      overlay.classList.toggle('canvas-media-overlay', visible);
    };
    for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked', 'error']) video.addEventListener(event, syncOverlay);
    syncOverlay();
  };

  const ad = document.getElementById('main-ad');
  if (ad) {
    const intro = ad.querySelector('video');
    let unbindIntroSound;
    const advance = () => {
      if (ad.hidden) return;
      intro.removeEventListener('ended', advance);
      intro.removeEventListener('error', advance);
      unbindIntroSound?.();
      intro.pause();
      if (document.fullscreenElement && ad.contains(document.fullscreenElement)) {
        void document.exitFullscreen().catch(() => {});
      }
      ad.hidden = true;
      intro.removeAttribute('src');
      intro.load();
      showCta();
    };
    intro.addEventListener('ended', advance, { once: true });
    intro.addEventListener('error', advance, { once: true });
    if (intro.ended || intro.error) advance();
    else {
      const speaker = ad.querySelector('button');
      if (speaker) unbindIntroSound = bindSound(intro, speaker);
    }
  } else {
    showCta();
  }
`

const mainAdMarkup = (src?: string, signage = false) => src ? `
  <section id="main-ad" aria-label="Main advertisement">
    <video${isWorkspaceAssetUrl(src) ? ' crossorigin="anonymous"' : ''} src="${escapeHtml(src)}" autoplay muted playsinline${signage ? '' : ' controls'} data-volume="1" data-prefer-muted="false"></video>
    ${signage ? '' : `<button class="canvas-video-sound" type="button" aria-label="Enable video sound" aria-pressed="false">
      <svg viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M4 10h5l6-5v18l-6-5H4Z M19 10a6 6 0 0 1 0 8 M22 7a10 10 0 0 1 0 14"/>
      </svg>
    </button>`}
  </section>` : ''

const htmlDocument = (project: CTAProject, snapshot: HTMLElement, head: string, script: string, mainAd?: string) =>
  `<!doctype html><html lang="${escapeHtml(project.locale)}"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(project.project.name)}</title>${head}</head>
    <body><main id="frame">${mainAdMarkup(mainAd, isDigitalSignage(project))}${snapshot.outerHTML}</main>${script}</body></html>`

const styles = `${baseCss}\n${canvasCss}\n${layoutCss}`

const projectFonts = (project: CTAProject, template: CTATemplateDefinition) => [
  template.style.typography?.headingFont ?? project.brand.typography.headingFont,
  template.style.typography?.bodyFont ?? project.brand.typography.bodyFont,
]

export const openHtmlPreview = (canvas: HTMLElement, project: CTAProject) => {
  const snapshot = copyCanvas(canvas, project)
  for (const element of snapshot.querySelectorAll('img[src], video[src]')) {
    if (isWorkspaceAssetUrl(element.getAttribute('src') ?? '')) element.setAttribute('crossorigin', 'anonymous')
  }
  const html = htmlDocument(project, snapshot,
    `<base href="${escapeHtml(document.baseURI)}"><style>${styles}</style>`,
    `<script>${runtime(canvasWidth(project), canvas.offsetHeight)}</script>`, project.assets.mainAdVideo?.src?.trim())
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  window.open(url, '_blank', 'noopener,noreferrer')
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

type SaveExport = (name: string, blob: Blob) => void | Promise<unknown>

export const downloadStandaloneHtml = async (canvas: HTMLElement, project: CTAProject, template: CTATemplateDefinition, save: SaveExport) => {
  const assets = new PackageAssets(true)
  const snapshot = copyCanvas(canvas, project)
  snapshot.querySelector('style[data-project-fonts]')?.remove()
  const height = canvas.offsetHeight
  const originalMainAd = project.assets.mainAdVideo?.src?.trim()
  const [mainAd, css, fonts] = await Promise.all([
    originalMainAd ? assets.add(originalMainAd, 'main-ad').then((path) => assets.assetUrl(path)) : undefined,
    assets.rewriteCss(styles),
    assets.fontStyles(projectFonts(project, template)),
    assets.rewriteMarkup(snapshot),
  ])
  const video = snapshot.querySelector<HTMLVideoElement>('video[src]')
  if (mainAd && video) {
    video.dataset.deferredSrc = video.getAttribute('src')!
    video.removeAttribute('src')
  }
  const html = htmlDocument(project, snapshot, `<style>${css}\n${fonts.local}</style>`,
    `<script>${runtime(canvasWidth(project), height)}</script>`, mainAd)
  await save(`${exportName(project)}.html`, new Blob([html], { type: 'text/html;charset=utf-8' }))
}

export const downloadHtml = async (canvas: HTMLElement, project: CTAProject, template: CTATemplateDefinition, save: SaveExport) => {
  const assets = new PackageAssets()
  const snapshot = copyCanvas(canvas, project)
  snapshot.querySelector('style[data-project-fonts]')?.remove()
  const height = canvas.offsetHeight
  const originalMainAd = project.assets.mainAdVideo?.src?.trim()
  const [mainAd, css, fontStyles] = await Promise.all([
    originalMainAd ? assets.add(originalMainAd, 'main-ad') : undefined,
    assets.rewriteCss(styles),
    assets.fontStyles(projectFonts(project, template)),
    assets.rewriteMarkup(snapshot),
  ])
  const ctaVideo = snapshot.querySelector<HTMLVideoElement>('video[src]')
  if (mainAd && ctaVideo) {
    ctaVideo.dataset.deferredSrc = ctaVideo.getAttribute('src')!
    ctaVideo.removeAttribute('src')
  }
  assets.addText('index.html', htmlDocument(project, snapshot, '<link rel="stylesheet" href="./styles.css">',
    '<script src="./player.js"></script>', mainAd && `./${mainAd}`))
  assets.addText('styles.css', css)
  let script = runtime(canvasWidth(project), height)
  if (fontStyles.hosted) {
    assets.addText('fonts.css', fontStyles.hosted)
    script += `
      if (location.protocol === 'file:') {
        const fonts = document.createElement('style');
        fonts.textContent = ${JSON.stringify(fontStyles.local)};
        document.head.append(fonts);
      } else {
        const fonts = document.createElement('link');
        fonts.rel = 'stylesheet';
        fonts.href = './fonts.css';
        document.head.append(fonts);
      }
    `
  }
  assets.addText('player.js', script)
  const archive = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    zip(assets.files, (error, bytes) => error ? reject(error) : resolve(bytes as Uint8Array<ArrayBuffer>))
  })
  await save(`${exportName(project)}.zip`, new Blob([archive], { type: 'application/zip' }))
}
