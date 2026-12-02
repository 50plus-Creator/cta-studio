import { useUiLanguage } from '../../uiLanguage'
import { useState } from 'react'
import TemplateFeedback from './TemplateFeedback'
import type { Feedback } from './TemplateFeedback'
import { isMotionMedia } from '../../utils/media'
import { locales } from '../../data/locales'
import type { AdvertisingType, CanvasRatio, CTAProject, Locale } from '../../types/template'
import { advertisingPresets, advertisingSettings, canvasDimensions } from '../../utils/advertising'
import { applyAdvertisingLayout } from '../../utils/advertisingLayout'
import { getTemplateDefinition } from '../../data/templates'

export type Props = {
  area: 'header' | 'right'
  templateEditing: boolean
  templateFeedback: Feedback | null
  exportFiles?: React.ReactNode
  data: CTAProject
  editHostRef?: (element: HTMLDivElement | null) => void
  onChange: (data: CTAProject) => void
  onSave: () => void
  onSaveAs: () => void
  projectName: string
  onProjectNameChange: (name: string) => void
  saveError: string
  workspaceRoot: string
  savedLocation: string
  projectSaveLocation: string
  onOpenWorkspace: (root: string) => Promise<void>
  saveStatus: 'dirty' | 'saving' | 'saved'
  onExport: () => void
  isExporting: boolean
  onPreview: () => void
  onHtmlExport: (format: 'html' | 'zip') => void
  htmlExportState: 'idle' | 'html' | 'zip' | 'failed'
  htmlExportError: string
}

const SettingsPanel = ({ area, templateEditing, templateFeedback, exportFiles, editHostRef, data, onChange, onSave, onSaveAs, projectName, onProjectNameChange, saveStatus, saveError, workspaceRoot, savedLocation, projectSaveLocation, onOpenWorkspace, onExport, isExporting, onPreview, onHtmlExport, htmlExportState, htmlExportError }: Props) => {
  const { language, setLanguage, t, message } = useUiLanguage()
  const tabs = ['Format', 'Edit', 'Export'] as const
  const [tab, setTab] = useState<(typeof tabs)[number]>('Format')
  const [workspacePath, setWorkspacePath] = useState(workspaceRoot)
  const [openingWorkspace, setOpeningWorkspace] = useState(false)
  const [workspaceError, setWorkspaceError] = useState('')
  const updateOutput = (patch: Partial<CTAProject['outputSettings']>) => onChange({ ...data, outputSettings: { ...data.outputSettings, ...patch } })
  const isHtmlExporting = htmlExportState === 'html' || htmlExportState === 'zip'
  const advertising = advertisingSettings(data)
  const changeAdvertising = (next: typeof advertising) =>
    onChange(applyAdvertisingLayout(data, getTemplateDefinition(data.template.id, data.template.version), next))
  const ratios = advertisingPresets[advertising.type].ratios
  const sizeLabel = (ratio: CanvasRatio) => {
    const { width, height } = canvasDimensions[ratio]
    return width + ' \u00d7 ' + height + ' (' + ratio + ')'
  }
  const connectWorkspace = async (root: string) => {
    setOpeningWorkspace(true)
    setWorkspaceError('')
    try { await onOpenWorkspace(root) } catch (error) { setWorkspaceError(String(error)) }
    finally { setOpeningWorkspace(false) }
  }

  if (area === 'header') return <header className="studio-header">
    <div className="studio-brand">
      <img src="/work-link-brand/work_link_emblem.png" alt="" width="38" height="38" />
      <div><span>Work Link</span><strong>CTA Studio</strong></div>
    </div>
      <section className="project-save-card">
        <label>{t(templateEditing ? 'Template editing name' : 'Project Name')}<input value={projectName} onChange={(event) => onProjectNameChange(event.target.value)}
          aria-invalid={Boolean(saveError) || templateFeedback?.kind === 'error'} aria-describedby={saveError ? 'project-save-error' : templateFeedback ? 'template-save-feedback' : undefined} /></label>
        <span className={`project-save-status ${saveStatus}`}>
          {t(saveStatus === 'dirty' ? '● Unsaved changes' : saveStatus === 'saving' ? '● Saving...' : '✓ Saved locally')}
        </span>
        <div className="project-save-actions">
          <button className="save-project-button" type="button" onClick={onSave} disabled={saveStatus === 'saving'}>{templateEditing ? t("Save Template") : t("Save Project")}</button>
          <button className="save-project-button" type="button" onClick={onSaveAs} disabled={saveStatus === 'saving'}>{t("Save As")}</button>
        </div>
        <TemplateFeedback feedback={templateFeedback} id="template-save-feedback" />
        {projectSaveLocation && <small role="status" title={projectSaveLocation}>{t("Saved:")}{' '}{projectSaveLocation}</small>}
        {saveError && <small id="project-save-error" role="alert">{message(saveError)}</small>}
      </section>
    <button className="save-project-button" type="button" onClick={onPreview}>{t("Preview Export")}</button>
    <details className="workspace-settings"><summary><img className="studio-icon" src="/work-link-brand/icon_settings.png" alt="" />{t("Settings")}</summary>
      <section className="project-save-card">
        <label>{t("UI Language")}<select aria-label={t("UI Language")} value={language} onChange={(event) => setLanguage(event.target.value as Locale)}>
          {locales.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>{t("Workspace folder")}<input value={workspacePath} onChange={(event) => setWorkspacePath(event.target.value)}
          placeholder={t("Enter a full folder path")} /></label>
        <div className="project-save-actions">
          <button className="save-project-button" type="button" disabled={openingWorkspace || isHtmlExporting || saveStatus === 'saving' || !workspacePath.trim()}
            onClick={() => void connectWorkspace(workspacePath.trim())}>{t("Open Workspace")}</button>
          <button className="save-project-button" type="button" disabled={openingWorkspace || isHtmlExporting || saveStatus === 'saving'}
            onClick={() => void connectWorkspace('')}>{t("Use Default")}</button>
        </div>
        <small style={{ overflowWrap: 'anywhere' }}>{workspaceRoot || t('Projects are saved in this browser until a Workspace is connected.')}</small>
        {workspaceError && <small role="alert">{message(workspaceError)}</small>}
      </section>
    </details>
  </header>

  return (
    <aside className="panel settings-panel">
      <div className="settings-tabs" role="tablist" aria-label={t("Canvas settings")}>
        {tabs.map((name, index) => <button key={name} id={'settings-tab-' + name} type="button" role="tab"
          aria-selected={tab === name} aria-controls={'settings-panel-' + name} tabIndex={tab === name ? 0 : -1}
          onClick={() => setTab(name)} onKeyDown={(event) => {
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
              : event.key === 'ArrowRight' ? (index + 1) % tabs.length
                : event.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : null
            if (next === null) return
            event.preventDefault()
            setTab(tabs[next])
            event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
          }}>{t(name)}</button>)}
      </div>
      <div role="tabpanel" id="settings-panel-Format" aria-labelledby="settings-tab-Format" hidden={tab !== 'Format'}>
      <label>{t("Advertising Type")}<select aria-label={t("Advertising Type")} value={advertising.type} onChange={(event) => {
        const type = event.target.value as AdvertisingType
        changeAdvertising({ type, ratio: advertisingPresets[type].ratios[0] })
      }}>{Object.entries(advertisingPresets).map(([type, preset]) => <option key={type} value={type}>{t(preset.label)}</option>)}</select></label>
        {ratios.length === 1
          ? <><span id="fixed-canvas-size">{t("Canvas Size")}</span><output aria-labelledby="fixed-canvas-size">{sizeLabel(ratios[0])}</output></>
          : <label>{t("Canvas Size")}<select aria-label={t("Canvas Size")} value={advertising.ratio} onChange={(event) =>
            changeAdvertising({ ...advertising, ratio: event.target.value as CanvasRatio })
          }>{ratios.map((ratio) => <option key={ratio} value={ratio}>{sizeLabel(ratio)}</option>)}</select></label>}
      <label>{t("언어 / Language")}<select value={data.locale} onChange={(event) => onChange({ ...data, locale: event.target.value as Locale })}>{locales.map((locale) => <option value={locale.value} key={locale.value}>{locale.label}</option>)}</select></label>
        <label>{t("Canvas Background")}<div className="color-field">
          <input aria-label={t("Canvas background color picker")} type="color" value={data.visual.background}
            onChange={(event) => onChange({ ...data, visual: { ...data.visual, background: event.target.value } })} />
          <input aria-label={t("Canvas background value")} value={data.visual.background}
            onChange={(event) => onChange({ ...data, visual: { ...data.visual, background: event.target.value } })} />
        </div></label>
      </div>
      <div role="tabpanel" id="settings-panel-Edit" aria-labelledby="settings-tab-Edit" hidden={tab !== 'Edit'}>
        <div className="component-properties" ref={editHostRef} />
        <p className="component-edit-hint"><img src="/work-link-brand/lino_tip.png" alt="" width="64" height="64" />{t("Use Edit Canvas and select a component to see its properties.")}</p>
      </div>
      <div role="tabpanel" id="settings-panel-Export" aria-labelledby="settings-tab-Export" hidden={tab !== 'Export'}>
      <label>{t("Visual export format")}<select value={data.outputSettings.format} onChange={(event) => updateOutput({ format: event.target.value as CTAProject['outputSettings']['format'] })}><option value="png">PNG</option><option value="jpg" disabled>{t("JPG (unavailable)")}</option><option value="webp" disabled>{t("WebP (unavailable)")}</option><option value="video" disabled>{t("Video (unavailable)")}</option></select></label>
      <label className="checkbox-label"><input type="checkbox" checked={data.outputSettings.transparent} onChange={(event) => updateOutput({ transparent: event.target.checked })} />{t("Transparent background")}</label>
      <div className="export-actions">
        <button className="export" type="button" onClick={() => onHtmlExport('html')} disabled={isHtmlExporting || isExporting}>{htmlExportState === 'html' ? t('Packaging HTML…') : t("Export HTML")}</button>
        <button className="export" type="button" onClick={() => onHtmlExport('zip')} disabled={isHtmlExporting || isExporting}>{htmlExportState === 'zip' ? t('Packaging ZIP…') : t("Export HTML ZIP")}</button>
        <button className="export" type="button" onClick={onExport} disabled={isMotionMedia(data.assets.media) || data.outputSettings.format !== 'png' || isExporting || isHtmlExporting}>{isExporting ? t("Exporting...") : t("Export PNG")}</button>
      </div>
      {htmlExportState === 'failed' && <small role="alert">{message(htmlExportError)}</small>}
      {savedLocation && <small role="status" style={{ overflowWrap: 'anywhere' }}>{t("Saved ·")}{' '}{savedLocation}</small>}
      <p className="export-location">{workspaceRoot ? t('Workspace') + ': ' + workspaceRoot + '\\Exports' : t("Save location: Chrome save dialog")}</p>
      <details className="export-history"><summary>{t("Export History")}</summary>
        {workspaceRoot ? exportFiles : <p>{t("Connect a Workspace to view its exports.")}</p>}
      </details>
      </div>
    </aside>
  )
}

export default SettingsPanel
