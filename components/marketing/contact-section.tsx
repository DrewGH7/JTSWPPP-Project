import { Phone, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"
import Link from "next/link"

export function ContactSection() {
  return (
    <section id="contact" className="bg-primary section-padding-x section-padding-y">
      <div className="mx-auto max-w-fluid-7xl text-center">
        <h2
          className="text-4xl font-normal tracking-[0.12em] text-primary-foreground sm:text-5xl md:text-6xl"
          style={{ transform: "scaleX(1.05)" }}
        >
          CONTACT US
        </h2>
        <p className="mt-6 text-lg text-primary-foreground/80 sm:text-xl">
          Ready to simplify your SWPPP compliance? Get in touch today.
        </p>

        <div className="mt-10 flex flex-col items-center justify-center gap-6 sm:flex-row sm:gap-10">
          {/* Phone */}
          <Link
            href="tel:+14353137468"
            className="group flex items-center gap-3 text-primary-foreground transition-colors hover:text-accent"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-foreground/10 transition-colors group-hover:bg-accent/20">
              <Phone className="h-6 w-6" />
            </div>
            <span className="text-lg font-medium sm:text-xl">(435) 313-7468</span>
          </Link>

          {/* Email */}
          <Link
            href="mailto:info@jtswppp.com"
            className="group flex items-center gap-3 text-primary-foreground transition-colors hover:text-accent"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-foreground/10 transition-colors group-hover:bg-accent/20">
              <Mail className="h-6 w-6" />
            </div>
            <span className="text-lg font-medium sm:text-xl">info@jtswppp.com</span>
          </Link>
        </div>

        <div className="mt-10">
          <Button
            asChild
            size="lg"
            className="bg-accent text-accent-foreground hover:bg-accent/90 text-lg px-8 py-6"
          >
            <Link href="tel:+14353137468">
              <Phone className="mr-2 h-5 w-5" />
              Call Now
            </Link>
          </Button>
        </div>
      </div>
    </section>
  )
}
