import type { AdvertisingSettings, CTAProject, CTATemplateDefinition, TextStyleRole, VisualSection } from '../types/template'
import { advertisingSettings, canvasDimensions } from './advertising'

export function readableSection(section: VisualSection, settings: AdvertisingSettings): VisualSection {
  if (settings.type === 'mobile') return section
  const wide = settings.ratio === '16:9'
  const portrait = settings.ratio === '9:16'
  const signage = settings.type === 'digital-signage'
  const kiosk = settings.type === 'kiosk'
  const scale = canvasDimensions[settings.ratio].height / 1920
  const units = (pixels: number) => Math.round(pixels / scale)
  const heights: Partial<Record<VisualSection['type'], number>> = {
    brand: 100, headline: wide ? 235 : portrait ? 290 : 235,
    hero: portrait ? 540 : settings.ratio === '4:5' ? 390 : 310,
    features: portrait ? 270 : 180,
    actions: kiosk ? 215 : portrait ? 180 : 145,
    contact: signage ? (wide ? 480 : 390) : (portrait ? 220 : 245),
    footer: portrait ? 95 : 75,
  }
  const sizes: Record<TextStyleRole, number> = {
    eyebrow: portrait ? 25 : 20,
    headline: signage ? (portrait ? 66 : 56) : portrait ? 58 : 44,
    supporting: signage ? 28 : portrait ? 29 : 23,
    body: section.type === 'contact' && signage ? (portrait ? 42 : 36) : portrait ? 27 : 23,
    caption: signage ? 24 : portrait ? 22 : 18,
    ctaLabel: kiosk ? 36 : portrait ? 32 : 27,
    ctaSubtitle: kiosk ? 24 : portrait ? 22 : 19,
  }
  const textStyles = { ...section.style.textStyles }
  for (const role of Object.keys(textStyles) as TextStyleRole[]) {
    const text = textStyles[role]
    if (text) textStyles[role] = { ...text, fontSize: Math.max(text.fontSize, units(sizes[role])) }
  }
  const vertical = units(portrait ? 18 : 12)
  const horizontal = units(wide ? 26 : 32)
  return {
    ...section,
    layout: {
      ...section.layout, minHeight: heights[section.type] ?? section.layout.minHeight,
      gap: units(kiosk ? 16 : 12),
      padding: { top: vertical, bottom: vertical, left: horizontal, right: horizontal },
    },
    style: {
      ...section.style, textStyles,
      ...(section.type === 'contact' && { qrSize: units(signage ? (portrait ? 200 : 168) : (portrait ? 155 : 122)) }),
    },
  }
}

export function applyAdvertisingLayout(project: CTAProject, template: CTATemplateDefinition, next: AdvertisingSettings): CTAProject {
  if (project.metadata.customTemplateDesign) return { ...project, advertising: next }
  const previous = advertisingSettings(project)
  const sections = project.visual.sections.map((section) => {
    const base = template.visualDefaults.sections.find((item) => item.id === section.id && item.type === section.type)
    if (!base || section.frame) return section
    const from = project.visual.readablePreset ? readableSection(base, previous) : base
    const to = readableSection(base, next)
    const textStyles = { ...section.style.textStyles }
    for (const role of Object.keys(textStyles) as TextStyleRole[]) {
      const current = textStyles[role], replacement = to.style.textStyles[role]
      if (current && replacement && current.fontSize === from.style.textStyles[role]?.fontSize) {
        textStyles[role] = { ...current, fontSize: replacement.fontSize }
      }
    }
    const padding = { ...section.layout.padding }
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      if (padding[side] === from.layout.padding[side]) padding[side] = to.layout.padding[side]
    }
    return {
      ...section,
      layout: {
        ...section.layout, padding,
        gap: section.layout.gap === from.layout.gap ? to.layout.gap : section.layout.gap,
        minHeight: section.layout.minHeight === from.layout.minHeight ? to.layout.minHeight : section.layout.minHeight,
      },
      style: {
        ...section.style, textStyles,
        qrSize: section.style.qrSize === from.style.qrSize ? to.style.qrSize : section.style.qrSize,
      },
    }
  })
  return { ...project, advertising: next, visual: { ...project.visual, sections, readablePreset: next.type === 'mobile' ? undefined : true } }
}
