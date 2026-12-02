import { useEffect, useRef, useState } from 'react'
import type { ReactNode, SyntheticEvent } from 'react'
import type { CTAProject, CTATemplateDefinition } from '../../types/template'
import { embedPlaybackUrl, isMotionMedia } from '../../utils/media'
import SemanticIcon from './SemanticIcon'
import { actionHref } from '../../utils/actionLinks'
import { bindVideoSound } from '../../utils/videoSound'
import { isDigitalSignage } from '../../utils/advertising'
import { useUiLanguage } from '../../uiLanguage'

const Video = ({ project, overlay, hiddenOverlay }: { project: CTAProject; overlay: ReactNode; hiddenOverlay: ReactNode }) => {
  const { t } = useUiLanguage()
  const media = project.assets.media!
  const signage = isDigitalSignage(project)
  const autoplay = signage || media.autoplay !== false
  const ref = useRef<HTMLVideoElement>(null)
  const speaker = useRef<HTMLButtonElement>(null)
  const [playback, setPlayback] = useState({ currentTime: 0, duration: 0 })
  const [failure, setFailure] = useState('')
  const [blocked, setBlocked] = useState('')
  const hasSpeaker = !signage && media.volume !== undefined

  useEffect(() => {
    const video = ref.current!
    return () => {
      queueMicrotask(() => {
        // StrictMode replays effects while the same video remains mounted.
        if (video.isConnected) return
        video.pause()
        video.removeAttribute('src')
        video.load()
      })
    }
  }, [])
  useEffect(() => {
    const video = ref.current!
    if (hasSpeaker && speaker.current) return bindVideoSound(video, speaker.current, false)
  }, [hasSpeaker])
  useEffect(() => {
    ref.current!.volume = Math.min(1, Math.max(0, media.volume ?? 1))
  }, [media.volume])
  useEffect(() => {
    ref.current!.muted = media.muted !== false
  }, [media.muted, hasSpeaker])
  useEffect(() => {
    const video = ref.current!
    let active = true
    queueMicrotask(async () => {
      if (!active || !video.autoplay) return
      try {
        await video.play()
        if (active) setBlocked('')
      } catch (error) {
        if (!active) return
        let playError = error
        if (!video.muted && error instanceof DOMException && error.name === 'NotAllowedError') {
          video.muted = true
          try {
            await video.play()
            if (active) setBlocked('')
            return
          } catch (retryError) {
            playError = retryError
          }
        }
        if (active) setBlocked(playError instanceof Error ? playError.name : 'Autoplay')
      }
    })
    return () => { active = false }
  }, [autoplay])
  const sync = (event: SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget
    setPlayback({ currentTime: video.currentTime, duration: video.duration })
    const detail = { event: event.type, code: video.error?.code ?? 0, message: video.error?.message ?? '', currentSrc: video.currentSrc, currentTime: video.currentTime, duration: video.duration, readyState: video.readyState, networkState: video.networkState }
    if (import.meta.env.DEV && event.type !== 'timeupdate') console.debug('[CTA video]', detail)
    if (event.type === 'error') setFailure(JSON.stringify(detail))
    if (event.type === 'loadedmetadata' || event.type === 'canplay') setFailure('')
    if (event.type === 'play') setBlocked('')
  }
  const mode = media.ctaDisplay ?? 'last-seconds'
  const seconds = Number.isFinite(media.ctaLastSeconds) ? Math.max(1, Math.min(60, media.ctaLastSeconds!)) : 3
  const visible = mode === 'always' || (mode === 'last-seconds' && Number.isFinite(playback.duration) && playback.duration > 0 && playback.currentTime >= Math.max(0, playback.duration - seconds))
  return <>
    <video ref={ref} src={media.src} autoPlay={autoplay} loop={signage || media.loop !== false} muted={media.volume !== undefined || media.muted !== false} data-volume={media.volume} data-prefer-muted={media.muted !== false} data-cta-mode={mode} data-cta-seconds={seconds} playsInline controls={!signage}
      onTimeUpdate={sync} onDurationChange={sync} onLoadedMetadata={sync} onCanPlay={sync} onPlay={sync} onPlaying={sync} onPause={sync} onSeeking={sync} onSeeked={sync} onEnded={sync} onEmptied={sync} onError={sync} onStalled={sync} onWaiting={sync} />
    {hasSpeaker && <button ref={speaker} className="canvas-video-sound" type="button" aria-label="Enable video sound" aria-pressed="false"><SemanticIcon icon={{ name: 'speaker' }} /></button>}
    {visible && !failure ? overlay : mode !== 'hidden' && hiddenOverlay}
    {failure && <div className="media-playback-error" role="alert">{t('Video playback failed.')}<details><summary>{t('Playback diagnostics')}</summary><code style={{ overflowWrap: 'anywhere' }}>{failure}</code></details></div>}
    {!failure && !signage && blocked && <div className="media-playback-error" role="status">{t('Playback did not start automatically. Use Play.')} {blocked}</div>}
  </>
}

const HeroMedia = ({ project, template }: { project: CTAProject; template: CTATemplateDefinition }) => {
  const media = project.assets.media
  const locale = project.locale
  if (!isMotionMedia(media)) {
    const src = media?.type === 'image' && media.src ? media.src : project.assets.hero?.src
    return src ? <img className="canvas-hero-image" src={src} alt={media?.alt ?? template.preview.heroAlt[locale]} /> : <div className="canvas-hero-placeholder"><span>{template.preview.labels[locale].heroLabel}</span><strong>{project.brand.displayNames[locale]}</strong></div>
  }
  const embedSrc = media?.type === 'embed' ? embedPlaybackUrl(media) : null
  const action = isDigitalSignage(project) ? undefined
    : project.actions.find((item) => item.style === 'primary' && !item.hidden) ?? project.actions.find((item) => !item.hidden)
  const href = action && actionHref(action)
  const Overlay = href ? 'a' : 'div'
  const opensNewTab = href?.startsWith('http')
  const overlay = (visible: boolean) => action && <Overlay href={href} target={opensNewTab ? '_blank' : undefined} rel={opensNewTab ? 'noopener noreferrer' : undefined} className={visible ? 'canvas-media-overlay' : undefined} hidden={!visible} data-video-overlay="" data-action-type={action.actionType} data-target={action.target}>
    <i><SemanticIcon icon={action.icon} /></i><div><strong>{action.content[locale].label}</strong>{action.content[locale].subtitle && <span>{action.content[locale].subtitle}</span>}</div>
  </Overlay>
  return <div className="canvas-motion-media">
    {media?.type === 'video' && media.src ? <Video key={`${project.id}:${media.id ?? ''}:${media.src}`} project={project} overlay={overlay(true)} hiddenOverlay={overlay(false)} /> : embedSrc ? <><iframe key={`${project.id}:${embedSrc}`} src={embedSrc} title={media?.alt ?? `${project.brand.displayNames[locale]} video`} allow="autoplay; encrypted-media; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />{media?.ctaDisplay !== 'hidden' && overlay(true)}</> : <div className="canvas-hero-placeholder">{media?.type === 'video' ? 'Choose an MP4 or WebM video' : 'Enter a valid YouTube or Vimeo embed URL'}</div>}
  </div>
}

export default HeroMedia
