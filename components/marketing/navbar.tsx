"use client"

import Link from "next/link"
import { useState, useEffect } from "react"
import { Phone, LogIn } from "lucide-react"
import { cn } from "@/lib/utils"

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY
      const isScrolled = scrollY > 10
      setScrolled(isScrolled)
    }

    window.addEventListener("scroll", handleScroll)
    handleScroll() // Initial check
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  return (
    <header
      className={cn(
        "fixed top-0 z-50 w-full transition-all duration-300",
        // Mobile: solid white background to match iPhone status bar
        // Desktop: semi-transparent with backdrop blur
        mobileMenuOpen
          ? "bg-white border-b-0"
          : "bg-white md:bg-background/95 md:backdrop-blur md:supports-[backdrop-filter]:bg-background/80 border-b border-border"
      )}
      style={{
        boxShadow: scrolled && !mobileMenuOpen ? "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)" : "none",
      }}
    >
      <nav className="relative mx-auto flex h-14 max-w-fluid-7xl items-center section-padding-x lg:h-14 xl:h-16 3xl:h-18">
        {/* Animated Hamburger Button - Left aligned on mobile */}
        <button
          type="button"
          className="flex h-10 w-10 shrink-0 items-center justify-start md:hidden -ml-2"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-expanded={mobileMenuOpen}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
        >
          <div className="relative w-6 h-5 flex flex-col justify-between">
            {/* Top bar */}
            <span
              className={cn(
                "absolute h-0.5 w-6 bg-foreground rounded-full transition-all duration-300 ease-in-out",
                mobileMenuOpen ? "top-1/2 -translate-y-1/2 rotate-45" : "top-0"
              )}
            />
            {/* Middle bar */}
            <span
              className={cn(
                "absolute top-1/2 -translate-y-1/2 h-0.5 w-6 bg-foreground rounded-full transition-all duration-300 ease-in-out",
                mobileMenuOpen ? "opacity-0 scale-0" : "opacity-100 scale-100"
              )}
            />
            {/* Bottom bar */}
            <span
              className={cn(
                "absolute h-0.5 w-6 bg-foreground rounded-full transition-all duration-300 ease-in-out",
                mobileMenuOpen ? "top-1/2 -translate-y-1/2 -rotate-45" : "bottom-0"
              )}
            />
          </div>
        </button>

        {/* Navigation Links - Left justified */}
        <div className="hidden items-center gap-8 md:flex xl:gap-10">
          <Link
            href="/"
            className="nav-link text-base font-medium lg:text-base xl:text-lg 3xl:text-xl"
          >
            Home
          </Link>
          <Link
            href="/services"
            className="nav-link text-base font-medium lg:text-base xl:text-lg 3xl:text-xl"
          >
            Services
          </Link>
          <Link
            href="/about"
            className="nav-link text-base font-medium lg:text-base xl:text-lg 3xl:text-xl"
          >
            About
          </Link>
          <Link
            href="/contact"
            className="nav-link text-base font-medium lg:text-base xl:text-lg 3xl:text-xl"
          >
            Contact
          </Link>
        </div>

        {/* Call Now & Client Login Buttons - Right */}
        <div className="hidden items-center gap-2.5 md:flex md:ml-auto md:-mr-1 xl:-mr-2 xl:gap-3">
          <Link
            href="tel:+14353137468"
            className="call-now-btn inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground lg:h-9 lg:px-3.5 xl:h-10 xl:gap-2 xl:px-4 xl:text-base 3xl:h-11 3xl:px-5 3xl:text-lg"
          >
            <Phone className="h-4 w-4 xl:h-4 xl:w-4 3xl:h-5 3xl:w-5" />
            Call Now
          </Link>
          <Link
            href="/login"
            className="client-login-btn inline-flex h-9 items-center justify-center gap-1.5 rounded-md border-2 border-primary px-3 text-sm font-medium text-primary lg:h-9 lg:px-3.5 xl:h-10 xl:gap-2 xl:px-4 xl:text-base 3xl:h-11 3xl:px-5 3xl:text-lg"
          >
            <LogIn className="h-4 w-4 xl:h-4 xl:w-4 3xl:h-5 3xl:w-5" />
            Client Login
          </Link>
        </div>
      </nav>

      {/* Mobile Menu with smooth animation */}
      <div
        className={cn(
          "md:hidden overflow-hidden transition-all duration-300 ease-in-out",
          mobileMenuOpen ? "max-h-[400px] opacity-100" : "max-h-0 opacity-0"
        )}
      >
        <div className="bg-white">
          {/* Divider line */}
          <div className="mx-5 border-t border-border/60" />

          <div className="px-5 py-5">
            <div className="flex flex-col space-y-1">
              <Link
                href="/"
                className="group flex items-center rounded-lg px-4 py-3 text-base font-medium text-foreground/80 transition-all duration-200 hover:bg-primary/5 hover:text-primary hover:pl-5"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="relative">
                  Home
                  <span className="absolute -bottom-0.5 left-0 h-0.5 w-0 bg-primary transition-all duration-200 group-hover:w-full" />
                </span>
              </Link>
              <Link
                href="/services"
                className="group flex items-center rounded-lg px-4 py-3 text-base font-medium text-foreground/80 transition-all duration-200 hover:bg-primary/5 hover:text-primary hover:pl-5"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="relative">
                  Services
                  <span className="absolute -bottom-0.5 left-0 h-0.5 w-0 bg-primary transition-all duration-200 group-hover:w-full" />
                </span>
              </Link>
              <Link
                href="/about"
                className="group flex items-center rounded-lg px-4 py-3 text-base font-medium text-foreground/80 transition-all duration-200 hover:bg-primary/5 hover:text-primary hover:pl-5"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="relative">
                  About
                  <span className="absolute -bottom-0.5 left-0 h-0.5 w-0 bg-primary transition-all duration-200 group-hover:w-full" />
                </span>
              </Link>
              <Link
                href="/contact"
                className="group flex items-center rounded-lg px-4 py-3 text-base font-medium text-foreground/80 transition-all duration-200 hover:bg-primary/5 hover:text-primary hover:pl-5"
                onClick={() => setMobileMenuOpen(false)}
              >
                <span className="relative">
                  Contact
                  <span className="absolute -bottom-0.5 left-0 h-0.5 w-0 bg-primary transition-all duration-200 group-hover:w-full" />
                </span>
              </Link>
            </div>

            {/* Call Now & Client Login Buttons */}
            <div className="mt-4 pt-4 border-t border-border/40 flex flex-col gap-2.5">
              <Link
                href="tel:+14353137468"
                className="call-now-btn flex h-11 items-center justify-center gap-2 w-full rounded-md bg-primary text-sm font-semibold text-primary-foreground"
                onClick={() => setMobileMenuOpen(false)}
              >
                <Phone className="h-4 w-4" />
                Call Now
              </Link>
              <Link
                href="/login"
                className="client-login-btn flex h-11 items-center justify-center gap-2 w-full rounded-md border-2 border-primary text-sm font-semibold text-primary"
                onClick={() => setMobileMenuOpen(false)}
              >
                <LogIn className="h-4 w-4" />
                Client Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
