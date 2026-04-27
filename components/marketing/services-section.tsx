"use client"

import Image from "next/image"
import Link from "next/link"
import useEmblaCarousel from "embla-carousel-react"
import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

const services = [
  {
    title: "RSI Inspections",
    image: "/images/Services-1.jpeg",
    alt: "RSI inspection camera on construction site",
    href: "/services#rsi-inspections",
  },
  {
    title: "SWPPP Paperwork",
    image: "/images/Services-2.jpg",
    alt: "Construction framing for SWPPP documentation",
    href: "/services#swppp-paperwork",
  },
  {
    title: "BMP Installation",
    image: "/images/Services-3.jpg",
    alt: "BMP silt fence installation",
    href: "/services#bmp-installation",
  },
  {
    title: "BMP Maintenance",
    image: "/images/Services-4.avif",
    alt: "BMP maintenance and upkeep",
    href: "/services#bmp-maintenance",
  },
  {
    title: "Site Cleaning & Sweep",
    image: "/images/Services-5.jpeg",
    alt: "Worker sweeping construction site",
    href: "/services#site-cleaning",
  },
  {
    title: "Compliance Signage",
    image: "/images/Services-6.jpeg",
    alt: "JT SWPPP compliance signage at construction site",
    href: "/services#compliance-signage",
  },
  {
    title: "Consultations",
    image: "/images/Services-7.avif",
    alt: "Professional consultation services",
    href: "/services#consultations",
  },
]

export function ServicesSection() {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    slidesToScroll: 1,
    containScroll: "trimSnaps",
    dragFree: true,
  })

  const [canScrollPrev, setCanScrollPrev] = useState(false)
  const [canScrollNext, setCanScrollNext] = useState(true)

  const scrollPrev = () => {
    if (emblaApi) emblaApi.scrollPrev()
  }

  const scrollNext = () => {
    if (emblaApi) emblaApi.scrollNext()
  }

  useEffect(() => {
    if (!emblaApi) return

    const syncScrollButtons = () => {
      setCanScrollPrev(emblaApi.canScrollPrev())
      setCanScrollNext(emblaApi.canScrollNext())
    }

    // Embla exposes the initial scrollability synchronously, but deferring the first sync avoids a render loop
    // pattern that React's hooks lint rule rightfully flags.
    const frameId = requestAnimationFrame(syncScrollButtons)
    emblaApi.on("select", syncScrollButtons)
    emblaApi.on("reInit", syncScrollButtons)

    return () => {
      cancelAnimationFrame(frameId)
      emblaApi.off("select", syncScrollButtons)
      emblaApi.off("reInit", syncScrollButtons)
    }
  }, [emblaApi])

  return (
    <div className="pt-8 pb-6 sm:pt-24 sm:pb-8 md:pt-28 md:pb-12 lg:pt-32 lg:pb-16">
      <div className="mx-auto max-w-fluid-7xl section-padding-x">
        <h2 className="mb-6 text-center text-2xl font-semibold text-primary sm:mb-8 sm:text-3xl md:mb-10 md:text-4xl lg:text-5xl">
          SERVICES
        </h2>
      </div>

      {/* Carousel container */}
      <div className="relative mx-auto w-full max-w-[2560px] px-2 sm:px-4 md:px-6 lg:px-8 xl:px-6 2xl:px-8 3xl:px-12">
        {/* Left arrow - Nice styled arrow */}
        <button
          onClick={scrollPrev}
          className={`absolute left-2 top-[45%] z-10 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 border-primary/20 bg-white shadow-xl transition-all duration-300 hover:border-primary hover:bg-primary hover:text-white sm:left-4 sm:h-14 sm:w-14 md:left-6 md:h-16 md:w-16 lg:left-8 ${
            !canScrollPrev ? "opacity-40 cursor-not-allowed" : "opacity-100"
          }`}
          aria-label="Scroll left"
        >
          <ChevronLeft className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8" />
        </button>

        {/* Right arrow - Nice styled arrow */}
        <button
          onClick={scrollNext}
          className={`absolute right-2 top-[45%] z-10 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-full border-2 border-primary/20 bg-white shadow-xl transition-all duration-300 hover:border-primary hover:bg-primary hover:text-white sm:right-4 sm:h-14 sm:w-14 md:right-6 md:h-16 md:w-16 lg:right-8 ${
            !canScrollNext ? "opacity-40 cursor-not-allowed" : "opacity-100"
          }`}
          aria-label="Scroll right"
        >
          <ChevronRight className="h-6 w-6 sm:h-7 sm:w-7 md:h-8 md:w-8" />
        </button>

        {/* Embla Carousel */}
        <div className="overflow-hidden" ref={emblaRef}>
          <div className="flex gap-5 sm:gap-6 md:gap-8">
            {services.map((service) => (
              <Link
                key={service.title}
                href={service.href}
                className="group flex-shrink-0 flex-grow-0"
                style={{ flex: "0 0 auto" }}
              >
                <div className="relative h-48 w-72 overflow-hidden rounded-md shadow-lg sm:h-52 sm:w-80 md:h-56 md:w-[360px] lg:h-64 lg:w-[420px] xl:h-72 xl:w-[480px] 2xl:h-[320px] 2xl:w-[540px] 3xl:h-[360px] 3xl:w-[620px]">
                  <Image
                    src={service.image}
                    alt={service.alt}
                    fill
                    className="object-cover"
                  />
                </div>
                <h3 className="mt-2 text-center text-sm font-semibold text-primary sm:mt-3 sm:text-base md:mt-4 md:text-lg lg:text-xl">
                  {service.title}
                </h3>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
