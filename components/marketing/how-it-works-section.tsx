import { Camera, Cpu, BellRing } from "lucide-react"

const steps = [
  {
    step: "01",
    icon: Camera,
    title: "Install Cameras",
    description:
      "Our team installs weatherproof AI cameras at strategic locations across your construction site for comprehensive coverage.",
  },
  {
    step: "02",
    icon: Cpu,
    title: "AI Monitors Compliance",
    description:
      "Our advanced AI continuously analyzes camera feeds to detect sediment runoff, improper BMPs, and other compliance issues.",
  },
  {
    step: "03",
    icon: BellRing,
    title: "Receive Instant Alerts",
    description:
      "Get real-time notifications via email, SMS, or app when issues are detected, along with photos and recommended actions.",
  },
]

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-muted/50 px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">How It Works</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl sm:text-4xl">
            Simple setup, powerful protection
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Get up and running in days, not weeks. Our streamlined process ensures your sites are protected quickly.
          </p>
        </div>
        <div className="mt-10 grid gap-10 sm:mt-16 sm:gap-8 lg:grid-cols-3">
          {steps.map((step, index) => (
            <div key={step.title} className="relative">
              {index < steps.length - 1 && (
                <div className="absolute left-1/2 top-16 hidden h-0.5 w-full bg-border lg:block" />
              )}
              <div className="relative flex flex-col items-center text-center">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg">
                  <step.icon className="h-8 w-8" />
                </div>
                <span className="mb-2 text-sm font-bold text-accent">STEP {step.step}</span>
                <h3 className="mb-3 text-xl font-semibold text-foreground">{step.title}</h3>
                <p className="text-muted-foreground">{step.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
