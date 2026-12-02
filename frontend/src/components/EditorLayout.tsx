import { useCallback, useEffect, useRef, useState } from 'react'
import Preview from './Preview'
import ContentPanel from './panels/ContentPanel'
import SettingsPanel from './panels/SettingsPanel'
import { mockCTAProjects } from '../data/projects'
import christmasJewelryProject from '../data/projects/christmasJewelryProject'
import { getTemplateDefinition } from '../data/templates'
import type { CTAProject } from '../types/template'
import { exportCanvasToPng } from '../utils/exportCanvas'
import { chooseExportFile, downloadHtml, downloadStandaloneHtml, openHtmlPreview, writeExportFile } from '../utils/exportHtml'
import { loadProjectLocal, loadProjectsLocal, loadSavedProjectsLocal, saveProjectLocal } from '../utils/projectStorage'
import { defaultWorkspace, openWorkspace, readWorkspaceRoot, rememberWorkspace, writeWorkspaceExport, writeWorkspaceProject } from '../utils/workspaceApi'
import type { Workspace } from '../utils/workspaceApi'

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
  const project = projects[activeProjectId]
  const template = getTemplateDefinition(project.template.id, project.template.version)

  useEffect(() => {
    document.documentElement.lang = project.locale
  }, [project.locale])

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
    const name = (draftName ?? project.project.name).trim()
    if (!name) {
      setSaveError('Enter a project name.')
      return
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
      setSavedLocation('')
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
        setSavedLocation(saved.path)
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

  const saveProjectAs = async () => {
    const name = validatedName(true)
    if (name === undefined) return
    const copy = structuredClone(projectsRef.current[activeProjectId])
    copy.id = crypto.randomUUID()
    copy.project.name = name
    if (workspace) {
      clearAutoSave()
      setSavedLocation('')
      setSaveStatuses((status) => ({ ...status, [activeProjectId]: 'saving' }))
      try {
        if (dirtyProjects[activeProjectId]) await writeProject(projectsRef.current[activeProjectId], true)
        copy.project.lastModified = new Date().toISOString()
        const saved = await writeProject(copy, false, true)
        savedWorkspaceProjects.current.set(copy.id, copy)
        projectsRef.current = { ...projectsRef.current, [copy.id]: copy }
        setProjects(projectsRef.current)
        setSavedLocation(saved.path)
        activateProject(copy.id)
      } catch (error) {
        setSaveError(String(error))
      } finally {
        setSaveStatuses((status) => ({ ...status, [activeProjectId]: dirtyProjects[activeProjectId] ? 'dirty' : 'saved' }))
      }
      return
    }
    const savedProject = saveProjectLocal(copy)
    if (!savedProject) {
      setSaveError('Unable to save the new project locally.')
      return
    }
    clearAutoSave()
    projectsRef.current = { ...projectsRef.current, [savedProject.id]: savedProject }
    setProjects(projectsRef.current)
    activateProject(savedProject.id)
  }

  const selectProject = async (projectId: string) => {
    if (projectId === activeProjectId) return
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
    activateProject(projectId)
  }

  const exportProject = async () => {
    const exportCanvas = document.getElementById('cta-export-canvas')
    const currentProject = projectsRef.current[activeProjectId]
    if (!exportCanvas || !currentProject || currentProject.outputSettings.format !== 'png' || isExporting) return

    setIsExporting(true)
    await exportCanvasToPng(exportCanvas, currentProject)
    setIsExporting(false)
  }

  useEffect(() => {
    if (!dirtyProjects[activeProjectId]) return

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
  }, [activeProjectId, dirtyProjects, persistProject, project, workspace, writeProject])

  useEffect(() => () => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current)
    Object.values(savedStatusTimers.current).forEach(clearTimeout)
  }, [])

  return (
    <div className="editor-body">
      <ContentPanel data={project} template={template} onChange={updateProject} />
      <Preview data={project} template={template} />
      <SettingsPanel
        data={project}
        template={template}
        projects={Object.values(projects)}
        onProjectSelect={selectProject}
        onChange={updateProject}
        onSave={saveProject}
        onSaveAs={saveProjectAs}
        projectName={draftName ?? project.project.name}
        onProjectNameChange={(name) => {
          setDraftName(name)
          setSaveError('')
        }}
        saveError={saveError}
        saveStatus={saveStatuses[activeProjectId] === 'saving' ? 'saving'
          : dirtyProjects[activeProjectId] || (draftName !== null && draftName !== project.project.name) ? 'dirty'
            : saveStatuses[activeProjectId] ?? 'saved'}
        workspaceRoot={workspace?.root ?? ''}
        savedLocation={savedLocation}
        onOpenWorkspace={async (root) => {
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
        }}
        onExport={exportProject}
        isExporting={isExporting}
        onPreview={() => {
          const canvas = document.getElementById('cta-export-canvas')
          if (canvas) openHtmlPreview(canvas, project)
        }}
        onHtmlExport={async (format) => {
          const canvas = document.getElementById('cta-export-canvas')
          if (!canvas || exportInFlight.current) return
          exportInFlight.current = true
          setSavedLocation('')
          setHtmlExportState(format)
          try {
            const name = (draftName ?? project.project.name).trim()
            if (!name) throw new Error('Enter a project name.')
            const exportProject = { ...project, project: { ...project.project, name } }
            const download = format === 'html' ? downloadStandaloneHtml : downloadHtml
            if (workspace) {
              await download(canvas, exportProject, template, async (filename, blob) => {
                const result = await writeWorkspaceExport(workspace.root, filename, blob)
                setSavedLocation(result.path)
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
        }}
        htmlExportState={htmlExportState}
        htmlExportError={htmlExportError}
      />
    </div>
  )
}

const EditorLayout = () => {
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
  if (root && !workspace && !startupError) return <p role="status">Opening Workspace…</p>
  return <>
    {startupError && !workspace && <p role="alert">{startupError} Browser projects are available.</p>}
    <Editor key={`${workspace?.root ?? 'browser'}:${workspaceVersion}`} workspace={workspace}
      onWorkspaceChange={(opened) => {
        setWorkspace(opened)
        setWorkspaceVersion((version) => version + 1)
      }} />
  </>
}

export default EditorLayout
