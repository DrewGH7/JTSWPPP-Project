import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "About - JT SWPPP | Meet the Founders",
  description:
    "Jonah Joines and Tyler Awerkamp founded JT SWPPP to bring tech-forward, AI-powered stormwater compliance solutions to Utah general contractors.",
  openGraph: {
    title: "About - JT SWPPP Consulting",
    description:
      "Jonah Joines and Tyler Awerkamp founded JT SWPPP to bring tech-forward, AI-powered stormwater compliance solutions to Utah general contractors.",
  },
}

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}
