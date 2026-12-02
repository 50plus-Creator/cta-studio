import type { CTAProject, CTATemplateDefinition } from '../types/template'
import CanvasWorkspace from './canvas/CanvasWorkspace'

type Props = { data: CTAProject; template: CTATemplateDefinition; editHost: HTMLDivElement | null; onChange: (project: CTAProject) => void }

const Preview = ({ data, template, editHost, onChange }: Props) => <CanvasWorkspace project={data} template={template} editHost={editHost} onChange={onChange} />

export default Preview
