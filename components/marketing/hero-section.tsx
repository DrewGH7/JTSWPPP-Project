import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ArrowRight, Play } from "lucide-react"

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-primary section-padding-x section-padding-y">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-accent/20 via-transparent to-transparent" />
      <div className="relative mx-auto max-w-fluid-7xl">
        <div className="grid items-center gap-fluid-lg lg:grid-cols-2">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-4 py-1.5 text-sm text-accent-foreground">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-75"></span>
                <span className="relative inline-flex h-2 w-2 rounded-full bg-accent"></span>
              </span>
              Now with AI-Powered Detection
            </div>
            <h1 className="text-fluid-4xl font-bold tracking-tight text-primary-foreground sm:text-fluid-5xl lg:text-fluid-6xl">
              <span className="text-balance">AI-Powered Construction Site Compliance Monitoring</span>
            </h1>
            <p className="mt-4 text-fluid-base leading-relaxed text-primary-foreground/80 sm:mt-6 sm:text-fluid-lg">
              Keep your construction sites compliant with stormwater regulations 24/7. Our AI-powered camera
              surveillance system detects violations in real-time and alerts you instantly, helping you avoid costly
              fines.
            </p>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <Button size="lg" asChild className="bg-accent text-accent-foreground hover:bg-accent/90">
                <Link href="/login">
                  Get Started
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="border-primary-foreground/20 bg-transparent text-primary-foreground hover:bg-primary-foreground/10"
              >
                <Play className="mr-2 h-4 w-4" />
                Watch Demo
              </Button>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-fluid-md sm:justify-start">
              <div>
                <p className="text-fluid-2xl font-bold text-primary-foreground sm:text-fluid-3xl">500+</p>
                <p className="text-fluid-xs text-primary-foreground/70 sm:text-fluid-sm">Sites Monitored</p>
              </div>
              <div className="hidden h-10 w-px bg-primary-foreground/20 sm:block md:h-12" />
              <div>
                <p className="text-fluid-2xl font-bold text-primary-foreground sm:text-fluid-3xl">99.9%</p>
                <p className="text-fluid-xs text-primary-foreground/70 sm:text-fluid-sm">Detection Accuracy</p>
              </div>
              <div className="hidden h-10 w-px bg-primary-foreground/20 sm:block md:h-12" />
              <div>
                <p className="text-fluid-2xl font-bold text-primary-foreground sm:text-fluid-3xl">24/7</p>
                <p className="text-fluid-xs text-primary-foreground/70 sm:text-fluid-sm">Monitoring</p>
              </div>
            </div>
          </div>
          <div className="relative order-first lg:order-none">
            <div className="aspect-video overflow-hidden rounded-xl border border-primary-foreground/10 bg-primary-foreground/5 shadow-2xl">
              <video
                src="/images/ReoLink Camera.mp4"
                autoPlay
                loop
                muted
                playsInline
                className="h-full w-full object-cover"
              >
                Your browser does not support the video tag.
              </video>
            </div>
            <div className="absolute -bottom-3 left-4 rounded-lg border border-border bg-card p-3 shadow-lg sm:-bottom-5 sm:-left-4 sm:p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
                  <div className="h-3 w-3 rounded-full bg-success" />
                </div>
                <div>
                  <p className="text-sm font-medium text-card-foreground">Site Compliant</p>
                  <p className="text-xs text-muted-foreground">Last checked 2 min ago</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
