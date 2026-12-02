import type { CTAProject, CTATemplateDefinition } from '../types/template'
import { webHref } from './actionLinks'
import { advertisingSettings, canvasDimensions, isDigitalSignage, signagePhone } from './advertising'
import realEstateTemplate from '../data/templates/realEstateTemplate'

export const visibleSections = (project: CTAProject, template: CTATemplateDefinition) => {
  const { contact, locale } = project
  const signage = isDigitalSignage(project)
  const hasContact = Boolean(
    (signage && signagePhone(project)) ||
    contact.title?.[locale]?.trim() || contact.description?.[locale]?.trim() ||
    webHref(contact.qrDestination) || contact.qrImage?.src ||
    (!signage && template.editor.contactFields.some((field) => field !== 'qrDestination' && (
      field === 'location' ? contact.location?.[locale]?.trim() : contact[field]?.trim()
    )))
  )
  const sections = project.visual.sections.filter((section) =>
    section.visible && (!signage || section.type !== 'actions') && (section.type !== 'contact' || hasContact))
  if (signage && hasContact && !project.visual.sections.some((section) => section.type === 'contact')) {
    const contactSection = realEstateTemplate.visualDefaults.sections.find((section) => section.type === 'contact')
    if (contactSection) sections.push({ ...contactSection, style: { ...contactSection.style, background: project.visual.background } })
  }
  return sections
}

export const canvasHeight = (project: CTAProject, template: CTATemplateDefinition) => {
  const advertising = advertisingSettings(project)
  if (advertising.type !== 'mobile') return canvasDimensions[advertising.ratio].height
  return project.visual.sections.some((section) => section.type === 'contact')
    ? visibleSections(project, template).reduce((height, section) => height + section.layout.minHeight, 0)
    : project.visual.height
}

export const canvasWidth = (project: CTAProject) => {
  const advertising = advertisingSettings(project)
  return advertising.type === 'mobile' ? project.visual.width : canvasDimensions[advertising.ratio].width
}
