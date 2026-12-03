import { useUiLanguage } from '../../uiLanguage'
import CanvasEditing from './CanvasEditing'
import { useLayoutEffect, useRef, useState } from 'react'
import type { CTAProject, CTATemplateDefinition } from '../../types/template'
import TemplateRenderer from './TemplateRenderer'
import { canvasHeight, canvasWidth } from '../../utils/canvasSections'
import { renderWorkspaceAssets } from '../../utils/workspaceApi'

type ZoomMode = 'fit' | '25' | '33' | '50'
type Props = { project: CTAProject; template: CTATemplateDefinition; editHost: HTMLDivElement | null; workspaceRoot: string; onChange: (project: CTAProject) => void }

const CanvasWorkspace = ({ project, template, editHost, workspaceRoot, onChange }: Props) => {
  const { t } = useUiLanguage()
  const [editing, setEditing] = useState(false)
  const editTools = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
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
  const renderedProject = renderWorkspaceAssets(project, workspaceRoot)
  const background = renderedProject.assets.background?.src

  return (
    <main className="canvas-workspace" ref={workspaceRef}>
      <div className="canvas-toolbar">
        <div><span>{t("Visual canvas")}</span><strong>{width} × {height}</strong></div>
        <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>{t("Edit Canvas")}</button>
        <div className="zoom-control" aria-label={t("Canvas zoom")}>
          {(['fit', '25', '33', '50'] as ZoomMode[]).map((option) => <button type="button" className={zoom === option ? 'active' : ''} onClick={() => setZoom(option)} key={option}>{option === 'fit' ? t("Fit") : `${option}%`}</button>)}
        </div>
      </div>
      <div ref={editTools} />
      <div className="canvas-viewport">
        <div className="canvas-scale-frame" style={{ width: width * scale, height: height * scale }}>
          <div ref={canvasRef} className="visual-canvas" style={{ width, height, transform: `scale(${scale})`, backgroundColor: project.visual.background, backgroundImage: background ? `url(${background})` : undefined }} lang={project.locale}>
            <TemplateRenderer project={renderedProject} template={template} />
          </div>
          {editing && <CanvasEditing key={project.id} project={project} canvasRef={canvasRef} tools={editTools.current!} editHost={editHost} onChange={onChange} />}
        </div>
      </div>
    </main>
  )
}

export default CanvasWorkspace
