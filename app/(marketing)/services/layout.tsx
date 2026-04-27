import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Services - JT SWPPP | SWPPP Inspections, BMP Installation & More",
  description:
    "AI-powered RSI inspections, SWPPP paperwork, BMP installation & maintenance, site cleaning, compliance signage, and consulting for Utah construction projects.",
  openGraph: {
    title: "Services - JT SWPPP Consulting",
    description:
      "AI-powered RSI inspections, SWPPP paperwork, BMP installation & maintenance, site cleaning, compliance signage, and consulting for Utah construction projects.",
  },
}

export default function ServicesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
