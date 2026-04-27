import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Contact - JT SWPPP | Get a Quote or Ask a Question",
  description:
    "Get in touch with JT SWPPP for SWPPP services, quotes, or project support. Call 435.313.7468 or email solutions@jtswppp.com.",
  openGraph: {
    title: "Contact - JT SWPPP Consulting",
    description:
      "Get in touch with JT SWPPP for SWPPP services, quotes, or project support. Call 435.313.7468 or email solutions@jtswppp.com.",
  },
}

export default function ContactLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
