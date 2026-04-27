import Link from "next/link"
import Image from "next/image"
import { Mail, Phone } from "lucide-react"

export function Footer() {
  return (
    <footer className="bg-primary section-padding-x py-5 sm:py-6 md:py-8 lg:py-10">
      <div className="mx-auto max-w-fluid-7xl">
        {/* Mobile Layout - Stacked */}
        <div className="flex flex-col items-center gap-4 md:hidden">
          {/* Logo */}
          <Link href="/">
            <Image
              src="/images/JTSWPPP Logo.svg"
              alt="JT SWPPP"
              width={500}
              height={140}
              className="h-24 w-auto brightness-0 invert sm:h-32"
            />
          </Link>

          {/* Tagline */}
          <div className="text-center">
            <p className="text-base text-primary-foreground font-medium sm:text-lg">
              You're a builder, not a SWPPPer.
            </p>
            <p className="text-xs text-primary-foreground/80 sm:text-sm mt-1">
              Reach out today for your customized solution.
            </p>
          </div>

          {/* Contact Info */}
          <div className="flex flex-col items-center gap-2">
            <Link
              href="mailto:solutions@jtswppp.com"
              className="group flex items-center gap-2 text-primary-foreground transition-colors hover:text-primary-foreground/80"
            >
              <Mail className="h-4 w-4 sm:h-5 sm:w-5" />
              <span className="text-sm font-medium sm:text-base">solutions@jtswppp.com</span>
            </Link>
            <Link
              href="tel:+14353137468"
              className="group flex items-center gap-2 text-primary-foreground transition-colors hover:text-primary-foreground/80"
            >
              <Phone className="h-4 w-4 sm:h-5 sm:w-5" />
              <span className="text-sm font-medium sm:text-base">435.313.7468</span>
            </Link>
          </div>
        </div>

        {/* Desktop Layout - Text on left, logo centered */}
        <div className="hidden md:block relative">
          {/* Logo - Absolutely centered, slightly lower */}
          <div className="absolute left-1/2 top-[55%] -translate-x-1/2 -translate-y-1/2">
            <Link href="/">
              <Image
                src="/images/JTSWPPP Logo.svg"
                alt="JT SWPPP"
                width={500}
                height={140}
                className="h-36 w-auto brightness-0 invert lg:h-44 xl:h-52"
              />
            </Link>
          </div>

          {/* Left - Tagline and Contact Info stacked */}
          <div className="flex flex-col gap-3">
            {/* Tagline */}
            <div>
              <p className="text-base text-primary-foreground font-medium lg:text-lg xl:text-xl">
                You're a builder, not a SWPPPer.
              </p>
              <p className="text-xs text-primary-foreground/80 lg:text-sm xl:text-base mt-0.5">
                Reach out today for your customized solution.
              </p>
            </div>

            {/* Contact Info */}
            <div className="flex flex-col gap-1.5">
              <Link
                href="mailto:solutions@jtswppp.com"
                className="group flex items-center gap-2 text-primary-foreground transition-colors hover:text-primary-foreground/80"
              >
                <Mail className="h-4 w-4 lg:h-5 lg:w-5" />
                <span className="text-sm font-medium lg:text-base xl:text-lg">solutions@jtswppp.com</span>
              </Link>
              <Link
                href="tel:+14353137468"
                className="group flex items-center gap-2 text-primary-foreground transition-colors hover:text-primary-foreground/80"
              >
                <Phone className="h-4 w-4 lg:h-5 lg:w-5" />
                <span className="text-sm font-medium lg:text-base xl:text-lg">435.313.7468</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Copyright with left-side line on desktop */}
        <div className="mt-2 sm:mt-3">
          <div className="hidden md:block w-48 lg:w-56 xl:w-64 border-t border-primary-foreground/20 mb-2"></div>
          <p className="text-[10px] text-primary-foreground/50 sm:text-xs text-center md:text-left">
            © {new Date().getFullYear()} JT SWPPP. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}