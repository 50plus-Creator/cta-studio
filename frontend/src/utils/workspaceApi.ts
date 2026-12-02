import type { CTAProject } from '../types/template'

const endpoint = 'http://127.0.0.1:8100/api/workspace'
const preference = 'cta-studio:workspace'

export type Workspace = { root: string; projects: CTAProject[]; drafts: CTAProject[] }
export type WorkspaceFile = { name: string; path: string }

export const readWorkspaceRoot = () => {
  try { return localStorage.getItem(preference) ?? '' } catch { return '' }
}

export const rememberWorkspace = (root: string) => localStorage.setItem(preference, root)

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(endpoint + path, options)
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(typeof error?.detail === 'string' ? error.detail : 'Workspace request failed.')
  }
  return response.json()
}

const post = (body: object) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

export const defaultWorkspace = () => request<{ root: string }>('/default')
export const openWorkspace = (root: string, projects: CTAProject[]) =>
  request<Workspace>('/open', post({ root, projects }))
export const writeWorkspaceProject = (root: string, project: CTAProject, options?: { draft?: boolean; create?: boolean; previous?: CTAProject }) =>
  request<WorkspaceFile>('/project', post({ root, project, ...options }))

export const writeWorkspaceExport = (root: string, name: string, blob: Blob) =>
  request<WorkspaceFile>('/export?' + new URLSearchParams({ root, name }), { method: 'POST', body: blob })

export type WorkspaceTemplate = { version: 1; design: CTAProject }

export const listWorkspaceTemplates = (root: string) =>
  request<WorkspaceTemplate[]>('/templates?' + new URLSearchParams({ root }))
export const saveWorkspaceTemplate = (root: string, template: WorkspaceTemplate, previous?: WorkspaceTemplate) =>
  request<WorkspaceTemplate>('/templates', post({ root, template, previous }))
export const listWorkspaceExports = (root: string) =>
  request<WorkspaceFile[]>('/exports?' + new URLSearchParams({ root }))
export const openWorkspaceExport = async (root: string, name: string) => {
  const response = await fetch(endpoint + '/export-file?' + new URLSearchParams({ root, name }))
  if (!response.ok) throw new Error('Unable to access the Workspace export.')
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
