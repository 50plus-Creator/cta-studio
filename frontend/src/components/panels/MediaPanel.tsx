import { useUiLanguage } from '../../uiLanguage'
import { useEffect, useRef, useState } from 'react'
import type { CTAProject, MediaAsset, MediaType } from '../../types/template'
import { uploadMedia } from '../../services/mediaApi'
import { listWorkspaceAssets } from '../../utils/workspaceApi'
import { normalizeEmbedUrl } from '../../utils/media'
import { isDigitalSignage } from '../../utils/advertising'

type Props = { data: CTAProject; workspaceRoot: string; onChange: (project: CTAProject) => void }

const MediaPanel = ({ data, workspaceRoot, onChange }: Props) => {
  const { t, message } = useUiLanguage()
  const media = data.assets.media
  const signage = isDigitalSignage(data)
  const type = media?.type ?? 'image'
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [workspaceAssets, setWorkspaceAssets] = useState<string[]>([])
  const [embedInput, setEmbedInput] = useState(type === 'embed' ? media?.src ?? '' : '')
  const latest = useRef({ data, onChange })
  const request = useRef<AbortController | null>(null)
  const mainAdRequest = useRef<AbortController | null>(null)
  const [mainAdStatus, setMainAdStatus] = useState('')
  useEffect(() => { latest.current = { data, onChange } }, [data, onChange])
  useEffect(() => () => { request.current?.abort(); mainAdRequest.current?.abort() }, [])

  const updateMainAd = (src: string) => {
    const current = latest.current
    current.onChange({ ...current.data, assets: { ...current.data.assets, mainAdVideo: { src } } })
  }

  const uploadMainAd = async (file?: File) => {
    if (!file) return
    mainAdRequest.current?.abort()
    const controller = new AbortController()
    mainAdRequest.current = controller
    setMainAdStatus('Uploading main advertisement…')
    try {
      if (!/\.mp4$/i.test(file.name)) throw new Error('The main advertisement must be an MP4 file.')
      const result = await uploadMedia(file, controller.signal, workspaceRoot)
      if (controller.signal.aborted) return
      updateMainAd(result.url)
      setMainAdStatus('Main advertisement uploaded')
    } catch (error) {
      if (!controller.signal.aborted) setMainAdStatus(error instanceof Error ? error.message : 'Main advertisement upload failed.')
    }
  }

  const updateMedia = (next: MediaAsset) => {
    const current = latest.current
    current.onChange({ ...current.data, assets: { ...current.data.assets, media: next } })
  }
  const chooseType = (next: MediaType) => {
    request.current?.abort()
    request.current = null
    setStatus('')
    setError('')
    updateMedia({ type: next, src: next === 'embed' ? normalizeEmbedUrl(embedInput) ?? '' : '', autoplay: true, muted: true, loop: true, ctaDisplay: next === 'embed' ? 'always' : 'last-seconds', ctaLastSeconds: 3 })
  }
  const upload = async (file: File | undefined, type: 'video' | 'image') => {
    if (!file) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setError('')
    setStatus('Uploading...')
    try {
      const result = await uploadMedia(file, controller.signal, workspaceRoot)
      if (controller.signal.aborted) return
      const current = latest.current.data.assets.media
      updateMedia({ ...current, type, id: result.filename, src: result.url, alt: file.name })
      setStatus('Uploaded')
    } catch (cause) {
      if (controller.signal.aborted) return
      setStatus('')
      setError(cause instanceof Error ? cause.message : 'Upload failed. Check the local server.')
    }
  }

  const refreshAssets = () => {
    if (workspaceRoot) void listWorkspaceAssets(workspaceRoot).then(setWorkspaceAssets).catch((cause: unknown) => setError(String(cause)))
  }

  return <section className="media-panel">
    <strong>{t("Media")}</strong>
    <label>{t("Main ad video path or URL")}<input list="workspace-main-videos" onFocus={refreshAssets} value={data.assets.mainAdVideo?.src ?? ''} onChange={(event) => {
      mainAdRequest.current?.abort()
      setMainAdStatus('')
      updateMainAd(event.target.value)
    }} /></label>
    <label>{t("Choose main ad MP4")}<input type="file" accept=".mp4,video/mp4" onChange={(event) => { void uploadMainAd(event.target.files?.[0]); event.target.value = '' }} /></label>
    {mainAdStatus && <small role="status">{message(mainAdStatus)}</small>}
    <label>{t("Media Type")}<select value={type} onChange={(event) => chooseType(event.target.value as MediaType)}>
      <option value="image">{t("Image")}</option><option value="video">{t("Local Video")}</option><option value="embed">{t("Embed Video")}</option>
    </select></label>
    {workspaceRoot && <>
      <datalist id="workspace-main-videos">{workspaceAssets.filter((name) => /\.mp4$/i.test(name)).map((name) => <option key={name} value={`Assets/${name}`} />)}</datalist>
      <datalist id="workspace-cta-videos">{workspaceAssets.filter((name) => /\.(mp4|webm)$/i.test(name)).map((name) => <option key={name} value={`Assets/${name}`} />)}</datalist>
      <datalist id="workspace-cta-images">{workspaceAssets.filter((name) => /\.(png|jpe?g|webp|gif)$/i.test(name)).map((name) => <option key={name} value={`Assets/${name}`} />)}</datalist>
      {type === 'image' && <>
        <label>{t('Image path or URL')}<input list="workspace-cta-images" onFocus={refreshAssets} value={media?.src ?? ''} onChange={(event) => updateMedia({ type: 'image', src: event.target.value })} /></label>
        <label>{t('Choose Image')}<input type="file" accept=".png,.jpg,.jpeg,.webp,.gif" onChange={(event) => { void upload(event.target.files?.[0], 'image'); event.target.value = '' }} /></label>
      </>}
    </>}
    {type === 'video' && <>
      <label>{t("BGM volume (%)")}<input type="number" min="0" max="100" value={Math.round((media?.volume ?? 1) * 100)} onChange={(event) => {
        const value = event.target.valueAsNumber
        if (Number.isFinite(value)) updateMedia({ ...media!, volume: Math.min(100, Math.max(0, value)) / 100 })
      }} /></label>
      <label>{t("Video path or URL")}<input list="workspace-cta-videos" onFocus={refreshAssets} value={media?.src ?? ''} onChange={(event) => {
        request.current?.abort()
        setStatus('')
        setError('')
        updateMedia({ ...media, type: 'video', src: event.target.value, id: undefined, alt: undefined })
      }} /></label>
      <label>{t("Choose Video")}<input type="file" accept=".mp4,.webm,video/mp4,video/webm" onChange={(event) => { void upload(event.target.files?.[0], 'video'); event.target.value = '' }} /></label>
      <small>{t("MP4 / WebM · up to 512 MB")}</small>
      {media?.src && <small className="media-source">{media.alt ?? media.src}</small>}
    </>}
    {type === 'embed' && <label>{t("Embed URL")}<input type="url" value={embedInput} placeholder="https://www.youtube.com/watch?v=..." onChange={(event) => {
      const value = event.target.value
      setEmbedInput(value)
      const normalized = normalizeEmbedUrl(value)
      setError(value && !normalized ? 'Use a valid HTTPS YouTube URL or Vimeo player URL.' : '')
      updateMedia({ ...media, type: 'embed', src: normalized ?? '' })
    }} /></label>}
    {type !== 'image' && <>{(['autoplay', 'loop', 'muted'] as const).filter((flag) => !signage || flag === 'muted').map((flag) => <label className="checkbox-label" key={flag}><input type="checkbox" checked={media?.[flag] !== false} onChange={(event) => updateMedia({ ...media!, [flag]: event.target.checked })} />{t(flag)}</label>)}<small>{signage ? t("Autoplay may require muted audio.") : t("Autoplay may require muted audio. Use player controls if playback is blocked.")}</small></>}
    {type !== 'image' && !signage && <>
      <label>{t("CTA Display")}<select value={type === 'embed' && media?.ctaDisplay !== 'hidden' ? 'always' : media?.ctaDisplay ?? 'last-seconds'} onChange={(event) => updateMedia({ ...media!, ctaDisplay: event.target.value as MediaAsset['ctaDisplay'] })}>
        {type === 'video' && <option value="last-seconds">{t('Last {seconds} seconds', { seconds: media?.ctaLastSeconds ?? 3 })}</option>}
        <option value="always">{t("Always")}</option><option value="hidden">{t("Hidden")}</option>
      </select></label>
      {type === 'video' && (media?.ctaDisplay ?? 'last-seconds') === 'last-seconds' && <label>{t("CTA seconds")}<input type="number" min="1" max="60" step="1" value={media?.ctaLastSeconds ?? 3} onChange={(event) => {
        const value = event.target.valueAsNumber
        if (Number.isFinite(value)) updateMedia({ ...media!, ctaLastSeconds: Math.max(1, Math.min(60, value)) })
      }} /></label>}
      {type === 'embed' && <small>{t("Embed timing is unavailable. Last-seconds settings use Always for embeds.")}</small>}
    </>}
    {status && <p role="status">{message(status)}</p>}
    {error && <p role="alert">{t("Error:")}{' '}{message(error)}</p>}
  </section>
}

export default MediaPanel
