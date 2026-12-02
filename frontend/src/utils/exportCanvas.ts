import { isMotionMedia } from './media'
import { toPng } from 'html-to-image'
import type { CTAProject } from '../types/template'
import { advertisingSettings, canvasDimensions } from './advertising'

const nextAnimationFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

export const exportCanvasToPng = async (element: HTMLElement, project: CTAProject): Promise<Blob> => {
  if (isMotionMedia(project.assets.media)) throw new Error('PNG export requires a still image.')
  await nextAnimationFrame()
  await nextAnimationFrame()
  const advertising = advertisingSettings(project)
  const { width, height } = advertising.type === 'mobile' ? project.outputSettings : canvasDimensions[advertising.ratio]
  const dataUrl = await toPng(element, {
    width,
    height,
    canvasWidth: width,
    canvasHeight: height,
    pixelRatio: 1,
    cacheBust: true,
    backgroundColor: project.outputSettings.transparent ? undefined : project.visual.background,
  })
  return (await fetch(dataUrl)).blob()
}
