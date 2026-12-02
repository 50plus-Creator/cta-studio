import { useUiLanguage } from '../../uiLanguage'
import { useState } from 'react'
import type { CTAProject, TextStyle, TextStyleRole, VisualSection } from '../../types/template'

type Props = { data: CTAProject; selected: VisualSection; onChange: (data: CTAProject) => void }
const roles: TextStyleRole[] = ['eyebrow', 'headline', 'supporting', 'body', 'caption', 'ctaLabel', 'ctaSubtitle']

export function TextStyleFields({ value, onChange, fontRole = false }: {
  value: TextStyle; onChange: (patch: Partial<TextStyle>) => void; fontRole?: boolean;
}) {
  const { t } = useUiLanguage()
  return <>
    {fontRole && <label>{t('Font')}<select value={value.fontRole} onChange={(event) => onChange({ fontRole: event.target.value as TextStyle['fontRole'] })}>
      <option value="headingFont">{t('Heading font')}</option>
      <option value="bodyFont">{t('Body font')}</option>
    </select></label>}
    <div className="control-grid"><label>{t("Font size")}<input type="number" value={value.fontSize} onChange={(event) => onChange({ fontSize: Number(event.target.value) })} /></label><label>{t("Alignment")}<select value={value.textAlign ?? 'left'} onChange={(event) => onChange({ textAlign: event.target.value as 'left' | 'center' | 'right' })}><option value="left">{t("Left")}</option><option value="center">{t("Center")}</option><option value="right">{t("Right")}</option></select></label><label>{t("Weight")}<input type="number" step="100" value={value.fontWeight} onChange={(event) => onChange({ fontWeight: Number(event.target.value) })} /></label></div><label>{t("Text color")}<div className="color-field"><input type="color" value={value.color} onChange={(event) => onChange({ color: event.target.value })} /><input value={value.color} onChange={(event) => onChange({ color: event.target.value })} /></div></label>
  </>
}

const VisualSettings = ({ data, selected, onChange }: Props) => {
  const { t } = useUiLanguage()
  const [role, setRole] = useState<TextStyleRole>('headline')
  const activeRole = selected.style.textStyles[role] ? role : (Object.keys(selected.style.textStyles)[0] as TextStyleRole | undefined)
  const textStyle = activeRole ? selected.style.textStyles[activeRole] : undefined
  const updateSection = (updater: (section: VisualSection) => VisualSection) => onChange({ ...data, visual: { ...data.visual, sections: data.visual.sections.map((section) => section.id === selected.id ? updater(section) : section) } })
  const updateLayout = (patch: Partial<VisualSection['layout']>) => updateSection((section) => ({ ...section, layout: { ...section.layout, ...patch } }))
  const updateStyle = (patch: Partial<VisualSection['style']>) => updateSection((section) => ({ ...section, style: { ...section.style, ...patch } }))
  const updateTextStyle = (patch: Partial<NonNullable<typeof textStyle>>) => activeRole && textStyle && updateStyle({ textStyles: { ...selected.style.textStyles, [activeRole]: { ...textStyle, ...patch } } })

  return <>
    <label className="checkbox-label"><input type="checkbox" checked={selected.visible} onChange={(event) => updateSection((section) => ({ ...section, visible: event.target.checked }))} />{t("Section visible")}</label>
    <div className="control-grid">
      <label>{selected.frame ? t("Flow height") : t("Section height")}<input type="number" value={selected.layout.minHeight}
        onChange={(event) => updateLayout({ minHeight: Number(event.target.value) })} /></label>
      {selected.type !== 'hero' && <>
        {selected.type !== 'image' && selected.type !== 'text' && <label>{t("Gap")}<input type="number" value={selected.layout.gap}
          onChange={(event) => updateLayout({ gap: Number(event.target.value) })} /></label>}
        <label>{t("Top padding")}<input type="number" value={selected.layout.padding.top}
          onChange={(event) => updateLayout({ padding: { ...selected.layout.padding, top: Number(event.target.value) } })} /></label>
        <label>{t("Bottom padding")}<input type="number" value={selected.layout.padding.bottom}
          onChange={(event) => updateLayout({ padding: { ...selected.layout.padding, bottom: Number(event.target.value) } })} /></label>
      </>}
      <label>{t("Section radius")}<input type="number" value={selected.style.radius ?? 0}
        onChange={(event) => updateStyle({ radius: Number(event.target.value) })} /></label>
    </div>
    <label>{t("Section background")}<div className="color-field"><input type="color" value={selected.style.background} onChange={(event) => updateStyle({ background: event.target.value })} /><input value={selected.style.background} onChange={(event) => updateStyle({ background: event.target.value })} /></div></label>
    {textStyle && <>
    {roles.filter((item) => selected.style.textStyles[item]).length > 1 && <label>{t("Text style role")}<select value={activeRole ?? ''} onChange={(event) => setRole(event.target.value as TextStyleRole)}>{roles.filter((item) => selected.style.textStyles[item]).map((item) => <option value={item} key={item}>{t(item)}</option>)}</select></label>}
    <TextStyleFields value={textStyle} onChange={updateTextStyle} />
    <details><summary>{t("Project fonts")}</summary>
    <label>{t("Heading font")}<input value={data.brand.typography.headingFont.family} onChange={(event) => onChange({ ...data, brand: { ...data.brand, typography: { ...data.brand.typography, headingFont: { ...data.brand.typography.headingFont, family: event.target.value } } } })} /></label>
    <label>{t("Body font")}<input value={data.brand.typography.bodyFont.family} onChange={(event) => onChange({ ...data, brand: { ...data.brand, typography: { ...data.brand.typography, bodyFont: { ...data.brand.typography.bodyFont, family: event.target.value } } } })} /></label>
    {(['headingFont', 'bodyFont'] as const).map((role) => <label key={role}>{role === 'headingFont' ? t("Heading font URL") : t("Body font URL")}<input value={data.brand.typography[role].url ?? ''} onChange={(event) => {
      const url = event.target.value
      onChange({ ...data, brand: { ...data.brand, typography: { ...data.brand.typography, [role]: { ...data.brand.typography[role], url, source: url ? 'asset' : 'system' } } } })
    }} /></label>)}
    </details>
    </>}
    {selected.itemVisuals?.map((item, index) => <label key={`${selected.id}-visual-${index}`}>{t("Item")}{' '}{index + 1}{' '}{t("image reference")}<input value={item.image?.src ?? ''} placeholder={t("Optional audience/feature image")} onChange={(event) => updateSection((section) => ({ ...section, itemVisuals: section.itemVisuals?.map((current, itemIndex) => itemIndex === index ? { ...current, image: { ...current.image, src: event.target.value || undefined } } : current) }))} /></label>)}
  </>
}

export default VisualSettings
