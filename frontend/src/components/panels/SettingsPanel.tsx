import { useState } from 'react'
import { isMotionMedia } from '../../utils/media'
import { locales } from '../../data/locales'
import type { AdvertisingType, CanvasRatio, CTAProject, CTATemplateDefinition, Locale } from '../../types/template'
import VisualSettings from './VisualSettings'
import { advertisingPresets, advertisingSettings, canvasDimensions } from '../../utils/advertising'

type Props = {
  data: CTAProject
  template: CTATemplateDefinition
  projects: CTAProject[]
  onProjectSelect: (id: string) => void
  onChange: (data: CTAProject) => void
  onSave: () => void
  onSaveAs: () => void
  projectName: string
  onProjectNameChange: (name: string) => void
  saveError: string
  workspaceRoot: string
  savedLocation: string
  onOpenWorkspace: (root: string) => Promise<void>
  saveStatus: 'dirty' | 'saving' | 'saved'
  onExport: () => void
  isExporting: boolean
  onPreview: () => void
  onHtmlExport: (format: 'html' | 'zip') => void
  htmlExportState: 'idle' | 'html' | 'zip' | 'failed'
  htmlExportError: string
}

const SettingsPanel = ({ data, template, projects, onProjectSelect, onChange, onSave, onSaveAs, projectName, onProjectNameChange, saveStatus, saveError, workspaceRoot, savedLocation, onOpenWorkspace, onExport, isExporting, onPreview, onHtmlExport, htmlExportState, htmlExportError }: Props) => {
  const [workspacePath, setWorkspacePath] = useState(workspaceRoot)
  const [openingWorkspace, setOpeningWorkspace] = useState(false)
  const [workspaceError, setWorkspaceError] = useState('')
  const updateOutput = (patch: Partial<CTAProject['outputSettings']>) => onChange({ ...data, outputSettings: { ...data.outputSettings, ...patch } })
  const isHtmlExporting = htmlExportState === 'html' || htmlExportState === 'zip'
  const advertising = advertisingSettings(data)
  const dimensions = canvasDimensions[advertising.ratio]
  const connectWorkspace = async (root: string) => {
    setOpeningWorkspace(true)
    setWorkspaceError('')
    try { await onOpenWorkspace(root) } catch (error) { setWorkspaceError(String(error)) }
    finally { setOpeningWorkspace(false) }
  }

  return (
    <aside className="panel settings-panel">
      <h3>Design / Export</h3>
      <section className="validation-card">
        <span className="eyebrow">Architecture validation</span>
        <strong>Same model, same engine</strong>
        <p>Switch datasets to verify both domains without changing editor components.</p>
      </section>
      <label>CTA project<select value={data.id} onChange={(event) => onProjectSelect(event.target.value)}>{projects.map((project) => <option value={project.id} key={project.id}>{project.project.name}</option>)}</select></label>
      <label>언어 / Language<select value={data.locale} onChange={(event) => onChange({ ...data, locale: event.target.value as Locale })}>{locales.map((locale) => <option value={locale.value} key={locale.value}>{locale.label}</option>)}</select></label>
      <label>Template<input value={template.name} readOnly /></label>
      <label>Advertising Type<select aria-label="Advertising Type" value={advertising.type} onChange={(event) => {
        const type = event.target.value as AdvertisingType
        onChange({ ...data, advertising: { type, ratio: advertisingPresets[type].ratios[0] } })
      }}>{Object.entries(advertisingPresets).map(([type, preset]) => <option key={type} value={type}>{preset.label}</option>)}</select></label>
      <label>Canvas Size<select aria-label="Canvas Size" value={advertising.ratio} onChange={(event) => onChange({
        ...data, advertising: { ...advertising, ratio: event.target.value as CanvasRatio },
      })}>{advertisingPresets[advertising.type].ratios.map((ratio) =>
        <option key={ratio} value={ratio}>{canvasDimensions[ratio].width} × {canvasDimensions[ratio].height} ({ratio})</option>)}</select></label>
      <label>Canvas coordinates<input value={`${dimensions.width} × ${dimensions.height} (${advertising.ratio})`} readOnly /></label>
      <VisualSettings data={data} onChange={onChange} />
      <label>Visual export format<select value={data.outputSettings.format} onChange={(event) => updateOutput({ format: event.target.value as CTAProject['outputSettings']['format'] })}><option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option><option value="video">Video</option></select></label>
      <label className="checkbox-label"><input type="checkbox" checked={data.outputSettings.transparent} onChange={(event) => updateOutput({ transparent: event.target.checked })} />Transparent background</label>
      <section className="project-save-card">
        <label>Project Name<input value={projectName} onChange={(event) => onProjectNameChange(event.target.value)}
          aria-invalid={Boolean(saveError)} aria-describedby={saveError ? 'project-save-error' : undefined} /></label>
        <span className={`project-save-status ${saveStatus}`}>
          {saveStatus === 'dirty' ? '● Unsaved changes' : saveStatus === 'saving' ? '● Saving...' : '✓ Saved locally'}
        </span>
        <div className="project-save-actions">
          <button className="save-project-button" type="button" onClick={onSave} disabled={saveStatus === 'saving'}>Save Project</button>
          <button className="save-project-button" type="button" onClick={onSaveAs} disabled={saveStatus === 'saving'}>Save As</button>
        </div>
        {saveError && <small id="project-save-error" role="alert">{saveError}</small>}
      </section>
      <section className="project-save-card">
        <label>Workspace folder<input value={workspacePath} onChange={(event) => setWorkspacePath(event.target.value)}
          placeholder="Enter a full folder path" /></label>
        <div className="project-save-actions">
          <button className="save-project-button" type="button" disabled={openingWorkspace || isHtmlExporting || saveStatus === 'saving' || !workspacePath.trim()}
            onClick={() => void connectWorkspace(workspacePath.trim())}>Open Workspace</button>
          <button className="save-project-button" type="button" disabled={openingWorkspace || isHtmlExporting || saveStatus === 'saving'}
            onClick={() => void connectWorkspace('')}>Use Default</button>
        </div>
        <small style={{ overflowWrap: 'anywhere' }}>{workspaceRoot || 'Projects are saved in this browser until a Workspace is connected.'}</small>
        {workspaceError && <small role="alert">{workspaceError}</small>}
      </section>
      <section className="integration-output"><strong>JSON / API integration</strong><p>Separate from visual exports. Not enabled in Phase 3.</p></section>
      <div className="architecture-flow" aria-label="CTA architecture flow"><span>Project</span><b>↓</b><span>Template + Brand + Assets</span><b>↓</b><span>Preview</span><b>↓</b><span>Export</span></div>
      <div className="export-actions">
        <button className="export" type="button" onClick={onPreview}>Preview Export</button>
        <button className="export" type="button" onClick={() => onHtmlExport('html')} disabled={isHtmlExporting}>{htmlExportState === 'html' ? 'Packaging HTML…' : 'Export HTML'}</button>
        <button className="export" type="button" onClick={() => onHtmlExport('zip')} disabled={isHtmlExporting}>{htmlExportState === 'zip' ? 'Packaging ZIP…' : 'Export HTML ZIP'}</button>
        <button className="export" type="button" onClick={onExport} disabled={isMotionMedia(data.assets.media) || data.outputSettings.format !== 'png' || isExporting}>{isExporting ? 'Exporting...' : 'Export PNG'}</button>
      </div>
      {htmlExportState === 'failed' && <small role="alert">{htmlExportError}</small>}
      {savedLocation && <small role="status" style={{ overflowWrap: 'anywhere' }}>Saved · {savedLocation}</small>}
    </aside>
  )
}

export default SettingsPanel
