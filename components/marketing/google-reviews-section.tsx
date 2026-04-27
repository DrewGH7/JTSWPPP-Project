"use client"

import { Star } from "lucide-react"
import Image from "next/image"
import useEmblaCarousel from "embla-carousel-react"
import { useEffect, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

const reviews = [
  {
    name: "Matthew Erdmann",
    rating: 5,
    timeAgo: "2 weeks ago",
    text: "Great service, its so nice to have someone take care of SWPPP so I don't have to.",
    image: "/images/Google Reviews/Matthew Erdman.png",
  },
  {
    name: "David Whitaker",
    rating: 5,
    timeAgo: "36 weeks ago",
    text: "I'm a custom builder in northern Utah and Tyler with JT came to my office and met my team. JT has a very compelling solution to some of the biggest pain points builders deal with. He provided clear and competitive pricing for all of the services JT provides. They are professional, responsive, and really innovative. Highly recommend.",
    image: "/images/Google Reviews/David Whittaker.png",
  },
  {
    name: "Jeff Southard",
    rating: 5,
    timeAgo: "35 weeks ago",
    text: "We have worked with JT Worx now for about a year. They have been wonderful to work with - always available to answer calls or questions and make managing the SWPPP on our site easy!",
    image: "/images/Google Reviews/Jeff Southard.png",
  },
  {
    name: "Jake Joines",
    rating: 5,
    timeAgo: "48 weeks ago",
    text: "These guys provide great services! They can do the swppp site plan, application, weekly inspections, manage swppp requirements and more. They are always quick to respond and very helpful.",
    image: "/images/Google Reviews/Jake Joines.png",
  },
  {
    name: "Dusk Batch",
    rating: 5,
    timeAgo: "12 weeks ago",
    text: "Super easy and hassle free these guys are very easy to work with highly recommended Jeff DutchBoy construction",
  },
]

function getInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)
}

function getAvatarColor(name: string) {
  const colors = [
    "bg-blue-500",
    "bg-green-500",
    "bg-purple-500",
    "bg-orange-500",
    "bg-teal-500",
    "bg-pink-500",
    "bg-indigo-500",
    "bg-red-500",
  ]
  const index = name.charCodeAt(0) % colors.length
  return colors[index]
}

function ReviewCard({ review }: { review: typeof reviews[0] }) {
  return (
    <div className="bg-background rounded-xl p-5 sm:p-6 shadow-sm border border-border hover:shadow-md transition-shadow h-full">
      {/* Reviewer Header */}
      <div className="flex items-start gap-3 mb-3">
        {review.image ? (
          <Image
            src={review.image}
            alt={review.name}
            width={40}
            height={40}
            className="flex-shrink-0 h-10 w-10 rounded-full object-cover"
          />
        ) : (
          <div
            className={`flex-shrink-0 h-10 w-10 rounded-full flex items-center justify-center text-white font-medium text-sm ${getAvatarColor(review.name)}`}
          >
            {getInitials(review.name)}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="font-medium text-foreground truncate">{review.name}</p>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5">
              {[...Array(5)].map((_, i) => (
                <Star
                  key={i}
                  className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400"
                />
              ))}
            </div>
            <span className="text-xs text-muted-foreground">{review.timeAgo}</span>
          </div>
        </div>
      </div>

      {/* Review Text */}
      <p className="text-sm text-muted-foreground leading-relaxed line-clamp-4">
        {review.text}
      </p>

      {/* Google Attribution */}
      <div className="mt-4 pt-3 border-t border-border/50 flex items-center gap-1.5">
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        <span className="text-xs text-muted-foreground">Posted on Google</span>
      </div>
    </div>
  )
}

export function GoogleReviewsSection() {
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

    // Embla exposes the current scroll state synchronously, but we defer the initial sync to the next frame so
    // React is not forced into an immediate state update during effect execution.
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
    <section className="bg-muted/30 section-padding-x pt-8 sm:pt-10 md:pt-12 lg:pt-14 pb-20 sm:pb-24 md:pb-28 lg:pb-32">
      <div className="mx-auto max-w-fluid-7xl">
        {/* Title */}
        <h2 className="mb-6 text-center text-2xl font-semibold text-primary sm:mb-8 sm:text-3xl md:mb-10 md:text-4xl lg:text-5xl">
          GOOGLE REVIEWS
        </h2>

        {/* Rating Summary - Centered */}
        <div className="flex flex-col items-center mb-10 sm:mb-14">
          <div className="flex items-center gap-3 mb-2">
            <span className="text-2xl font-medium text-foreground sm:text-3xl md:text-4xl">5.0</span>
            <div className="flex items-center gap-0.5">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="h-6 w-6 fill-yellow-400 text-yellow-400 sm:h-7 sm:w-7 md:h-8 md:w-8" />
              ))}
            </div>
          </div>
          <p className="text-muted-foreground text-base sm:text-lg md:text-xl">Based on 10 Google Reviews</p>
        </div>

        {/* Review Carousel */}
        <div className="relative">
          {/* Left arrow */}
          <button
            onClick={scrollPrev}
            className={`absolute -left-2 md:-left-5 top-1/2 z-10 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-primary/20 bg-white shadow-lg transition-all duration-300 hover:border-primary hover:bg-primary hover:text-white ${
              !canScrollPrev ? "opacity-40 cursor-not-allowed" : "opacity-100"
            }`}
            aria-label="Scroll left"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          {/* Right arrow */}
          <button
            onClick={scrollNext}
            className={`absolute -right-2 md:-right-5 top-1/2 z-10 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-primary/20 bg-white shadow-lg transition-all duration-300 hover:border-primary hover:bg-primary hover:text-white ${
              !canScrollNext ? "opacity-40 cursor-not-allowed" : "opacity-100"
            }`}
            aria-label="Scroll right"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Embla Carousel */}
          <div className="overflow-hidden px-2 pb-2" ref={emblaRef}>
            <div className="flex gap-4 lg:gap-6">
              {reviews.map((review, index) => (
                <div
                  key={index}
                  className="flex-shrink-0 w-[280px] md:w-[calc(50%-8px)] lg:w-[calc(33.333%-16px)]"
                >
                  <ReviewCard review={review} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
