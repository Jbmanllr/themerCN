import type { Metadata } from "next"
import { Geist_Mono, Inter, Source_Serif_4 } from "next/font/google"
import { ThemerHeadScript } from "themercn/next"

import "./globals.css"
import { PlaygroundThemer } from "@/components/themer/playground-themer"
import { ThemeProvider } from "@/components/theme-provider"
import { cleanHtmlAttributes } from "@/lib/brand/clean"
import { cn } from "@workspace/ui/lib/utils"

// Clean Flagship Preset's geometric typography stack: Inter, Source Serif 4,
// and Geist Mono loaded via next/font/google and bound on <html>.
const fontInter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
})
const fontSourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif-4",
})
const fontGeistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
})

export const metadata: Metadata = {
  title: {
    default: "themerCN Playground",
    template: "%s | themerCN Playground",
  },
  description:
    "All-in-one Curated Canvas Playground exercising all 62 vendored shadcn components, 8 Container Framings, Local Primitives, and the live themercn Theme editor.",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        fontInter.variable,
        fontSourceSerif.variable,
        fontGeistMono.variable
      )}
      {...cleanHtmlAttributes}
    >
      <head>
        {/* Restores the saved Theme before first paint (README, Next quick
            start). Without a saved Theme, app/clean.css is the first paint. */}
        <ThemerHeadScript />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          {children}
          {/* A sibling of the page, never around it. */}
          <PlaygroundThemer />
        </ThemeProvider>
      </body>
    </html>
  )
}
