import { useUiLanguage } from '../../uiLanguage'
import type { ActionType, CTAProject, CTATemplateDefinition, MetadataValue, ProjectType, SemanticIconName } from '../../types/template'
import { projectFieldDefinitions } from '../../data/templates'
import AIGeneratePanel from '../ai/AIGeneratePanel'
import MediaPanel from './MediaPanel'
import { actionHref, actionTypes } from '../../utils/actionLinks'
import { isDigitalSignage, signagePhone } from '../../utils/advertising'

type Props = { data: CTAProject; template: CTATemplateDefinition; workspaceRoot: string; onChange: (data: CTAProject) => void }

const projectTypes: Record<ProjectType, string> = {
  'real-estate': 'Real estate',
  education: 'Education',
  youtube: 'YouTube',
  'social-media': 'Social media',
  'business-promotion': 'Business promotion',
  generic: 'General',
}

const ContentPanel = ({ data, template, workspaceRoot, onChange }: Props) => {
  const { t } = useUiLanguage()
  const fields = projectFieldDefinitions[data.project.projectType] ?? []
  const locale = data.locale
  const content = data.content[locale]
  const signage = isDigitalSignage(data)
  const update = <K extends keyof CTAProject>(key: K, value: CTAProject[K]) => onChange({ ...data, [key]: value })
  const updateContent = (patch: Partial<typeof content>) => update('content', { ...data.content, [locale]: { ...content, ...patch } })
  const updateMetadata = (key: string, value: MetadataValue) => update('metadata', { ...data.metadata, [key]: value })

  return (
    <>
      <details><summary>{t("Content")}</summary>
      <section>
        <strong>{t("Brand")}</strong>
        <label>{t("Brand wordmark")}<input value={data.brand.wordmark ?? ''} placeholder={t("Uses localized brand name when empty")} onChange={(event) => update('brand', { ...data.brand, wordmark: event.target.value || undefined })} /></label>
        <label>{t("Localized brand name")}<input value={data.brand.displayNames[locale]} onChange={(event) => update('brand', { ...data.brand, displayNames: { ...data.brand.displayNames, [locale]: event.target.value } })} /></label>
        <label>{t("Tagline")}<input value={data.brand.taglines[locale]} onChange={(event) => update('brand', { ...data.brand, taglines: { ...data.brand.taglines, [locale]: event.target.value } })} /></label>
      </section>
      <section>
        <strong>{t("Main content")}</strong>
        <label>{t("Headline")}<input value={content.headline} onChange={(event) => updateContent({ headline: event.target.value })} /></label>
        <label>{t("Message")}<textarea value={content.message} onChange={(event) => updateContent({ message: event.target.value })} /></label>
        <label>{t('Features')}{' '}{t("(one per line)")}<textarea value={content.features.join('\n')} onChange={(event) => updateContent({ features: event.target.value.split('\n') })} /></label>
      </section>
      {data.visual.sections.filter((section) => section.contentKey).map((section) => {
        const key = section.contentKey!
        const copy = data.sectionContent[locale][key]
        if (!copy) return null
        const updateCopy = (patch: Partial<typeof copy>) => update('sectionContent', { ...data.sectionContent, [locale]: { ...data.sectionContent[locale], [key]: { ...copy, ...patch } } })
        return <section className="template-copy-section" key={section.id}><strong>{t(section.type)} · {section.variant && t(section.variant)}</strong><label>{t("Eyebrow")}<input value={copy.eyebrow ?? ''} onChange={(event) => updateCopy({ eyebrow: event.target.value })} /></label><label>{t("Title")}<input value={copy.title ?? ''} onChange={(event) => updateCopy({ title: event.target.value })} /></label>{copy.items?.map((item, index) => <div className="action-fields" key={`${item.title}-${index}`}><label>{t("Item")}{' '}{index + 1}<input value={item.title} onChange={(event) => updateCopy({ items: copy.items?.map((current, itemIndex) => itemIndex === index ? { ...current, title: event.target.value } : current) })} /></label><label>{t("Description")}<input value={item.text ?? ''} onChange={(event) => updateCopy({ items: copy.items?.map((current, itemIndex) => itemIndex === index ? { ...current, text: event.target.value } : current) })} /></label></div>)}</section>
      })}
      </details>
      <details><summary>{t("Media")}</summary><MediaPanel key={data.id} data={data} workspaceRoot={workspaceRoot} onChange={onChange} /></details>
      <details><summary>{t("CTA / Contact")}</summary>
      {!signage && <section>
        <strong>{t("CTA actions")}</strong>
        {data.actions.map((action, index) => {
          const actionContent = action.content[locale]
          const updateAction = (patch: Partial<typeof actionContent>) => update('actions', data.actions.map((item) => item.id === action.id ? { ...item, content: { ...item.content, [locale]: { ...actionContent, ...patch } } } : item))
          const updateActionVisual = (patch: Partial<typeof action>) => update('actions', data.actions.map((item) => item.id === action.id ? { ...item, ...patch } : item))
          const isPhone = action.actionType === 'phone' || action.actionType === 'sms'
          const isEmail = action.actionType === 'email'
          const destinationLabel = isPhone ? 'Call destination number' : isEmail ? 'Email address' : action.actionType === 'kakao' || action.id === 'kakao' ? 'KakaoTalk URL' : action.actionType === 'booking' || action.id === 'visit' ? 'Booking URL' : action.actionType === 'purchase' || action.id === 'purchase' ? 'Purchase URL' : 'Action {number} URL'
          const invalidDestination = Boolean(action.target?.trim()) && !actionHref(action)
          return <div className="action-fields" key={action.id}>
            <label>{t("Action")}{' '}{index + 1}<input value={actionContent.label} onChange={(event) => updateAction({ label: event.target.value })} /></label>
            <label>{t("Action")}{' '}{index + 1}{' '}{t("type")}<select value={action.actionType} onChange={(event) => updateActionVisual({ actionType: event.target.value as ActionType })}>
              {!actionTypes[action.actionType] && <option value={action.actionType}>{t(action.actionType)}</option>}
              {Object.entries(actionTypes).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select></label>
            <label className="checkbox-label"><input type="checkbox" checked={!action.hidden} onChange={(event) => updateActionVisual({ hidden: !event.target.checked })} />{t("Show action")}{' '}{index + 1}</label>
            <label>{t("Action")}{' '}{index + 1}{' '}{t("color")}<input type="color" value={action.color ?? data.visual.sections.find((section) => section.type === 'actions')?.style.actionCards?.[action.style].background ?? '#142f4c'} onChange={(event) => updateActionVisual({ color: event.target.value })} /></label>
            <label>{t("Subtitle")}<input value={actionContent.subtitle ?? ''} onChange={(event) => updateAction({ subtitle: event.target.value })} /></label>{actionTypes[action.actionType] && <>
            <label>{t(destinationLabel, { number: index + 1 })}<input type={isPhone ? 'tel' : isEmail ? 'text' : 'url'} value={action.target ?? ''} aria-invalid={invalidDestination} aria-describedby={invalidDestination ? `destination-${action.id}-error` : undefined} onChange={(event) => updateActionVisual({ target: event.target.value })} /></label>
            {invalidDestination && <small id={`destination-${action.id}-error`}>{t("Enter a valid destination to enable this CTA. Sample destinations are disabled.")}</small>}
          </>}<label>{t("Semantic icon")}<select value={action.icon?.name ?? 'link'} onChange={(event) => updateActionVisual({ icon: { ...action.icon, name: event.target.value as SemanticIconName } })}><option value="phone">{t("Phone")}</option><option value="chat">{t("Chat")}</option><option value="calendar">{t("Calendar")}</option><option value="shopping-bag">{t("Shopping bag")}</option><option value="monitor">{t("Monitor")}</option><option value="support">{t("Support")}</option><option value="mail">{t("Mail")}</option><option value="link">{t("Link")}</option></select></label><label>{t("Custom icon reference")}<input value={action.icon?.src ?? ''} placeholder={t("Optional asset URL or reference")} onChange={(event) => updateActionVisual({ icon: { ...action.icon, src: event.target.value || undefined } })} /></label><label>{t("Visual style")}<select value={action.style} onChange={(event) => updateActionVisual({ style: event.target.value as typeof action.style })}><option value="primary">{t("Primary")}</option><option value="secondary">{t("Secondary")}</option><option value="tertiary">{t("Tertiary")}</option></select></label></div>
        })}
      </section>}
      <section>
        <strong>{t("Contact")}</strong>
        {signage && <small>{t('Select a signage item in Edit Canvas to change its display text or visibility.')}</small>}
        {signage && <label>{t("Ad display phone number")}<input type="tel" value={data.contact.phone ?? ''} placeholder={signagePhone(data)} onChange={(event) => update('contact', { ...data.contact, phone: event.target.value })} /></label>}
        {!signage && template.editor.contactFields.filter((field) => field !== 'qrDestination').map((field) => {
          const rawValue = data.contact[field]
          const value = field === 'location' && typeof rawValue === 'object' ? rawValue[locale] : String(rawValue ?? '')
          const label = field === 'phone' ? 'Ad display phone number' : field[0].toUpperCase() + field.slice(1)
          const updateContact = (nextValue: string) => field === 'location'
            ? update('contact', { ...data.contact, location: { ko: '', en: '', ja: '', ...data.contact.location, [locale]: nextValue } })
            : update('contact', { ...data.contact, [field]: nextValue })
          return <label key={field}>{t(label)}<input value={value} onChange={(event) => updateContact(event.target.value)} /></label>
        })}
        {(signage || data.visual.sections.some((section) => section.type === 'contact')) && <>
          <label>{t("Information title")}<input value={data.contact.title?.[locale] ?? ''} onChange={(event) => update('contact', { ...data.contact, title: { ko: '', en: '', ja: '', ...data.contact.title, [locale]: event.target.value } })} /></label>
          <label>{t("Information text")}<textarea value={data.contact.description?.[locale] ?? ''} onChange={(event) => update('contact', { ...data.contact, description: { ko: '', en: '', ja: '', ...data.contact.description, [locale]: event.target.value } })} /></label>
          <label>{t("QR destination")}<input type="url" value={data.contact.qrDestination ?? ''} onChange={(event) => update('contact', { ...data.contact, qrDestination: event.target.value, qrImage: undefined })} /></label>
        </>}
      </section>
      </details>
      <details><summary>{t("AI Generate")}</summary><AIGeneratePanel data={data} onApply={onChange} /></details>
      <details><summary>{t("Project properties")}</summary>
      <section className="metadata-section">
        <label>{t('Project field')}<select aria-label={t('Project field')} value={data.project.projectType} onChange={(event) =>
          update('project', { ...data.project, projectType: event.target.value as ProjectType })
        }>
          {Object.entries(projectTypes).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
        </select></label>
        {fields.length > 0
          ? <strong>{t('Field-specific properties')}</strong>
          : <p>{t('No properties are defined for this project field.')}</p>}
        {fields.map((field) => {
          const value = data.metadata[field.key]
          const displayValue = Array.isArray(value) ? value.join('\n') : String(value ?? '')
          return field.type === 'list' ? <label key={field.key}>{t(field.label)}<textarea value={displayValue} onChange={(event) => updateMetadata(field.key, event.target.value.split('\n'))} /></label> : <label key={field.key}>{t(field.label)}<input value={displayValue} onChange={(event) => updateMetadata(field.key, event.target.value)} /></label>
        })}
      </section>
      </details>
    </>
  )
}

export default ContentPanel
