import type { FontReference } from '../types/template'

const quoteFamily = (family: string) => family.includes(' ') && !family.startsWith('"') ? `"${family}"` : family

export const toFontFamily = (font: FontReference) =>
  [font.family, ...font.fallbacks].map(quoteFamily).join(', ')

const cssString = (value: string) => JSON.stringify(value).replaceAll('<', '\\3c ')

export const fontFaceCss = (family: string, url: string) =>
  `@font-face { font-family: ${cssString(family)}; src: url(${cssString(url)}); font-display: swap; }`

export const projectFontCss = (fonts: FontReference[]) => fonts
  .filter((font) => font.source !== 'system' && font.url)
  .map((font) => fontFaceCss(font.family, font.url!))
  .join('\n')

// Future export renderers should await this before capturing a frame.
export const waitForFonts = async () => {
  if ('fonts' in document) await document.fonts.ready
}
