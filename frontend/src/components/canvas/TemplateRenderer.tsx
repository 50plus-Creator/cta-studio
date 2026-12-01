import type { CSSProperties } from 'react'
import type { CTAProject, CTATemplateDefinition } from '../../types/template'
import { projectFontCss, toFontFamily } from '../../utils/fonts'
import SectionRenderer from './SectionRenderer'
import { canvasHeight, visibleSections } from '../../utils/canvasSections'

type Props = { project: CTAProject; template: CTATemplateDefinition }

const TemplateRenderer = ({ project, template }: Props) => {
  const heading = template.style.typography?.headingFont ?? project.brand.typography.headingFont
  const body = template.style.typography?.bodyFont ?? project.brand.typography.bodyFont
  const fonts = projectFontCss([heading, body])
  return (
    <div id="cta-export-canvas" className="template-renderer notranslate" translate="no" data-project-id={project.template.id === 'brivion-education-vertical-v1' ? 'brivion-campaign-v1' : project.id} style={{ height: canvasHeight(project, template), '--canvas-heading-font': toFontFamily(heading), '--canvas-body-font': toFontFamily(body) } as CSSProperties}>
      {fonts && <style data-project-fonts>{fonts}</style>}
      {project.assets.background?.src && <img className="canvas-background-asset" src={project.assets.background.src} alt="" />}
      {visibleSections(project, template).sort((a, b) => a.order - b.order).map((section) => <SectionRenderer key={section.id} project={project} template={template} section={section} />)}
      {project.assets.decorative?.src && <img className="canvas-decorative-asset" src={project.assets.decorative.src} alt="" />}
    </div>
  )
}

export default TemplateRenderer
