"use client"

import { Navbar } from "@/components/marketing/navbar"
import { Footer } from "@/components/marketing/footer"
import Image from "next/image"
import { useEffect } from "react"

const services = [
  {
    id: "rsi-inspections",
    title: "RSI Inspections",
    description:
      "Our AI-powered cameras are key to completing weekly inspections. Our certified Registered Stormwater Inspectors use our cameras to monitor your site's BMPs and handle all the official site checks so you never have to take your mind off building. Cameras are more consistent, more reliable, and more efficient than typical SWPPP inspectors.",
    image: "/images/Services-1.jpeg",
    alt: "RSI inspection camera on construction site",
  },
  {
    id: "swppp-paperwork",
    title: "SWPPP Paperwork",
    description:
      "Let's be honest, nobody enjoys dealing with the endless SWPPP and NOI paperwork. We handle everything from the initial NOI filing to the final NOT, ensuring every detail is correct and submitted on time. Everything with SWPPP in it, pass it our way!",
    image: "/images/Services-2.jpg",
    alt: "SWPPP paperwork and documentation",
  },
  {
    id: "bmp-installation",
    title: "BMP Installation",
    description:
      "We install your silt fence, wattles, track-out path, and other controls correctly the first time. Our crew comes in and sets up all the necessary Best Management Practices according to your site plan. This gets your site compliant from day one so your crews can get to work faster.",
    image: "/images/Services-3.jpg",
    alt: "BMP silt fence installation",
  },
  {
    id: "bmp-maintenance",
    title: "BMP Maintenance",
    description:
      "Storms happen and fences get run over; we get it. Our team provides ongoing maintenance, fixing or replacing any damaged BMPs to keep your site protected. We'll make sure everything stays in working order so you don't have to worry about a surprise failed inspection.",
    image: "/images/Services-4.avif",
    alt: "BMP maintenance and inlet protection",
  },
  {
    id: "site-cleaning",
    title: "Site Cleaning & Sweep",
    description:
      "Keeping a job site clean isn't just about looks, it's about compliance. We offer site cleaning services, from street sweeping to managing trash and debris around the property. A clean site means a safer site and prevents any potential pollutants from washing into the storm drains.",
    image: "/images/Services-5.jpeg",
    alt: "Site cleaning and street sweeping",
  },
  {
    id: "compliance-signage",
    title: "Compliance Signage",
    description:
      "Every site needs an official SWPPP sign posted with the correct project information. We'll create and install the required signage with all the correct project details and permit numbers. It's one less small task for you to worry about when kicking off a project.",
    image: "/images/Services-6.jpeg",
    alt: "SWPPP compliance signage at construction site",
  },
  {
    id: "consultations",
    title: "Consultations",
    description:
      "Some sites are tricky and compliance issues can be complex. Lean on our years of experience to help you plan your project, navigate local rules, or solve a unique challenge. A quick consultation can save you thousands in costly mistakes down the road.",
    image: "/images/Services-7.avif",
    alt: "Professional consultation services",
  },
]

export default function ServicesPage() {
  useEffect(() => {
    // Handle hash navigation to center the image on screen
    const hash = window.location.hash
    if (hash) {
      const section = document.querySelector(hash)
      if (section) {
        // Small delay to ensure page is fully rendered
        setTimeout(() => {
          // Find the image container within the section
          const imageContainer = section.querySelector("[data-service-image]")
          const targetElement = imageContainer || section

          const elementRect = targetElement.getBoundingClientRect()
          const absoluteElementTop = elementRect.top + window.pageYOffset

          // On mobile (stacked layout), center the image
          // On desktop (side-by-side), center the whole section for better view
          const isDesktop = window.innerWidth >= 1024
          const offset = isDesktop
            ? absoluteElementTop - (window.innerHeight / 2) + (section.getBoundingClientRect().height / 2)
            : absoluteElementTop - (window.innerHeight / 2) + (elementRect.height / 2)

          window.scrollTo({
            top: Math.max(0, offset),
            behavior: "smooth"
          })
        }, 100)
      }
    }
  }, [])

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        {/* Hero Section - Navy Blue */}
        <section className="bg-primary section-padding-x pt-20 pb-10 sm:pt-24 sm:pb-12 md:pt-24 md:pb-12 lg:pt-28 lg:pb-14 xl:pt-28">
          <div className="mx-auto max-w-fluid-4xl text-left sm:text-center">
            <h1
              className="text-2xl font-medium tracking-[0.08em] text-primary-foreground sm:text-3xl md:text-4xl lg:text-5xl"
              style={{ transform: "scaleX(1.05)" }}
            >
              SERVICES
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-primary-foreground/90 sm:mt-5 sm:text-base sm:leading-loose md:text-lg md:leading-loose">
              From cutting-edge AI-powered inspections to meticulous on-site stormwater management, JT SWPPP provides all the services your Utah construction project needs to achieve and maintain stormwater compliance efficiently and cost-effectively.
            </p>
          </div>
        </section>

        {/* Alternating Services Sections */}
        {services.map((service, index) => {
          const isImageLeft = index % 2 === 0
          return (
            <section
              key={service.id}
              id={service.id}
              className="grid grid-cols-1 lg:grid-cols-2 scroll-mt-14 lg:scroll-mt-16"
            >
              {/* Image Side */}
              <div
                data-service-image
                className={`relative aspect-[4/3] lg:aspect-auto lg:min-h-[420px] xl:min-h-[480px] 2xl:min-h-[540px] ${
                  isImageLeft ? "lg:order-1" : "lg:order-2"
                }`}
              >
                <Image
                  src={service.image}
                  alt={service.alt}
                  fill
                  className="object-cover"
                />
              </div>

              {/* Description Side */}
              <div
                className={`flex items-center bg-[#f8f8f6] ${
                  isImageLeft ? "lg:order-2" : "lg:order-1"
                }`}
              >
                <div className="w-full px-6 py-8 sm:px-10 sm:py-12 md:px-12 md:py-14 lg:px-16 lg:py-16">
                  <h2 className="text-xl font-bold text-foreground sm:text-2xl md:text-3xl lg:text-3xl">
                    {service.title}
                  </h2>
                  <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base sm:leading-loose md:text-lg md:leading-loose">
                    {service.description}
                  </p>
                </div>
              </div>
            </section>
          )
        })}
      </main>
      <Footer />
    </div>
  )
}
