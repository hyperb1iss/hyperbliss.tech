// app/layout.tsx
import { Metadata, Viewport } from 'next'
import StructuredData from './components/StructuredData'
import siteMetadata from './lib/metadata'
import { generateOrganizationSchema, generateWebsiteSchema } from './lib/structuredData'
import { sourceBanner } from './lib/viewSource'
import { archivo, geistMono, sora } from './styles/fonts'
import '../styled-system/styles.css'
import './styles/globals.css'
import './styles/blog.css'
import './styles/project.css'
import './styles/silkcircuit-syntax.css'

export const metadata: Metadata = siteMetadata

export const viewport: Viewport = {
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#050308',
  userScalable: true,
  width: 'device-width',
}

/**
 * RootLayout component
 * The main layout component that wraps the entire application.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  const structuredData = [generateWebsiteSchema(), generateOrganizationSchema()]

  return (
    <html
      // First, because attributes are written in order and this one is for reading.
      {...{ 'data-source': sourceBanner() }}
      className={`${archivo.variable} ${sora.variable} ${geistMono.variable}`}
      data-scroll-behavior="smooth"
      lang="en"
    >
      <head>
        {/* Chrome keeps WebMCP behind an origin trial; the token turns it on for this host. */}
        {process.env.WEBMCP_ORIGIN_TRIAL && <meta content={process.env.WEBMCP_ORIGIN_TRIAL} httpEquiv="origin-trial" />}
        <StructuredData data={structuredData} />
      </head>
      <body>{children}</body>
    </html>
  )
}
