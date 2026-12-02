import { useUiLanguage } from '../../uiLanguage'
import { useState } from 'react'
import TemplateFeedback from './TemplateFeedback'
import type { Feedback } from './TemplateFeedback'
import { templateDefinitions } from '../../data/templates'
import { chooseNamedFile, writeExportFile } from '../../utils/exportHtml'
import { readTemplate } from '../../utils/templateDesign'
import type { CTAProject } from '../../types/template'
import type { WorkspaceTemplate } from '../../utils/workspaceApi'

type Props = {
  templates: WorkspaceTemplate[]
  workspaceRoot: string
  selected: string
  onSelect: (id: string) => void
  onBlank: (image?: string, reference?: boolean) => void
  onSave: (name: string, source?: CTAProject) => Promise<WorkspaceTemplate>
  onEdit: (template: WorkspaceTemplate) => void
  onUse: (design: CTAProject, name: string) => Promise<void>
  onUseBuiltIn: (id: string, name: string) => Promise<void>
}

export default function TemplatePanel({ templates, workspaceRoot, selected, onSelect, onBlank, onSave, onEdit, onUse, onUseBuiltIn }: Props) {
  const { t } = useUiLanguage()
  const connected = Boolean(workspaceRoot)
  const [name, setName] = useState('')
  const [projectName, setProjectName] = useState('')
  const [reference, setReference] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [saveFeedback, setSaveFeedback] = useState<Feedback | null>(null)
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
          const image = await new Promise<string>((resolve, reject) => {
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
    <label>{t('New project name for this template')}<input value={projectName} onChange={(event) => setProjectName(event.target.value)} /></label>
    <button type="button" disabled={busy || (!record && !builtIn)} onClick={() => void run(async () => {
      if (record) await onUse(record.design, projectName)
      else if (builtIn) await onUseBuiltIn(builtIn.id, projectName)
    })}>{t("Use Template")}</button>
    <label>{t("Import Template")}<input disabled={!connected || busy} type="file" accept=".json,application/json"
      onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void run(async () => {
          const imported = readTemplate(JSON.parse(await file.text()))
          const saved = await onSave(name || imported.design.project.name, imported.design)
          setFeedback({ kind: 'success', text: 'Template imported: {name}', name: saved.design.project.name })
        })
      }} /></label>
    {connected && <p>{t('Workspace Templates folder: {path}', { path: workspaceRoot.replace(/[\\/]+$/, '') + '\\Templates' })}</p>}
    <button type="button" disabled={!record || busy} onClick={() => record && void run(async () => {
      const file = await chooseNamedFile(record.design.project.name, 'json')
      await writeExportFile(file, new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }))
      setFeedback({ kind: 'success', text: 'Template JSON saved.' })
    })}>{t("Export Template")}</button>
    {!connected && <p>{t("Connect a Workspace to save templates.")}</p>}
    <TemplateFeedback feedback={feedback} />
  </details>
}
