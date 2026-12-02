import { useUiLanguage } from '../../uiLanguage'
import VisualSettings, { TextStyleFields } from '../panels/VisualSettings'
import { isDigitalSignage } from '../../utils/advertising'
import { signageContactSection } from '../../utils/canvasSections'
import { signageKeys, signageLabels, signageText, signageTextStyle } from '../../utils/signageItems'
import { createPortal } from 'react-dom'
import { useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import type { CanvasFrame, CTAProject, SignageItem, SignageItemKey, VisualSection, VisualSectionType } from '../../types/template'
import { section, textStyle } from '../../data/visual/helpers'

type Target = { id: string; part?: SignageItemKey }
type Props = { project: CTAProject; canvasRef: RefObject<HTMLDivElement | null>; tools: HTMLDivElement; editHost: HTMLDivElement | null; onChange: (project: CTAProject) => void }
const limit = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const mobileParts = ['phone', 'qr'] as const
const kinds = { text: 'Text', image: 'Image', hero: 'Video area', contact: 'Contact / QR' } as const
type Kind = keyof typeof kinds

const frameFrom = (element: Element, parent: Element) => {
  const box = element.getBoundingClientRect()
  const bounds = parent.getBoundingClientRect()
  if (!bounds.width || !bounds.height || !box.width || !box.height) return null
  return {
    x: 100 * (box.left - bounds.left) / bounds.width,
    y: 100 * (box.top - bounds.top) / bounds.height,
    width: 100 * box.width / bounds.width,
    height: 100 * box.height / bounds.height,
  }
}

export default function CanvasEditing({ project, canvasRef, tools, editHost, onChange }: Props) {
  const { t, message: translateMessage } = useUiLanguage()
  const [target, setTarget] = useState<Target | null>(null)
  const [kind, setKind] = useState<Kind>('text')
  const [outline, setOutline] = useState<CanvasFrame | null>(null)
  const [message, setMessage] = useState('')
  const drag = useRef<{ x: number; y: number; frame: CanvasFrame; width: number; height: number; resize: boolean } | null>(null)
  const signage = isDigitalSignage(project)
  const parts = signage ? signageKeys : mobileParts
  const sections = project.visual.sections.filter((item) => !signage || item.type !== 'actions')
  const contactSection = signage ? signageContactSection(project) : undefined
  const fallbackContact = contactSection && !sections.includes(contactSection) ? contactSection : undefined
  if (fallbackContact) sections.push(fallbackContact)
  const selected = sections.find((item) => item.id === target?.id)
  const part = parts.find((item) => item === target?.part)
  const signagePart = signage ? part : undefined
  const itemStyle = signagePart ? project.contact.signage?.[signagePart] : undefined
  const field = target?.part === 'phone' ? 'phoneFrame' : target?.part === 'qr' ? 'qrFrame' : 'frame'

  const findElement = () => {
    if (!target || !selected || !canvasRef.current) return null
    const element = [...canvasRef.current.querySelectorAll<HTMLElement>('[data-section-id]')]
      .find((item) => item.dataset.sectionId === target.id)
    return target.part ? element?.querySelector<HTMLElement>('[data-canvas-part="' + target.part + '"]') ?? null : element ?? null
  }

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const element = findElement()
    if (!canvas || !element) { setOutline(null); return }
    const sync = () => {
      const next = frameFrom(element, canvas)
      setOutline((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(canvas.parentElement ?? canvas)
    observer.observe(element)
    return () => observer.disconnect()
  })

  const changeSection = (patch: Partial<VisualSection>) => {
    if (!selected) return
    onChange({ ...project, visual: { ...project.visual, sections: project.visual.sections.map((item) =>
      item.id === selected.id ? { ...item, ...patch } : item) } })
  }

  const changeSignageItem = (patch: Partial<SignageItem>) => {
    if (!signagePart) return
    onChange({ ...project, contact: { ...project.contact, signage: {
      ...project.contact.signage, [signagePart]: { ...itemStyle, ...patch },
    } } })
  }

  const add = (type: VisualSectionType) => {
    setMessage('')
    if ((type === 'contact' || type === 'hero') && project.visual.sections.some((item) => item.type === type)) {
      const existing = project.visual.sections.find((item) => item.type === type)!
      setTarget({ id: existing.id })
      setMessage(type === 'hero' ? 'This project already has a video area.' : 'This project already has a contact area.')
      return
    }
    const id = crypto.randomUUID()
    const item = section(id, type, project.visual.sections.length, 0, 'transparent', {
      padding: [0, 0, 0, 0], textStyles: { body: textStyle(44, 600, '#202636') },
    })
    item.frame = { x: 10, y: 10, width: type === 'text' ? 60 : 80, height: type === 'text' ? 12 : 35 }
    if (type === 'text') item.contentKey = id
    const locale = project.locale
    const sectionContent = type === 'text'
      ? { ...project.sectionContent, [locale]: { ...project.sectionContent[locale], [id]: { title: 'Text' } } }
      : project.sectionContent
    onChange({ ...project, sectionContent, visual: { ...project.visual, sections: [...project.visual.sections, item] } })
    setTarget({ id })
  }

  const setFrame = (frame: CanvasFrame) => {
    const width = limit(frame.width, 2, 100)
    const height = limit(frame.height, 2, 100)
    const next = { x: limit(frame.x, 0, 100 - width), y: limit(frame.y, 0, 100 - height), width, height }
    if (signagePart) changeSignageItem({ frame: next })
    else changeSection({ [field]: next })
  }

  const startDrag = (event: PointerEvent<HTMLElement>, resize: boolean) => {
    if (event.button !== 0) return
    event.stopPropagation()
    const element = findElement()
    const parent = target?.part ? element?.offsetParent : canvasRef.current
    if (!element || !parent) return
    const frame = frameFrom(element, parent)
    const bounds = parent.getBoundingClientRect()
    if (!frame) return
    drag.current = { x: event.clientX, y: event.clientY, frame, width: bounds.width, height: bounds.height, resize }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const active = drag.current
    if (!active) return
    const dx = (event.clientX - active.x) * 100 / active.width
    const dy = (event.clientY - active.y) * 100 / active.height
    const { x, y, width, height } = active.frame
    setFrame(active.resize ? { x, y, width: limit(width + dx, 2, 100 - x), height: limit(height + dy, 2, 100 - y) }
      : { x: x + dx, y: y + dy, width, height })
  }

  const element = findElement()
  const boundsParent = target?.part ? element?.offsetParent : canvasRef.current
  const legacyFrame = !signagePart || signagePart === 'phone' || signagePart === 'qr' ? selected?.[field] : undefined
  const currentFrame = itemStyle?.frame ?? legacyFrame ?? (outline && element && boundsParent ? frameFrom(element, boundsParent) : null)
  const locale = project.locale
  const selectTarget = (value: string) => {
    const [id, part] = value.split(':')
    setTarget(id ? { id, part: parts.find((item) => item === part) } : null)
  }
  const stopDrag = () => { drag.current = null }

  return <>
    <div className="canvas-edit-surface" onPointerDown={(event) => {
      const stack = document.elementsFromPoint(event.clientX, event.clientY)
      const hit = stack.find((item) => canvasRef.current?.contains(item) && item.closest('[data-section-id]'))
      const id = hit?.closest<HTMLElement>('[data-section-id]')?.dataset.sectionId
      const part = hit?.closest<HTMLElement>('[data-canvas-part]')?.dataset.canvasPart
      setTarget(id ? { id, part: parts.find((item) => item === part) } : null)
    }}>
      {outline && <div className="canvas-edit-outline" style={{ left: outline.x + '%', top: outline.y + '%', width: outline.width + '%', height: outline.height + '%' }}
        onPointerDown={(event) => startDrag(event, false)} onPointerMove={move} onLostPointerCapture={stopDrag}>
        <button type="button" aria-label={t("Resize selected component")} onPointerDown={(event) => startDrag(event, true)}
          onPointerMove={(event) => { event.stopPropagation(); move(event) }} onLostPointerCapture={stopDrag} />
      </div>}
    </div>
    {createPortal(<div className="canvas-edit-tools">
      <label>{t("Component type")}{' '}<select value={kind} onChange={(event) => setKind(event.target.value as Kind)}>
        {Object.entries(kinds).map(([type, label]) => <option key={type} value={type}>{t(label)}</option>)}
      </select></label>
      <button type="button" onClick={() => add(kind)}>{t("Add Component")}</button>
      <label>{t("Selected component")}{' '}<select value={target ? target.id + (target.part ? ':' + target.part : '') : ''}
        onChange={(event) => selectTarget(event.target.value)}>
        <option value="">{t("None")}</option>
        {sections.map((item, index) => <optgroup label={t('Component {number}', { number: index + 1 })} key={item.id}>
          {item !== fallbackContact && <option value={item.id}>{t(item.type)}</option>}
          {item.type === 'contact' && parts.map((part) => <option key={part} value={item.id + ':' + part}>{t(signage ? signageLabels[part] : part)}</option>)}
        </optgroup>)}
      </select></label>
      {message && <p role="status">{translateMessage(message)}</p>}
    </div>, tools)}
    {editHost && selected && createPortal(<>
      <h3>{t(part ? signageLabels[part] : selected.type)}</h3>
      {currentFrame && <div className="control-grid">{(['x', 'y', 'width', 'height'] as const).map((key) => <label key={key}>{key === 'x' ? 'X' : key === 'y' ? 'Y' : key === 'width' ? t("Width") : t("Height")} (%)
        <input type="number" step="0.1" value={Number(currentFrame[key].toFixed(1))} onChange={(event) => {
          if (Number.isFinite(event.target.valueAsNumber)) setFrame({ ...currentFrame, [key]: event.target.valueAsNumber })
        }} /></label>)}</div>}
      {signagePart && <>
        <label className="checkbox-label"><input type="checkbox" checked={itemStyle?.visible ?? (signagePart === 'phone' || signagePart === 'qr')}
          onChange={(event) => changeSignageItem({ visible: event.target.checked })} />{t('Show on signage')}</label>
        <label>{t('Signage display text')}<input value={itemStyle?.text?.[locale] ?? ''}
          placeholder={signagePart === 'qr' ? project.labels[locale].qrLabel : signageText(project, signagePart) ?? ''}
          onChange={(event) => changeSignageItem({ text: { ...itemStyle?.text, [locale]: event.target.value } })} /></label>
        <TextStyleFields value={signageTextStyle(project, selected, signagePart)} fontRole
          onChange={(patch) => changeSignageItem({ style: { ...itemStyle?.style, ...patch } })} />
      </>}
      {!signage && target?.part === 'phone' && <label>{t("Phone font size")}{' '}<input type="number" min={1} max={300}
        value={selected?.phoneFontSize ?? selected?.style.textStyles.body?.fontSize ?? 32}
        onChange={(event) => { if (Number.isFinite(event.target.valueAsNumber)) changeSection({ phoneFontSize: limit(event.target.valueAsNumber, 1, 300) }) }} /></label>}
      {selected?.type === 'text' && selected.contentKey && <label>{t("Text")}{' '}<input
        value={project.sectionContent[locale][selected.contentKey]?.title ?? ''}
        onChange={(event) => onChange({ ...project, sectionContent: { ...project.sectionContent,
          [locale]: { ...project.sectionContent[locale], [selected.contentKey!]: { title: event.target.value } } } })} /></label>}
      {selected?.type === 'image' && <label>{t("Image file")}{' '}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => {
        const file = event.target.files?.[0]
        if (!file || !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) return
        const reader = new FileReader()
        reader.onload = () => changeSection({ image: { src: String(reader.result), alt: file.name } })
        reader.readAsDataURL(file)
      }} /></label>}
      {target?.part === 'qr' && <p>{t("QR destination is in CTA / Contact. QR image is in Assets.")}</p>}
      {!target?.part && <VisualSettings key={selected.id} data={project} selected={selected} onChange={onChange} />}
    </>, editHost)}
  </>
}
