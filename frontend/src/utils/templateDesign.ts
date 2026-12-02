import { getTemplateDefinition } from '../data/templates'
import type { CTAProject, LocalizedText } from '../types/template'
import type { WorkspaceTemplate } from './workspaceApi'

const emptyText: LocalizedText = { ko: '', en: '', ja: '' }

export function blankDesign(source: CTAProject): CTAProject {
  const design = structuredClone(source)
  design.project = { name: '', projectType: 'generic', status: 'draft', lastModified: new Date().toISOString() }
  design.brand = {
    name: '', displayNames: { ...emptyText }, taglines: { ...emptyText },
    colors: {}, typography: design.brand.typography,
  }
  design.assets = {}
  design.integrationOutput = { enabled: false }
  design.outputSettings = { width: 1080, height: 1920, format: 'png', transparent: false }
  design.actions = []
  design.contact = {}
  design.content = {
    ko: { headline: '', message: '', features: [] },
    en: { headline: '', message: '', features: [] },
    ja: { headline: '', message: '', features: [] },
  }
  design.sectionContent = { ko: {}, en: {}, ja: {} }
  design.headlineEyebrow = undefined
  design.metadata = { customTemplateDesign: true }
  design.visual = { ...design.visual, sections: [] }
  return design
}

export function readTemplate(value: unknown): WorkspaceTemplate {
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== 1 || !('design' in value)) {
    throw new Error('Choose a CTA Studio template JSON file.')
  }
  const design = value.design as CTAProject | null
  if (!design || typeof design.id !== 'string' || !design.template || !design.project
      || typeof design.project.name !== 'string' || !design.visual || !Array.isArray(design.visual.sections)
      || !['ko', 'en', 'ja'].includes(design.locale) || !design.brand?.typography?.bodyFont
      || !design.brand.typography.headingFont || !design.brand.displayNames || !design.brand.taglines
      || !design.assets || !design.contact || !Array.isArray(design.actions) || !design.outputSettings
      || !design.metadata || !design.content || !design.labels || !design.sectionContent
      || !['ko', 'en', 'ja'].every((locale) => {
        const key = locale as keyof CTAProject['content']
        return design.content[key] && Array.isArray(design.content[key].features)
          && design.labels[key]?.contact && design.sectionContent[key]
      })
      || !design.visual.sections.every((section) => section?.layout?.padding && section.style?.textStyles)) {
    throw new Error('This template is incomplete.')
  }
  getTemplateDefinition(design.template.id, design.template.version)
  return { version: 1, design }
}
