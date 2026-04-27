"use client"

import { Navbar } from "@/components/marketing/navbar"
// Stored for later use: import { HeroSection } from "@/components/marketing/hero-section"
import { ServicesSection } from "@/components/marketing/services-section"
// Stored for later use: import { FeaturesSection } from "@/components/marketing/features-section"
import { GoogleReviewsSection } from "@/components/marketing/google-reviews-section"
// Stored for later use: import { ContactSection } from "@/components/marketing/contact-section"
import { Footer } from "@/components/marketing/footer"
import Image from "next/image"
import { useEffect, useState } from "react"

export default function HomePage() {
  const [scrollProgress, setScrollProgress] = useState(0)
  const [isMobile, setIsMobile] = useState(false)
  const [logoLoaded, setLogoLoaded] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      // Calculate progress based on scroll position
      // Animate over the first 300px of scrolling
      const scrollY = window.scrollY
      const progress = Math.max(0, Math.min(1, scrollY / 300))
      setScrollProgress(progress)
    }

    const handleResize = () => {
      setIsMobile(window.innerWidth < 640)
    }

    window.addEventListener("scroll", handleScroll, { passive: true })
    window.addEventListener("resize", handleResize)
    handleScroll() // Initial check
    handleResize() // Initial check

    return () => {
      window.removeEventListener("scroll", handleScroll)
      window.removeEventListener("resize", handleResize)
    }
  }, [])

  // Calculate dynamic styles based on scroll progress
  // Border radius: Start with 0.5rem on mobile, 2rem on desktop, animate to 0
  // Horizontal margin: Start with 1rem on mobile, 1.5rem on desktop, animate to 0
  // Vertical slide: Start with initial overlap, increase overlap as user scrolls
  const borderRadius = (1 - scrollProgress) * (isMobile ? 0.5 : 2.0)
  const horizontalMargin = (1 - scrollProgress) * (isMobile ? 1.0 : 1.5)
  // Additional upward translation as user scrolls (in rem)
  const slideUp = scrollProgress * 3

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        {/* Hero Image Banner - Full viewport height minus navbar */}
        <section className="relative w-full">
          <div className="relative h-[88svh] sm:h-[100svh] w-full">
            <Image
              src="/utah.jpg"
              alt="Utah landscape"
              fill
              className="object-cover object-[center_37%] brightness-[1.2]"
              priority
            />
            {/* Dark overlay for better logo visibility */}
            <div className="absolute inset-0 bg-black/30" />
            {/* Centered white logo with entrance animation - moved up from center */}
            <div className="absolute inset-0 flex items-center justify-center pb-8 sm:pb-14 md:pb-18 lg:pb-20">
              <Image
                src="/images/JTSWPPP Logo.svg"
                alt="JT SWPPP"
                width={400}
                height={120}
                onLoad={() => setLogoLoaded(true)}
                className={`h-auto w-[52vw] max-w-[460px] brightness-0 invert sm:w-[33vw] md:w-[28vw] lg:w-[24vw] xl:w-[20vw] transition-all duration-1000 ease-out ${
                  logoLoaded
                    ? "opacity-100 translate-y-0 scale-100"
                    : "opacity-0 translate-y-4 scale-95"
                }`}
              />
            </div>
          </div>

          {/* White section container - overlaps the hero image and slides up */}
          <div
            className="relative -mt-3 sm:-mt-10 md:-mt-14 lg:-mt-20"
            style={{
              paddingLeft: `${horizontalMargin}rem`,
              paddingRight: `${horizontalMargin}rem`,
              transform: `translateY(-${slideUp}rem)`,
              transition: "padding 0.15s ease-out, transform 0.15s ease-out",
            }}
          >
            {/* Services Carousel Section */}
            <section
              className="bg-background"
              style={{
                borderTopLeftRadius: `${borderRadius}rem`,
                borderTopRightRadius: `${borderRadius}rem`,
                transition: "border-radius 0.1s ease-out",
              }}
            >
              <ServicesSection />
            </section>
          </div>
        </section>

        <GoogleReviewsSection />
        {/* Stored for later use: <HeroSection /> */}
        {/* Stored for later use: <FeaturesSection /> */}
        {/* Stored for later use: <ContactSection /> */}
      </main>
      <Footer />
    </div>
  )
}
