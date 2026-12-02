import type { CTAProject, CTATemplateDefinition } from '../types/template'
import { webHref } from './actionLinks'
import { advertisingSettings, canvasDimensions, isDigitalSignage } from './advertising'
import { signageKeys, signageText } from './signageItems'
import { readableSection } from './advertisingLayout'
import realEstateTemplate from '../data/templates/realEstateTemplate'

export function signageContactSection(project: CTAProject) {
  const existing = project.visual.sections.find((section) => section.type === 'contact')
  if (existing) return existing
  const defaults = realEstateTemplate.visualDefaults.sections.find((section) => section.type === 'contact')
  if (!defaults) return undefined
  const section = project.visual.readablePreset ? readableSection(defaults, advertisingSettings(project)) : defaults
  return { ...section, style: { ...section.style, background: project.visual.background } }
}

export const visibleSections = (project: CTAProject, template: CTATemplateDefinition) => {
  const { contact, locale } = project
  const signage = isDigitalSignage(project)
  const hasContact = Boolean(
    (signage && signageKeys.some((key) => key !== 'qr'
      && (project.contact.signage?.[key]?.visible ?? key === 'phone') && signageText(project, key))) ||
    contact.title?.[locale]?.trim() || contact.description?.[locale]?.trim() ||
    ((!signage || contact.signage?.qr?.visible !== false) && (webHref(contact.qrDestination) || contact.qrImage?.src)) ||
    (!signage && template.editor.contactFields.some((field) => field !== 'qrDestination' && (
      field === 'location' ? contact.location?.[locale]?.trim() : contact[field]?.trim()
    )))
  )
  const sections = project.visual.sections.filter((section) =>
    section.visible && (!signage || section.type !== 'actions') && (section.type !== 'contact' || hasContact))
  if (signage && hasContact && !project.visual.sections.some((section) => section.type === 'contact')) {
    const contactSection = signageContactSection(project)
    if (contactSection) sections.push(contactSection)
  }
  return sections
}

export const canvasHeight = (project: CTAProject, template: CTATemplateDefinition) => {
  const advertising = advertisingSettings(project)
  if (advertising.type !== 'mobile') return canvasDimensions[advertising.ratio].height
  return project.visual.sections.some((section) => section.type === 'contact' && section.layout.minHeight > 0)
    ? Math.max(1, visibleSections(project, template).reduce((height, section) => height + section.layout.minHeight, 0))
    : project.visual.height
}

export const canvasWidth = (project: CTAProject) => {
  const advertising = advertisingSettings(project)
  return advertising.type === 'mobile' ? project.visual.width : canvasDimensions[advertising.ratio].width
}
