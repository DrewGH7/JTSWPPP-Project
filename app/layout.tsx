import type React from 'react'
import type { Metadata, Viewport } from 'next'
import { Inter, Geist_Mono, Playfair_Display } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import { AuthProvider } from '@/components/auth/auth-provider'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})
const _geistMono = Geist_Mono({ subsets: ['latin'] })

// Playfair was causing CI errors: "playfair" is not a valid Layout export field.
// Next.js App Router treats app/layout.tsx as a special file with a restricted set of allowed exports (metadata, viewport, etc.).
// export const playfair = Playfair_Display({
//   subsets: ["latin"],
//   variable: "--font-playfair",
//   display: "swap",
// })

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
})

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
}

export const metadata: Metadata = {
  metadataBase: new URL('https://jtswppp.com'),
  title: 'JT SWPPP - AI-Powered Construction Site Compliance Monitoring',
  description:
    'Keep your construction sites compliant with stormwater regulations 24/7 with AI-powered camera surveillance.',
  generator: 'v0.app',
  icons: {
    icon: '/icon.svg',
  },
  openGraph: {
    title: 'JT SWPPP Consulting',
    description:
      'AI-Powered Construction Site Compliance Monitoring. Keep your sites compliant with stormwater regulations 24/7.',
    siteName: 'JT SWPPP Consulting',
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'JT SWPPP Consulting',
    description:
      'AI-Powered Construction Site Compliance Monitoring. Keep your sites compliant with stormwater regulations 24/7.',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': 'https://jtswppp.com/#website',
      url: 'https://jtswppp.com',
      name: 'JT SWPPP Consulting',
      description: 'AI-Powered SWPPP Compliance for Utah Construction Sites',
    },
    {
      '@type': 'SiteNavigationElement',
      '@id': 'https://jtswppp.com/#navigation',
      name: ['Home', 'Services', 'About', 'Contact'],
      url: [
        'https://jtswppp.com',
        'https://jtswppp.com/services',
        'https://jtswppp.com/about',
        'https://jtswppp.com/contact',
      ],
    },
    {
      '@type': 'Organization',
      '@id': 'https://jtswppp.com/#organization',
      name: 'JT SWPPP Consulting',
      url: 'https://jtswppp.com',
      telephone: '+1-435-313-7468',
      email: 'solutions@jtswppp.com',
      areaServed: {
        '@type': 'State',
        name: 'Utah',
      },
    },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} ${playfair.variable} font-sans antialiased`}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {/* AuthProvider enables shared client-side session state across routes. */}
        <AuthProvider>{children}</AuthProvider>
        <Analytics />
      </body>
    </html>
  )
}
