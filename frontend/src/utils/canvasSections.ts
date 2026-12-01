import type { CTAProject, CTATemplateDefinition } from '../types/template'
import { webHref } from './actionLinks'

export const visibleSections = (project: CTAProject, template: CTATemplateDefinition) => {
  const { contact, locale } = project
  const hasContact = Boolean(
    contact.title?.[locale]?.trim() || contact.description?.[locale]?.trim() ||
    webHref(contact.qrDestination) || contact.qrImage?.src ||
    template.editor.contactFields.some((field) => field !== 'qrDestination' && (
      field === 'location' ? contact.location?.[locale]?.trim() : contact[field]?.trim()
    ))
  )
  return project.visual.sections.filter((section) => section.visible && (section.type !== 'contact' || hasContact))
}

export const canvasHeight = (project: CTAProject, template: CTATemplateDefinition) =>
  project.visual.sections.some((section) => section.type === 'contact')
    ? visibleSections(project, template).reduce((height, section) => height + section.layout.minHeight, 0)
    : project.visual.height
