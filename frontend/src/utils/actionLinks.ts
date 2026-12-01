import type { ActionType, CTAAction } from '../types/template'

export const actionTypes: Partial<Record<ActionType, string>> = {
  phone: 'Phone', kakao: 'KakaoTalk', purchase: 'Purchase', booking: 'Booking',
  website: 'Website', sms: 'SMS', email: 'Email', link: 'Web link', message: 'Messaging link',
}

export const webHref = (target?: string): string | undefined => {
  if (!target || !/^https?:\/\//i.test(target.trim())) return
  try {
    const url = new URL(target.trim())
    const host = url.hostname.replace(/\.$/, '')
    if (host.endsWith('.example') || (host === 'open.kakao.com' && url.pathname === '/')) return
    if (!url.username && !url.password) return url.href
  } catch {
    return
  }
}

export const actionHref = (action: CTAAction): string | undefined => {
  const target = action.target?.trim()
  if (!target) return

  if (action.actionType === 'phone' || action.actionType === 'sms') {
    const number = target.replace(/^(tel|sms):/i, '').replace(/[ ().-]/g, '')
    if (/^\+?\d{3,15}$/.test(number) && !['01012345678', '+821012345678'].includes(number)) return `${action.actionType === 'sms' ? 'sms' : 'tel'}:${number}`
    return
  }

  if (action.actionType === 'email') {
    const address = target.replace(/^mailto:/i, '')
    if (/^[^\s@/?#:%]+@[^\s@/?#:%]+\.[^\s@/?#:%]+$/.test(address) && !address.toLowerCase().endsWith('.example')) return `mailto:${address}`
    return
  }

  if (actionTypes[action.actionType]) return webHref(target)
}
