import brivionTemplate from './brivionTemplate'
import realEstateTemplate from './realEstateTemplate'
import type { ProjectType, TemplateMetadataField } from '../../types/template'

export const projectFieldDefinitions: Partial<Record<ProjectType, TemplateMetadataField[]>> = {
  'real-estate': realEstateTemplate.metadataFields,
  education: brivionTemplate.metadataFields,
}

export const templateDefinitions = [realEstateTemplate, brivionTemplate]
export const getTemplateDefinition = (id: string, version: number) => {
  const definition = templateDefinitions.find((item) => item.id === id && item.version === version)
  if (!definition) throw new Error(`Template definition not found: ${id}@${version}`)
  return definition
}
