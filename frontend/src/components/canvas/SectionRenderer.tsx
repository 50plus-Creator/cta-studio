import type { CSSProperties, ReactNode } from 'react'
import type { CanvasFrame, CTAProject, CTATemplateDefinition, LocalizedSectionContent, SignageItemKey, TextStyle, TextStyleRole, VisualSection } from '../../types/template'
import SemanticIcon from './SemanticIcon'
import HeroMedia from './HeroMedia'
import { actionHref, webHref } from '../../utils/actionLinks'
import ContactQr from './ContactQr'
import { advertisingSettings, canvasDimensions, isDigitalSignage } from '../../utils/advertising'

import { signageKeys, signageText, signageTextStyle } from '../../utils/signageItems'

type Props = { project: CTAProject; template: CTATemplateDefinition; section: VisualSection }
const contactIcons = { website: 'link', email: 'mail', phone: 'phone' } as const
const textCss = (value: TextStyle, scale: number): CSSProperties => ({ fontFamily: value.fontRole === 'headingFont' ? 'var(--canvas-heading-font)' : 'var(--canvas-body-font)', fontSize: value.fontSize * scale, fontWeight: value.fontWeight, lineHeight: value.lineHeight, color: value.color, letterSpacing: value.letterSpacing, textAlign: value.textAlign })

const frameStyle = (frame?: CanvasFrame): CSSProperties | undefined => frame && ({
  position: 'absolute', left: frame.x + '%', top: frame.y + '%',
  width: frame.width + '%', height: frame.height + '%', minHeight: 0,
})

const SectionRenderer = ({ project, template, section }: Props) => {
  const locale = project.locale, content = project.content[locale], labels = project.labels[locale]
  const advertising = advertisingSettings(project)
  const adaptive = advertising.type !== 'mobile'
  const scale = adaptive ? canvasDimensions[advertising.ratio].height / 1920 : 1
  const roleStyle = (section: VisualSection, role: TextStyleRole) => { const style = section.style.textStyles[role]; return style ? textCss(style, scale) : {} }
  const sectionCopy = section.contentKey ? project.sectionContent[locale][section.contentKey] : undefined
  const rawStyle: CSSProperties = { height: adaptive ? undefined : section.layout.minHeight, minHeight: adaptive ? 0 : section.layout.minHeight, flex: '0 0 auto', padding: `${section.layout.padding.top * scale}px ${section.layout.padding.right * scale}px ${section.layout.padding.bottom * scale}px ${section.layout.padding.left * scale}px`, gap: section.layout.gap * scale, background: section.style.background, borderColor: section.style.borderColor, borderWidth: section.style.borderWidth, borderStyle: section.style.borderWidth ? 'solid' : 'none', borderRadius: section.style.radius }
  let body: ReactNode

  switch (section.type) {
    case 'text':
      body = <p style={roleStyle(section, 'body')}>{sectionCopy?.title}</p>
      break
    case 'image':
      body = section.image?.src
        ? <img className="canvas-component-image" src={section.image.src} alt={section.image.alt ?? ''} />
        : <span>Image</span>
      break
    case 'brand': body = <><div className="canvas-brand-lockup">{project.assets.logo?.src && <img className="canvas-brand-logo" src={project.assets.logo.src} alt="" />}<div className="canvas-brand-mark" style={roleStyle(section, 'eyebrow')}>{project.brand.wordmark ?? project.brand.displayNames[locale]}</div></div><div className="canvas-brand-tagline" style={roleStyle(section, 'caption')}>{project.brand.taglines[locale]}</div></>; break
    case 'headline': body = <><span className="canvas-eyebrow" style={roleStyle(section, 'eyebrow')}>{project.headlineEyebrow?.[locale] ?? template.preview.labels[locale].heroLabel}</span><h1 style={roleStyle(section, 'headline')}>{content.headline}</h1><p style={roleStyle(section, 'supporting')}>{content.message}</p></>; break
    case 'hero': body = <HeroMedia project={project} template={template} />; break
    case 'features': {
      const items: NonNullable<LocalizedSectionContent['items']> = sectionCopy?.items ?? content.features.map((item) => ({ title: item }))
      body = <><span className="canvas-eyebrow" style={roleStyle(section, 'eyebrow')}>{sectionCopy?.eyebrow ?? template.preview.labels[locale].featureLabel}</span>{sectionCopy?.title && <h2 style={roleStyle(section, 'headline')}>{sectionCopy.title}</h2>}<div className="visual-card-grid">{items.map((item, index) => { const itemVisual = section.itemVisuals?.[index]; return <div className="visual-info-card" style={{ background: section.style.cardBackground, borderColor: section.style.cardBorderColor }} key={`${item.title}-${index}`}>{itemVisual?.image?.src ? <img className="visual-item-image" src={itemVisual.image.src} alt="" /> : <i className="visual-item-icon" style={{ background: section.style.iconBackground, color: section.style.iconColor }}><SemanticIcon icon={itemVisual?.icon} /></i>}<div className="visual-info-copy"><strong style={roleStyle(section, 'body')}>{item.title}</strong>{item.text && <p style={roleStyle(section, 'body')}>{item.text}</p>}</div></div> })}</div></>; break
    }
    case 'actions':
      body = <div className="visual-action-grid">{project.actions.filter((action) => !action.hidden).map((action) => {
        const copy = action.content[locale]
        const visual = section.style.actionCards?.[action.style]
        const href = actionHref(action)
        const Card = href ? 'a' : 'div'
        const opensNewTab = href?.startsWith('http')
        return <Card key={action.id} className={`visual-action-card ${action.style}`}
          href={href} target={opensNewTab ? '_blank' : undefined} rel={opensNewTab ? 'noopener noreferrer' : undefined}
          style={{ background: action.color ?? visual?.background, borderColor: visual?.borderColor }}
          data-action-type={action.actionType} data-target={action.target}>
          <i style={{ background: visual?.iconBackground, color: visual?.iconColor }}><SemanticIcon icon={action.icon} /></i>
          <strong style={roleStyle(section, 'ctaLabel')}>{copy.label}</strong>
          {copy.subtitle && <span style={roleStyle(section, 'ctaSubtitle')}>{copy.subtitle}</span>}
        </Card>
      })}</div>
      break
    case 'contact': {
      const signage = isDigitalSignage(project)
      const items = project.contact.signage
      const fields = signage
        ? signageKeys.flatMap((key) => {
          if (key === 'qr' || !(items?.[key]?.visible ?? key === 'phone')) return []
          const value = signageText(project, key)
          if (!value) return []
          const label = key === 'phone' ? labels.contact.phone ?? { ko: '\uC804\uD654', en: 'Phone', ja: '\u96FB\u8A71' }[locale] : undefined
          return [{ field: key, label, value }]
        })
        : template.editor.contactFields.filter((field) => field !== 'qrDestination').flatMap((field) => { const raw = project.contact[field], value = field === 'location' && typeof raw === 'object' ? raw[locale] : typeof raw === 'string' ? raw : undefined; return value ? [{ field, label: labels.contact[field], value }] : [] })
      const title = project.contact.title?.[locale]?.trim(), description = project.contact.description?.[locale]?.trim()
      const showQr = !signage || items?.qr?.visible !== false
      const qrHref = showQr ? webHref(project.contact.qrDestination) : undefined
      const qrImage = showQr ? project.contact.qrImage?.src : undefined
      if (!fields.length && !title && !description && !qrHref && !qrImage) return null
      const qrSize = section.style.qrSize === undefined ? undefined : Math.round(section.style.qrSize * scale)
      const qrContent = qrImage ? <img className="qr-image" width={qrSize} height={qrSize} src={qrImage} alt={labels.qrLabel} />
        : qrHref ? <ContactQr href={qrHref} size={qrSize} />
        : showQr && fields.length > 0 && project.contact.qrDestination && <div className="qr-pattern" aria-label="QR placeholder" />
      const qrFrame = (signage && items?.qr?.frame) || section.qrFrame
      body = <div className="visual-contact-panel" style={{ background: section.style.cardBackground, gridTemplateColumns: qrContent ? undefined : '1fr' }}>
        <div className={signage && fields.some((item) => item.field !== 'phone') ? 'visual-contact-details signage-details' : 'visual-contact-details'}>
          {title && <strong style={roleStyle(section, 'caption')}>{title}</strong>}
          {description && <p style={roleStyle(section, 'body')}>{description}</p>}
          {fields.map((item) => {
            const key = item.field as SignageItemKey
            const frame = (signage && items?.[key]?.frame) || (key === 'phone' ? section.phoneFrame : undefined)
            const style = signage ? textCss(signageTextStyle(project, section, key), scale)
              : { ...roleStyle(section, 'body'), ...(key === 'phone' && section.phoneFontSize !== undefined ? { fontSize: section.phoneFontSize * scale } : {}) }
            return <div className={signage && key !== 'phone' ? 'signage-information' : 'visual-contact-item'} key={item.field}
              data-canvas-part={signage || key === 'phone' ? item.field : undefined} style={frameStyle(frame)}>
              {item.field in contactIcons && (!signage || key === 'phone') && <i style={{ color: section.style.iconColor }}><SemanticIcon icon={{ name: contactIcons[item.field as keyof typeof contactIcons] }} /></i>}
              <div>{(!signage || item.label) && <span style={roleStyle(section, 'caption')}>{item.label}</span>}<strong style={style}>{item.value}</strong></div>
            </div>
          })}
        </div>
        {qrContent && <div className={qrFrame ? "visual-qr positioned-qr" : "visual-qr"} data-canvas-part="qr" style={frameStyle(qrFrame)}>
          {qrHref && !signage ? <a href={qrHref} target="_blank" rel="noopener noreferrer" aria-label={labels.qrLabel}>{qrContent}</a> : qrContent}
          <strong style={signage && items?.qr?.style ? { width: '100%', ...textCss(signageTextStyle(project, section, 'qr'), scale) } : roleStyle(section, 'body')}>{signage ? items?.qr?.text?.[locale] || labels.qrLabel : labels.qrLabel}</strong>
        </div>}
      </div>
      break
    }
    case 'footer': body = <><div className="canvas-footer-brand">{project.assets.logo?.src && <img className="canvas-footer-logo" src={project.assets.logo.src} alt="" />}<strong style={roleStyle(section, 'body')}>{project.brand.wordmark ?? project.brand.displayNames[locale]}</strong></div><div className="canvas-footer-copy"><span style={roleStyle(section, 'caption')}>{project.brand.taglines[locale]}</span><span style={roleStyle(section, 'caption')}>{labels.footerText}</span></div></>; break
  }
  return <section className={`visual-section section-${section.type} variant-${section.variant ?? 'default'}`} style={{ ...rawStyle, ...frameStyle(section.frame), ...(section.frame ? { gridArea: "auto", zIndex: 3 } : {}) }} data-section-id={section.id}>{body}</section>
}

export default SectionRenderer
