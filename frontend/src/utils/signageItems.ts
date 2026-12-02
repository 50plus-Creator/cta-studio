import type { CTAProject, SignageItemKey, TextStyle, VisualSection } from '../types/template'
import { signagePhone } from './advertising'

export const signageLabels: Record<SignageItemKey, string> = {
  phone: 'Phone number', kakao: 'KakaoTalk channel', purchase: 'Store name',
  website: 'Website address', booking: 'Booking information', qr: 'QR code',
}
export const signageKeys = Object.keys(signageLabels) as SignageItemKey[]

export function signageText(project: CTAProject, key: Exclude<SignageItemKey, 'qr'>) {
  const locale = project.locale
  const override = project.contact.signage?.[key]?.text?.[locale]?.trim()
  if (override) return override
  if (key === 'phone') return signagePhone(project)
  const action = project.actions.find((item) => item.actionType === key && !item.hidden)
  if (key === 'website') return project.contact.website?.trim() || action?.target?.trim()
  const copy = action?.content[locale]
  return (copy?.subtitle?.trim() || copy?.label?.trim()) || undefined
}

export function signageTextStyle(project: CTAProject, section: VisualSection, key: SignageItemKey): TextStyle {
  const base = section.style.textStyles.body ?? {
    fontRole: 'bodyFont', fontSize: 32, fontWeight: 700, lineHeight: 1.3, color: '#ffffff',
  }
  return {
    ...base,
    ...(key === 'phone' && section.phoneFontSize !== undefined ? { fontSize: section.phoneFontSize } : {}),
    ...project.contact.signage?.[key]?.style,
  }
}
