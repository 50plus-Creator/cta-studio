import { useUiLanguage } from '../uiLanguage'
import { useCallback, useEffect, useRef, useState } from 'react'
import Preview from './Preview'
import ContentPanel from './panels/ContentPanel'
import SettingsPanel from './panels/SettingsPanel'
import type { Props as SettingsProps } from './panels/SettingsPanel'
import TemplatePanel from './panels/TemplatePanel'
import type { Feedback } from './panels/TemplateFeedback'
import { validateFilename } from '../utils/filename'
import { blankDesign, readTemplate } from '../utils/templateDesign'
import { listWorkspaceExports, listWorkspaceTemplates, openWorkspaceExport, saveWorkspaceTemplate } from '../utils/workspaceApi'
import { mockCTAProjects } from '../data/projects'
import christmasJewelryProject from '../data/projects/christmasJewelryProject'
import { getTemplateDefinition } from '../data/templates'
import type { CTAProject } from '../types/template'
import { exportCanvasToPng } from '../utils/exportCanvas'
import { chooseExportFile, chooseNamedFile, downloadHtml, downloadStandaloneHtml, openHtmlPreview, writeExportFile } from '../utils/exportHtml'
import { loadProjectLocal, loadProjectsLocal, loadSavedProjectsLocal, saveProjectLocal } from '../utils/projectStorage'
import { defaultWorkspace, openWorkspace, readWorkspaceRoot, rememberWorkspace, renderWorkspaceAssets, workspaceAssetUrl, writeWorkspaceExport, writeWorkspaceProject } from '../utils/workspaceApi'
import type { Workspace, WorkspaceFile, WorkspaceTemplate } from '../utils/workspaceApi'

const createInitialProjects = () =>
  Object.fromEntries(loadProjectsLocal(mockCTAProjects).map((project) => {
    if (project.id !== christmasJewelryProject.id) return [project.id, project]

    const actions = project.actions.map((action) => {
      const defaults = christmasJewelryProject.actions.find((item) => item.id === action.id)
      if (!defaults) return action
      if (action.id === 'phone' && ['+1-202-555-0101', '010-0000-0000'].includes(action.target ?? '')) return { ...action, target: defaults.target }
      if (action.id === 'purchase' && action.actionType === 'link' && ['https://example.com/', 'https://www.example.com/'].includes(action.target ?? '')) {
        return { ...action, actionType: defaults.actionType, target: defaults.target, icon: defaults.icon }
      }
      if (action.id === 'kakao' && action.actionType === 'message' && action.target === defaults.target) return { ...action, actionType: defaults.actionType }
      return action
    })
    const media = project.assets.media
    const migrateSound = media?.type === 'video' && media.src === '/videos/reboa.mp4' && media.volume === undefined
    if (migrateSound || actions.some((action, index) => action !== project.actions[index])) {
      const updated = { ...project, actions, assets: migrateSound ? { ...project.assets, media: { ...media, muted: false, volume: 0.15 } } : project.assets }
      return [project.id, saveProjectLocal(updated) ?? updated]
    }
    return [project.id, project]
  }))

type SaveStatus = 'dirty' | 'saving' | 'saved'
const nameKey = (name: string) => name.trim().normalize('NFKC').toLowerCase()

const Editor = ({ workspace, onWorkspaceChange }: { workspace: Workspace | null; onWorkspaceChange: (value: Workspace) => void }) => {
  const { t, message } = useUiLanguage()
  const [projects, setProjects] = useState<Record<string, CTAProject>>(() => workspace
    ? Object.fromEntries([...mockCTAProjects, ...workspace.projects, ...workspace.drafts].map((item) => [item.id, item]))
    : createInitialProjects())
  const [dirtyProjects, setDirtyProjects] = useState<Record<string, boolean>>(() =>
    Object.fromEntries((workspace?.drafts ?? []).map((item) => [item.id, true])))
  const [saveStatuses, setSaveStatuses] = useState<Record<string, SaveStatus>>({})
  const [draftName, setDraftName] = useState<string | null>(null)
  const [saveError, setSaveError] = useState('')
  const [isExporting, setIsExporting] = useState(false)
  const [htmlExportState, setHtmlExportState] = useState<'idle' | 'html' | 'zip' | 'failed'>('idle')
  const [htmlExportError, setHtmlExportError] = useState('')
  const [savedLocation, setSavedLocation] = useState('')
  const [projectSaveLocation, setProjectSaveLocation] = useState('')
  const [activeProjectId, setActiveProjectId] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get('project')
    return requested && Object.hasOwn(projects, requested) ? requested : mockCTAProjects[0].id
  })
  const projectsRef = useRef(projects)
  const savedWorkspaceProjects = useRef(new Map([...mockCTAProjects, ...(workspace?.projects ?? [])].map((item) => [item.id, item])))
  const workspaceWrites = useRef<Promise<unknown>>(Promise.resolve())
  const exportInFlight = useRef(false)
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedStatusTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const [editing, setEditing] = useState<{ design: CTAProject; original?: WorkspaceTemplate; dirty: boolean } | null>(null)
  const [templates, setTemplates] = useState<WorkspaceTemplate[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState('')
  const [templateFeedback, setTemplateFeedback] = useState<Feedback | null>(null)
  const [savingTemplate, setSavingTemplate] = useState(false)
  const [exports, setExports] = useState<WorkspaceFile[]>([])
  const [libraryError, setLibraryError] = useState('')
  const [editHost, setEditHost] = useState<HTMLDivElement | null>(null)
  const [newName, setNewName] = useState('')
  const project = editing?.design ?? projects[activeProjectId]
  const refreshExports = useCallback(async () => {
    if (workspace) setExports(await listWorkspaceExports(workspace.root))
  }, [workspace])
  const reportLibraryError = (error: unknown) => setLibraryError(String(error))

  useEffect(() => {
    if (!workspace) return
    let active = true
    void listWorkspaceTemplates(workspace.root).then((items) => {
      const valid: WorkspaceTemplate[] = []
      for (const item of items) {
        try { valid.push(readTemplate(item)) }
        catch { if (active) setLibraryError('Some Workspace templates could not be read.') }
      }
      if (active) setTemplates((current) => {
        const savedIds = new Set(current.map((item) => item.design.id))
        return [...valid.filter((item) => !savedIds.has(item.design.id)), ...current]
      })
    }).catch((error: unknown) => { if (active) setLibraryError(String(error)) })
    void listWorkspaceExports(workspace.root).then((items) => {
      if (active) setExports(items)
    }).catch((error: unknown) => { if (active) setLibraryError(String(error)) })
    return () => { active = false }
  }, [workspace])
  const template = getTemplateDefinition(project.template.id, project.template.version)

  useEffect(() => {
    if (!workspace && activeProjectId === christmasJewelryProject.id && !loadProjectLocal(activeProjectId)) {
      saveProjectLocal(christmasJewelryProject)
    }
  }, [activeProjectId, workspace])

  const writeProject = useCallback((record: CTAProject, draft = false, create = false) => {
    const root = workspace!.root
    const operation = workspaceWrites.current.then(() => {
      if (record.assets.media?.src.startsWith('blob:') || record.assets.mainAdVideo?.src?.startsWith('blob:')) {
        throw new Error('Upload temporary videos before saving the project.')
      }
      return writeWorkspaceProject(root, record, {
        draft, create, previous: draft ? savedWorkspaceProjects.current.get(record.id) : undefined,
      })
    })
    workspaceWrites.current = operation.catch(() => {})
    return operation
  }, [workspace])

  const updateProject = (nextProject: CTAProject) => {
    if (editing) {
      setEditing({ ...editing, design: nextProject, dirty: true })
      return
    }
    const savedStatusTimer = savedStatusTimers.current[nextProject.id]
    if (savedStatusTimer) {
      clearTimeout(savedStatusTimer)
      delete savedStatusTimers.current[nextProject.id]
    }
    projectsRef.current = { ...projectsRef.current, [nextProject.id]: nextProject }
    setProjects((current) => ({ ...current, [nextProject.id]: nextProject }))
    setDirtyProjects((current) => ({ ...current, [nextProject.id]: true }))
    setSaveStatuses((current) => ({ ...current, [nextProject.id]: 'dirty' }))
  }

  const persistProject = useCallback((projectId: string, name?: string) => {
    const savedStatusTimer = savedStatusTimers.current[projectId]
    if (savedStatusTimer) {
      clearTimeout(savedStatusTimer)
      delete savedStatusTimers.current[projectId]
    }

    setSaveStatuses((current) => ({ ...current, [projectId]: 'saving' }))
    const currentProject = projectsRef.current[projectId]
    if (!currentProject) {
      setSaveStatuses((current) => ({ ...current, [projectId]: 'dirty' }))
      return false
    }

    const savedProject = saveProjectLocal(name === undefined ? currentProject : {
      ...currentProject,
      project: { ...currentProject.project, name },
    })
    if (!savedProject) {
      setSaveStatuses((current) => ({ ...current, [projectId]: 'dirty' }))
      return false
    }

    projectsRef.current = { ...projectsRef.current, [savedProject.id]: savedProject }
    setProjects((current) => ({ ...current, [savedProject.id]: savedProject }))
    setDirtyProjects((current) => ({ ...current, [savedProject.id]: false }))

    savedStatusTimers.current[projectId] = setTimeout(() => {
      setSaveStatuses((current) => ({ ...current, [projectId]: 'saved' }))
      delete savedStatusTimers.current[projectId]
    }, 150)
    return true
  }, [])

  const clearAutoSave = () => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current)
    autoSaveTimer.current = null
  }

  const validatedName = (saveAs: boolean) => {
    const name = draftName ?? project.project.name
    if (draftName !== null || saveAs) {
      try { validateFilename(name) }
      catch (error) { setSaveError(String(error)); return }
    }
    const taken = [...Object.values(projectsRef.current), ...loadSavedProjectsLocal()]
      .some((item) => (saveAs || item.id !== activeProjectId) && nameKey(item.project.name) === nameKey(name))
    if (taken && (saveAs || name !== project.project.name)) {
      setSaveError('A project with this name already exists. Enter a different name.')
      return
    }
    setSaveError('')
    return name
  }

  const saveProject = async () => {
    const name = validatedName(false)
    if (name === undefined) return
    clearAutoSave()
    if (workspace) {
      setProjectSaveLocation('')
      const current = projectsRef.current[activeProjectId]
      const record = { ...current, project: { ...current.project, name, lastModified: new Date().toISOString() } }
      setSaveStatuses((status) => ({ ...status, [record.id]: 'saving' }))
      try {
        const saved = await writeProject(record)
        savedWorkspaceProjects.current.set(record.id, record)
        const latest = projectsRef.current[record.id]
        const unchanged = current === latest
        const next = unchanged ? record : { ...latest, project: { ...latest.project, name } }
        projectsRef.current = { ...projectsRef.current, [record.id]: next }
        setProjects(projectsRef.current)
        setDirtyProjects((dirty) => ({ ...dirty, [record.id]: !unchanged }))
        setSaveStatuses((status) => ({ ...status, [record.id]: unchanged ? 'saved' : 'dirty' }))
        setDraftName(null)
        setProjectSaveLocation(saved.path)
      } catch (error) {
        setSaveStatuses((status) => ({ ...status, [record.id]: 'dirty' }))
        setSaveError(String(error))
      }
      return
    }
    if (persistProject(activeProjectId, name)) setDraftName(null)
    else setSaveError('Unable to save the project locally.')
  }

  const activateProject = (projectId: string) => {
    const url = new URL(window.location.href)
    url.searchParams.set('project', projectId)
    window.history.replaceState(window.history.state, '', url)
    setDraftName(null)
    setSaveError('')
    setActiveProjectId(projectId)
  }

  const saveProjectAs = async (source = projectsRef.current[activeProjectId], requestedName?: string) => {
    const name = requestedName === undefined ? validatedName(true) : validateFilename(requestedName)
    if (name === undefined) return false
    if (requestedName !== undefined && [...Object.values(projectsRef.current), ...loadSavedProjectsLocal()]
      .some((item) => nameKey(item.project.name) === nameKey(name))) {
      throw new Error('A project with this name already exists.')
    }
    const copy = structuredClone(source)
    copy.id = crypto.randomUUID()
    copy.project.name = name
    if (workspace) {
      clearAutoSave()
      setProjectSaveLocation('')
      setSaveStatuses((status) => ({ ...status, [activeProjectId]: 'saving' }))
      try {
        if (dirtyProjects[activeProjectId]) await writeProject(projectsRef.current[activeProjectId], true)
        copy.project.lastModified = new Date().toISOString()
        const saved = await writeProject(copy, false, true)
        savedWorkspaceProjects.current.set(copy.id, copy)
        projectsRef.current = { ...projectsRef.current, [copy.id]: copy }
        setProjects(projectsRef.current)
        setProjectSaveLocation(saved.path)
        activateProject(copy.id)
        return true
      } catch (error) {
        if (requestedName !== undefined) throw error
        setSaveError(String(error))
      } finally {
        setSaveStatuses((status) => ({ ...status, [activeProjectId]: dirtyProjects[activeProjectId] ? 'dirty' : 'saved' }))
      }
      return
    }
    if (dirtyProjects[activeProjectId] && !persistProject(activeProjectId)) {
      if (requestedName !== undefined) throw new Error('Unable to preserve the unsaved project.')
      setSaveError('Unable to preserve the unsaved project.')
      return false
    }
    const savedProject = saveProjectLocal(copy)
    if (!savedProject) {
      if (requestedName !== undefined) throw new Error('Unable to save the new project locally.')
      setSaveError('Unable to save the new project locally.')
      return
    }
    clearAutoSave()
    projectsRef.current = { ...projectsRef.current, [savedProject.id]: savedProject }
    setProjects(projectsRef.current)
    activateProject(savedProject.id)
    return true
  }

  const leaveTemplate = () => !editing?.dirty || window.confirm(t('Leave the template with unsaved changes?'))

  const selectProject = async (projectId: string) => {
    if (!projectId || (!editing && projectId === activeProjectId) || !leaveTemplate()) return
    clearAutoSave()
    if (dirtyProjects[activeProjectId]) {
      try {
        if (workspace) await writeProject(projectsRef.current[activeProjectId], true)
        else if (!persistProject(activeProjectId)) throw new Error('Unable to save the project locally.')
      } catch (error) {
        setSaveError(String(error))
        return
      }
    }
    setEditing(null)
    activateProject(projectId)
  }

  const exportProject = async () => {
    const canvas = document.getElementById('cta-export-canvas')
    if (!canvas || project.outputSettings.format !== 'png' || exportInFlight.current) return
    exportInFlight.current = true
    setIsExporting(true)
    setSavedLocation('')
    setHtmlExportState('idle')
    try {
      const name = validateFilename(draftName ?? project.project.name)
      const file = workspace ? null : await chooseNamedFile(name, 'png')
      const blob = await exportCanvasToPng(canvas, project)
      if (file) {
        await writeExportFile(file, blob)
        setSavedLocation(file.name)
      } else if (workspace) {
        const result = await writeWorkspaceExport(workspace.root, name + '.png', blob)
        setSavedLocation(result.path)
        void refreshExports().catch(reportLibraryError)
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setHtmlExportError(String(error))
        setHtmlExportState('failed')
      }
    } finally {
      exportInFlight.current = false
      setIsExporting(false)
    }
  }

  useEffect(() => {
    if (!dirtyProjects[activeProjectId] || editing) return

    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current)
    autoSaveTimer.current = setTimeout(() => {
      autoSaveTimer.current = null
      if (workspace) {
        void writeProject(project, true).catch((error: unknown) => setSaveError(String(error)))
      } else persistProject(activeProjectId)
    }, 800)
    return () => {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current)
    }
  }, [activeProjectId, dirtyProjects, persistProject, project, editing, workspace, writeProject])

  useEffect(() => () => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current)
    Object.values(savedStatusTimers.current).forEach(clearTimeout)
  }, [])

  const openDesign = async (design: CTAProject, original?: WorkspaceTemplate) => {
    if (!leaveTemplate()) return
    if (!editing && dirtyProjects[activeProjectId]) {
      clearAutoSave()
      try {
        if (workspace) await writeProject(projectsRef.current[activeProjectId], true)
        else if (!persistProject(activeProjectId)) throw new Error('Unable to preserve the project before editing the template.')
      } catch (error) { setSaveError(String(error)); return }
    }
    setTemplateFeedback(null)
    setEditing({ design: structuredClone(design), original, dirty: !original })
    setDraftName(null)
    setSaveError('')
  }

  const saveTemplate = async (name: string, source = project, original?: WorkspaceTemplate) => {
    if (!workspace) throw new Error('Connect a Workspace to save templates.')
    validateFilename(name)
    const design = structuredClone(source)
    design.id = original?.design.id ?? crypto.randomUUID()
    design.project = { ...design.project, name, lastModified: new Date().toISOString() }
    if (JSON.stringify(design).includes('"blob:')) throw new Error('Upload temporary media before saving the template.')
    const saved = await saveWorkspaceTemplate(workspace.root, { version: 1, design }, original)
    setTemplates((items) => [...items.filter((item) => item.design.id !== saved.design.id), saved])
    setSelectedTemplate(saved.design.id)
    return saved
  }

  const saveTemplateDraft = async (copy = false) => {
    if (savingTemplate) return
    setSavingTemplate(true)
    setTemplateFeedback(null)
    setSaveError('')
    try {
      const saved = await saveTemplate(draftName ?? project.project.name, project, copy ? undefined : editing?.original)
      if (!copy) {
        setEditing({ design: saved.design, original: saved, dirty: false })
        setDraftName(null)
      }
      setTemplateFeedback({ kind: 'success', text: 'Template saved: {name}', name: saved.design.project.name })
    } catch (error) {
      setTemplateFeedback({ kind: 'error', text: String(error) })
    } finally {
      setSavingTemplate(false)
    }
  }

  const useTemplate = async (design: CTAProject, name: string) => {
    if (!leaveTemplate()) return
    if (await saveProjectAs(design, name)) setEditing(null)
  }

  const applyTemplate = () => {
    if (editing) return false
    const design = templates.find((item) => item.design.id === selectedTemplate)?.design
      ?? mockCTAProjects.find((item) => item.template.id === selectedTemplate)
    if (!design) return false
    const current = projectsRef.current[activeProjectId]
    const name = current.project.name
    if (!window.confirm(t('Apply this template and replace the content of "{name}"?', { name }))) return false

    const next = structuredClone(design)
    next.id = current.id
    next.project.name = name
    setDraftName(null)
    setSaveError('')
    setProjectSaveLocation('')
    updateProject(next)
    return true
  }

  const settings: Omit<SettingsProps, 'area'> = {
    templateEditing: Boolean(editing),
    templateFeedback: editing ? templateFeedback : null,
    data: project,
    onChange: updateProject,
    onSave: () => void (editing ? saveTemplateDraft() : saveProject()),
    onSaveAs: () => {
      if (!editing) void saveProjectAs()
      else void saveTemplateDraft(true)
    },
    projectName: draftName ?? project.project.name,
    onProjectNameChange: (name) => {
      setDraftName(name)
      setSaveError('')
      setTemplateFeedback(null)
      if (editing) setEditing({ ...editing, dirty: true })
    },
    saveError,
    saveStatus: editing ? (savingTemplate ? 'saving' : editing.dirty ? 'dirty' : 'saved') : saveStatuses[activeProjectId] === 'saving' ? 'saving'
      : dirtyProjects[activeProjectId] || (draftName !== null && draftName !== project.project.name) ? 'dirty'
        : saveStatuses[activeProjectId] ?? 'saved',
    workspaceRoot: workspace?.root ?? '',
    savedLocation,
    projectSaveLocation,
    onOpenWorkspace: async (root) => {
      if (!leaveTemplate()) return
      if (exportInFlight.current) throw new Error('Wait for the current export to finish.')
      clearAutoSave()
      if (workspace) {
        for (const [id, dirty] of Object.entries(dirtyProjects)) {
          if (dirty) await writeProject(projectsRef.current[id], true)
        }
      } else if (dirtyProjects[activeProjectId] && !persistProject(activeProjectId)) {
        throw new Error('Unable to preserve the unsaved project before opening the Workspace.')
      }
      const opened = await openWorkspace(root || (await defaultWorkspace()).root, loadSavedProjectsLocal())
      rememberWorkspace(opened.root)
      onWorkspaceChange(opened)
    },
    onExport: () => void exportProject(),
    isExporting,
    onPreview: () => {
      const canvas = document.getElementById('cta-export-canvas')
      if (canvas) openHtmlPreview(canvas, renderWorkspaceAssets(project, workspace?.root ?? ''))
    },
    onHtmlExport: async (format) => {
      const canvas = document.getElementById('cta-export-canvas')
      if (!canvas || exportInFlight.current) return
      exportInFlight.current = true
      setSavedLocation('')
      setHtmlExportState(format)
      try {
        const name = validateFilename(draftName ?? project.project.name)
        const exportProject = renderWorkspaceAssets({ ...project, project: { ...project.project, name } }, workspace?.root ?? '')
        const download = format === 'html' ? downloadStandaloneHtml : downloadHtml
        if (workspace) {
          await download(canvas, exportProject, template, async (filename, blob) => {
            const result = await writeWorkspaceExport(workspace.root, filename, blob)
            setSavedLocation(result.path)
            void refreshExports().catch(reportLibraryError)
          })
        } else {
          const file = await chooseExportFile(exportProject, format)
          await download(canvas, exportProject, template, (_filename, blob) => writeExportFile(file, blob))
          setSavedLocation(file.name)
        }
        setHtmlExportState('idle')
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          setHtmlExportState('idle')
          return
        }
        setHtmlExportError(error instanceof Error ? error.message
          : format === 'html' ? 'Unable to create the HTML file.' : 'Unable to create the ZIP package.')
        setHtmlExportState('failed')
      } finally {
        exportInFlight.current = false
      }
    },
    htmlExportState,
    htmlExportError,
  }

  return <div className="studio">
    <SettingsPanel {...settings} area="header" />
    <div className="editor-body">
      <aside className="panel content-panel">
        <details open><summary><img className="studio-icon" src="/work-link-brand/icon_mywork.png" alt="" />{t("Projects")}</summary>
          <label>{t("Open project")}<select value={editing ? '' : activeProjectId}
            disabled={settings.saveStatus === 'saving'} onChange={(event) => void selectProject(event.target.value)}>
            {editing && <option value="">{t("Editing template")}</option>}
            {Object.values(projects).sort((a, b) => b.project.lastModified.localeCompare(a.project.lastModified))
              .map((item) => <option key={item.id} value={item.id}>{item.project.name}</option>)}
          </select></label>
          <label>{t("New project name")}<input value={newName} onChange={(event) => setNewName(event.target.value)} /></label>
          <button type="button" disabled={settings.saveStatus === 'saving'} onClick={() => {
            void useTemplate(blankDesign(project), newName).then(() => setNewName(''))
              .catch((error: unknown) => setSaveError(String(error)))
          }}><img className="studio-icon" src="/work-link-brand/icon_new_project.png" alt="" />{t("Create Project")}</button>
        </details>
        <TemplatePanel templates={templates} workspaceRoot={workspace?.root ?? ''}
          selected={selectedTemplate} onSelect={setSelectedTemplate}
          onImport={(item) => {
            setTemplates((items) => [...items.filter((current) => current.design.id !== item.design.id), item])
            setSelectedTemplate(item.design.id)
          }}
          onBlank={(image, reference) => {
            const design = blankDesign(project)
            if (image && reference) design.metadata.designReference = image
            if (image && !reference) design.assets.background = { src: image }
            void openDesign(design)
          }}
          onSave={saveTemplate}
          onEdit={(original) => { void openDesign(original.design, original) }}
          onApply={editing ? undefined : applyTemplate}
          onUse={useTemplate}
          onExport={async (record) => {
            if (!workspace) return
            const name = validateFilename(record.design.project.name) + '.json'
            await writeWorkspaceExport(workspace.root, name, new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }))
            void refreshExports().catch(reportLibraryError)
          }}
          onUseBuiltIn={async (id, name) => {
            const seed = mockCTAProjects.find((item) => item.template.id === id)
            if (!seed) throw new Error('Built-in template unavailable.')
            await useTemplate(seed, name)
          }}
        />
        <details><summary>{t("Assets")}</summary>
          <label>{t("Logo image reference")}<input value={project.assets.logo?.src ?? ''} placeholder={t("Asset URL or reference")} onChange={(event) => updateProject({ ...project, assets: { ...project.assets, logo: { ...project.assets.logo, src: event.target.value } } })} /></label>
          <label>{t("Background texture reference")}<input value={project.assets.background?.src ?? ''} placeholder={t("Background/texture asset only")} onChange={(event) => updateProject({ ...project, assets: { ...project.assets, background: { ...project.assets.background, src: event.target.value || undefined } } })} /></label>
          <label>{t("Decorative graphic reference")}<input value={project.assets.decorative?.src ?? ''} placeholder={t("Optional visual decoration")} onChange={(event) => updateProject({ ...project, assets: { ...project.assets, decorative: { ...project.assets.decorative, src: event.target.value || undefined } } })} /></label>
          <label>{t("QR image reference")}<input value={project.contact.qrImage?.src ?? ''} placeholder={t("Optional QR image; destination remains separate")} onChange={(event) => updateProject({ ...project, contact: { ...project.contact, qrImage: { ...project.contact.qrImage, src: event.target.value || undefined } } })} /></label>
          <label>{t("Hero image reference")}<input value={project.assets.hero?.src ?? ''} placeholder={t("Asset URL or reference")} onChange={(event) => updateProject({ ...project, assets: { ...project.assets, hero: { ...project.assets.hero, src: event.target.value } } })} /></label>
          {typeof project.metadata.designReference === 'string' && <img style={{ maxWidth: '100%' }} alt={t("Design reference")} src={workspaceAssetUrl(workspace?.root ?? '', project.metadata.designReference)} />}
        </details>
        {libraryError && <p role="alert">{message(libraryError)}</p>}
        <ContentPanel data={project} template={template} workspaceRoot={workspace?.root ?? ''} onChange={updateProject} />
      </aside>
      <Preview data={project} template={template} editHost={editHost} workspaceRoot={workspace?.root ?? ''} onChange={updateProject} />
      <SettingsPanel {...settings} area="right" editHostRef={setEditHost} exportFiles={<>
        {workspace && <button type="button" onClick={() => void refreshExports().catch(reportLibraryError)}>{t("Refresh Workspace exports")}</button>}
        {exports.length > 0 && <ul>{exports.map((file) => <li key={file.name}>
          <button title={file.path} type="button" onClick={() => workspace &&
            void openWorkspaceExport(workspace.root, file.name).catch(reportLibraryError)}>{file.name}</button>
        </li>)}</ul>}
      </>} />
    </div>
  </div>
}

const EditorLayout = () => {
  const { t, message } = useUiLanguage()
  const [root] = useState(readWorkspaceRoot)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [startupError, setStartupError] = useState('')
  const [workspaceVersion, setWorkspaceVersion] = useState(0)
  useEffect(() => {
    if (!root) return
    let active = true
    void openWorkspace(root, loadSavedProjectsLocal()).then((opened) => {
      if (active) setWorkspace(opened)
    }).catch((error: unknown) => {
      if (active) setStartupError(String(error))
    })
    return () => { active = false }
  }, [root])
  if (root && !workspace && !startupError) return <p role="status">{t("Opening Workspace…")}</p>
  return <>
    {startupError && !workspace && <p role="alert">{message(startupError)}{' '}{t("Browser projects are available.")}</p>}
    <Editor key={`${workspace?.root ?? 'browser'}:${workspaceVersion}`} workspace={workspace}
      onWorkspaceChange={(opened) => {
        setWorkspace(opened)
        setWorkspaceVersion((version) => version + 1)
      }} />
  </>
}

export default EditorLayout
