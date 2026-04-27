import { ImageResponse } from 'next/og'
import { readFileSync } from 'fs'
import { join } from 'path'

export const alt = 'JT SWPPP - AI-Powered Construction Site Compliance Monitoring'
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = 'image/png'

export default async function Image() {
  const bgBuffer = readFileSync(join(process.cwd(), 'public', 'utah.jpg'))
  const bgBase64 = bgBuffer.toString('base64')

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundImage: `url(data:image/jpeg;base64,${bgBase64})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center 37%',
          position: 'relative',
        }}
      >
        {/* Dark overlay for readability */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.30)',
            display: 'flex',
          }}
        />
        {/* Logo text */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              fontSize: 120,
              fontWeight: 800,
              color: 'white',
              letterSpacing: '-2px',
              marginBottom: '10px',
            }}
          >
            JT SWPPP
          </div>
          <div
            style={{
              fontSize: 28,
              color: 'rgba(255, 255, 255, 0.85)',
              letterSpacing: '4px',
              textTransform: 'uppercase' as const,
            }}
          >
            Consulting
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  )
}
