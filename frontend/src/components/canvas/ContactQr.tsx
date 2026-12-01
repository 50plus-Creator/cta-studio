import { useMemo } from 'react'
import { create } from 'qrcode'

const ContactQr = ({ href, size = 166 }: { href: string; size?: number }) => {
  const code = useMemo(() => {
    try {
      const modules = create(href, { errorCorrectionLevel: 'M' }).modules
      const path = Array.from(modules.data, (value, index) =>
        value ? `M${index % modules.size} ${Math.floor(index / modules.size)}h1v1h-1z` : '').join('')
      return { path, viewSize: modules.size + 8 }
    } catch {
      return null
    }
  }, [href])

  if (!code) return null
  return <svg className="qr-image" role="img" aria-label="Destination QR code" width={size} height={size}
    viewBox={`-4 -4 ${code.viewSize} ${code.viewSize}`} shapeRendering="crispEdges">
    <rect x="-4" y="-4" width={code.viewSize} height={code.viewSize} fill="white" />
    <path d={code.path} fill="black" />
  </svg>
}

export default ContactQr
