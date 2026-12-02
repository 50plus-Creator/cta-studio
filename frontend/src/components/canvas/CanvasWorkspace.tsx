import { useLayoutEffect, useRef, useState } from 'react'
import type { CTAProject, CTATemplateDefinition } from '../../types/template'
import TemplateRenderer from './TemplateRenderer'
import { canvasHeight, canvasWidth } from '../../utils/canvasSections'

type ZoomMode = 'fit' | '25' | '33' | '50'
type Props = { project: CTAProject; template: CTATemplateDefinition }

const CanvasWorkspace = ({ project, template }: Props) => {
  const workspaceRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState<ZoomMode>('fit')
  const [fitScale, setFitScale] = useState(.33)
  const height = canvasHeight(project, template)
  const width = canvasWidth(project)

  useLayoutEffect(() => {
    const workspace = workspaceRef.current
    if (!workspace) return
    const measure = () => setFitScale(Math.min((workspace.clientWidth - 48) / width, (workspace.clientHeight - 104) / Math.max(1, height)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(workspace)
    return () => observer.disconnect()
  }, [height, width])

  const scale = zoom === 'fit' ? Math.max(.1, fitScale) : Number(zoom) / 100

  return (
    <main className="canvas-workspace" ref={workspaceRef}>
      <div className="canvas-toolbar">
        <div><span>Visual canvas</span><strong>{width} × {height}</strong></div>
        <div className="zoom-control" aria-label="Canvas zoom">
          {(['fit', '25', '33', '50'] as ZoomMode[]).map((option) => <button type="button" className={zoom === option ? 'active' : ''} onClick={() => setZoom(option)} key={option}>{option === 'fit' ? 'Fit' : `${option}%`}</button>)}
        </div>
      </div>
      <div className="canvas-viewport">
        <div className="canvas-scale-frame" style={{ width: width * scale, height: height * scale }}>
          <div className="visual-canvas" style={{ width, height, transform: `scale(${scale})`, backgroundColor: project.visual.background, backgroundImage: project.assets.background?.src ? `url(${project.assets.background.src})` : undefined }} lang={project.locale}>
            <TemplateRenderer project={project} template={template} />
          </div>
        </div>
      </div>
    </main>
  )
}

export default CanvasWorkspace
