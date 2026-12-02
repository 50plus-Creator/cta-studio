import type { CSSProperties } from 'react'
import type { CTAProject, CTATemplateDefinition } from '../../types/template'
import { projectFontCss, toFontFamily } from '../../utils/fonts'
import SectionRenderer from './SectionRenderer'
import { canvasHeight, canvasWidth, visibleSections } from '../../utils/canvasSections'
import { advertisingSettings } from '../../utils/advertising'

type Props = { project: CTAProject; template: CTATemplateDefinition }

const TemplateRenderer = ({ project, template }: Props) => {
  const heading = template.style.typography?.headingFont ?? project.brand.typography.headingFont
  const body = template.style.typography?.bodyFont ?? project.brand.typography.bodyFont
  const fonts = projectFontCss([heading, body])
  const advertising = advertisingSettings(project)
  const sections = visibleSections(project, template).sort((a, b) => a.order - b.order)
  const adaptive = advertising.type !== 'mobile'
  const sideSections = sections.filter((section) => section.type !== 'hero')
  const wide = adaptive && advertising.ratio === '16:9' && sideSections.length > 0 && sideSections.length < sections.length
  const rows = (wide ? sideSections : sections).map((section) => `minmax(0, ${Math.max(1, section.layout.minHeight)}fr)`).join(' ')
  return (
    <div id="cta-export-canvas" className={`template-renderer notranslate${adaptive ? ' layout-adaptive' : ''}${wide ? ' layout-wide' : ''}`} translate="no"
      data-advertising-type={advertising.type} data-canvas-ratio={advertising.ratio}
      data-project-id={project.template.id === 'brivion-education-vertical-v1' ? 'brivion-campaign-v1' : project.id}
      style={{ width: canvasWidth(project), height: canvasHeight(project, template), gridTemplateRows: adaptive ? rows : undefined,
        '--canvas-heading-font': toFontFamily(heading), '--canvas-body-font': toFontFamily(body) } as CSSProperties}>
      {fonts && <style data-project-fonts>{fonts}</style>}
      {project.assets.background?.src && <img className="canvas-background-asset" src={project.assets.background.src} alt="" />}
      {sections.map((section) => <SectionRenderer key={section.id} project={project} template={template} section={section} />)}
      {project.assets.decorative?.src && <img className="canvas-decorative-asset" src={project.assets.decorative.src} alt="" />}
    </div>
  )
}

export default TemplateRenderer
