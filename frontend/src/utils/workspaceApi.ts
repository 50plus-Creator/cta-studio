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
