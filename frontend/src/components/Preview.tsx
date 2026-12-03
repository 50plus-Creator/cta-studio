import type { CTAProject, CTATemplateDefinition } from '../types/template'
import CanvasWorkspace from './canvas/CanvasWorkspace'

type Props = { data: CTAProject; template: CTATemplateDefinition; editHost: HTMLDivElement | null; workspaceRoot: string; onChange: (project: CTAProject) => void }

const Preview = ({ data, template, editHost, workspaceRoot, onChange }: Props) => <CanvasWorkspace project={data} template={template} editHost={editHost} workspaceRoot={workspaceRoot} onChange={onChange} />

export default Preview
