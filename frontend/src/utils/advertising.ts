import type { AdvertisingSettings, AdvertisingType, CanvasRatio, CTAProject } from '../types/template'

export const advertisingPresets: Record<AdvertisingType, { label: string; ratios: readonly [CanvasRatio, ...CanvasRatio[]] }> = {
  mobile: { label: 'Mobile Interactive CTA', ratios: ['9:16'] },
  'digital-signage': { label: 'Digital Signage', ratios: ['16:9', '9:16'] },
  kiosk: { label: 'Touch Signage / Kiosk', ratios: ['9:16', '16:9'] },
  web: { label: 'Web Advertising', ratios: ['16:9', '1:1', '4:5'] },
  sns: { label: 'SNS Advertising', ratios: ['9:16', '1:1', '4:5'] },
}

export const canvasDimensions: Record<CanvasRatio, { width: number; height: number }> = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
}

export const advertisingSettings = (project: CTAProject): AdvertisingSettings => {
  const settings = project.advertising
  const type = settings && Object.hasOwn(advertisingPresets, settings.type) ? settings.type : 'mobile'
  const ratios = advertisingPresets[type].ratios
  return { type, ratio: settings && ratios.includes(settings.ratio) ? settings.ratio : ratios[0] }
}

export const isDigitalSignage = (project: CTAProject) => advertisingSettings(project).type === 'digital-signage'

export const signagePhone = (project: CTAProject) => project.contact.phone?.trim()
  || project.actions.find((action) => action.actionType === 'phone' && !action.hidden && action.target?.trim())?.target?.trim().replace(/^tel:/i, '')
