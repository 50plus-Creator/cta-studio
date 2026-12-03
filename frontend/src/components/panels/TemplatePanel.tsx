import { useUiLanguage } from '../../uiLanguage'
import { useRef, useState } from 'react'
import TemplateFeedback from './TemplateFeedback'
import type { Feedback } from './TemplateFeedback'
import { templateDefinitions } from '../../data/templates'
import { uploadMedia } from '../../services/mediaApi'
import { readTemplate } from '../../utils/templateDesign'
import { listWorkspaceTemplates } from '../../utils/workspaceApi'
import type { CTAProject } from '../../types/template'
import type { WorkspaceTemplate } from '../../utils/workspaceApi'

type Props = {
  templates: WorkspaceTemplate[]
  workspaceRoot: string
  selected: string
  onSelect: (id: string) => void
  onImport: (template: WorkspaceTemplate) => void
  onBlank: (image?: string, reference?: boolean) => void
  onSave: (name: string, source?: CTAProject) => Promise<WorkspaceTemplate>
  onEdit: (template: WorkspaceTemplate) => void
  onApply?: () => boolean
  onUse: (design: CTAProject, name: string) => Promise<void>
  onUseBuiltIn: (id: string, name: string) => Promise<void>
  onExport: (record: WorkspaceTemplate) => Promise<void>
}

export default function TemplatePanel({ templates, workspaceRoot, selected, onSelect, onImport, onBlank, onSave, onEdit, onApply, onUse, onUseBuiltIn, onExport }: Props) {
  const { t } = useUiLanguage()
  const connected = Boolean(workspaceRoot)
  const [name, setName] = useState('')
  const [projectName, setProjectName] = useState('')
  const [reference, setReference] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [saveFeedback, setSaveFeedback] = useState<Feedback | null>(null)
  const [importChoices, setImportChoices] = useState<WorkspaceTemplate[]>([])
  const importDialog = useRef<HTMLDialogElement>(null)
  const folder = workspaceRoot.replace(/[\\/]+$/, '') + (workspaceRoot.includes('\\') ? '\\' : '/') + 'Templates'
  const record = templates.find((item) => item.design.id === selected)
  const builtIn = templateDefinitions.find((item) => item.id === selected)
  const run = async (action: () => Promise<void>, report = setFeedback) => {
    if (busy) return
    setBusy(true)
    setFeedback(null)
    setSaveFeedback(null)
    try { await action() }
    catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        report({ kind: 'error', text: String(error) })
      }
    } finally { setBusy(false) }
  }

  return <details>
    <summary>{t("Templates")}</summary>
    <button type="button" onClick={() => onBlank()}>{t("Create Blank Template")}</button>
    <label>{t("Image use")}<select value={reference ? 'reference' : 'background'} onChange={(event) => setReference(event.target.value === 'reference')}>
      <option value="background">{t("Canvas background")}</option><option value="reference">{t("Design reference")}</option>
    </select></label>
    <label>{t("Create from Image")}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif"
      onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void run(async () => {
          if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Choose a PNG, JPEG, WebP or GIF image.')
          const image = connected ? (await uploadMedia(file, undefined, workspaceRoot)).url : await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onerror = () => reject(reader.error)
            reader.onload = () => resolve(String(reader.result))
            reader.readAsDataURL(file)
          })
          onBlank(image, reference)
        })
      }} /></label>
    <label>{t('Template name')}<input value={name} onChange={(event) => { setName(event.target.value); setSaveFeedback(null) }} /></label>
    <button type="button" disabled={!connected || busy} onClick={() => void run(async () => {
      const saved = await onSave(name)
      setSaveFeedback({ kind: 'success', text: 'Template saved: {name}', name: saved.design.project.name })
    }, setSaveFeedback)}>{t("Save as Template")}</button>
    <TemplateFeedback feedback={saveFeedback} />
    <label>{t("Saved template")}<select value={selected} onChange={(event) => onSelect(event.target.value)}>
      <option value="">{t("Select a template")}</option>
      <optgroup label={t("Built-in")}>{templateDefinitions.map((item) => <option key={item.id} value={item.id}>{t(item.name)}</option>)}</optgroup>
      <optgroup label={t("Workspace")}>{templates.map((item) => <option key={item.design.id} value={item.design.id}>{item.design.project.name}</option>)}</optgroup>
    </select></label>
    <button type="button" disabled={busy || !record} onClick={() => record && onEdit(record)}>{t("Open / Edit Template")}</button>
    <button type="button" disabled={busy || !record} onClick={() => record && void run(async () => {
      const saved = await onSave(name, record.design)
      setFeedback({ kind: 'success', text: 'Template saved: {name}', name: saved.design.project.name })
    })}>{t("Duplicate Template")}</button>
    <button type="button" disabled={busy || !onApply || (!record && !builtIn)} onClick={() => void run(async () => {
      if (onApply?.()) setFeedback({ kind: 'success', text: 'Template applied. Save the project to keep the changes.' })
    })}>{t('Apply to Current Project')}</button>
    <label>{t('New project name for this template')}<input value={projectName} onChange={(event) => setProjectName(event.target.value)} /></label>
    <button type="button" disabled={busy || (!record && !builtIn)} onClick={() => void run(async () => {
      if (record) await onUse(record.design, projectName)
      else if (builtIn) await onUseBuiltIn(builtIn.id, projectName)
    })}>{t("Use Template")}</button>
    <label><span id="workspace-template-import-label">{t('Import Template')}</span>
    <button className="template-import-trigger" type="button" aria-labelledby="workspace-template-import-label" aria-haspopup="dialog" disabled={!connected || busy} onClick={() => void run(async () => {
      const items = await listWorkspaceTemplates(workspaceRoot)
      const valid = items.flatMap((item) => {
        try { return [readTemplate(item)] }
        catch { return [] }
      })
      setImportChoices(valid)
      importDialog.current?.showModal()
    })}><span>{t('Choose File')}</span></button></label>
    <dialog className="template-import-dialog" ref={importDialog} aria-labelledby="workspace-template-import-title">
      <h2 id="workspace-template-import-title">{t('Import Template')}</h2>
      <p>{t('Workspace Templates folder: {path}', { path: folder })}</p>
      {importChoices.length ? <ul>{importChoices.map((item) => <li key={item.design.id}>
        <button type="button" onClick={() => {
          onImport(item)
          setFeedback({ kind: 'success', text: 'Template imported: {name}', name: item.design.project.name })
          importDialog.current?.close()
        }}>{item.design.project.name}</button>
      </li>)}</ul> : <p>{t('No valid templates found in this folder.')}</p>}
      <form method="dialog"><button type="submit">{t('Cancel')}</button></form>
    </dialog>
    {connected && <p>{t('Workspace Templates folder: {path}', { path: folder })}</p>}
    <button type="button" disabled={!record || busy} onClick={() => record && void run(async () => {
      await onExport(record)
      setFeedback({ kind: 'success', text: 'Template JSON saved.' })
    })}>{t("Export Template")}</button>
    {!connected && <p>{t("Connect a Workspace to save templates.")}</p>}
    <TemplateFeedback feedback={feedback} />
  </details>
}
