export function bindVideoSound(video: HTMLVideoElement, button: HTMLButtonElement, startPlayback = true) {
  let active = true
  video.volume = Math.min(1, Math.max(0, Number(video.dataset.volume)))
  video.muted = video.dataset.preferMuted === 'true'

  const sync = () => {
    button.setAttribute('aria-pressed', String(!video.muted))
    const label = video.muted ? 'Enable video sound' : 'Mute video sound'
    button.setAttribute('aria-label', label)
    button.title = label
  }
  const toggle = () => {
    video.muted = !video.muted
    if (!video.muted && video.paused) void video.play().catch(() => { if (active) video.muted = true })
  }
  sync()
  video.addEventListener('volumechange', sync)
  button.addEventListener('click', toggle)
  if (startPlayback && video.autoplay) {
    void video.play().catch((error: DOMException) => {
      if (!active || error.name !== 'NotAllowedError') return
      video.muted = true
      void video.play().catch(() => {})
    })
  }
  return () => {
    active = false
    video.removeEventListener('volumechange', sync)
    button.removeEventListener('click', toggle)
  }
}
