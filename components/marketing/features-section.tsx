import { Camera, Bell, FileText, Globe } from "lucide-react"

const features = [
  {
    icon: Camera,
    title: "24/7 Automated Surveillance",
    description:
      "AI-powered cameras continuously monitor your construction sites for stormwater compliance violations, day and night.",
  },
  {
    icon: Bell,
    title: "Real-Time Compliance Alerts",
    description:
      "Receive instant notifications when potential violations are detected, allowing you to take immediate corrective action.",
  },
  {
    icon: FileText,
    title: "Detailed Inspection Reports",
    description:
      "Generate comprehensive compliance reports with timestamped photos and AI analysis for regulatory submissions.",
  },
  {
    icon: Globe,
    title: "Remote Site Monitoring",
    description:
      "Access live camera feeds and compliance status from anywhere through our secure web portal and mobile app.",
  },
]

export function FeaturesSection() {
  return (
    <section id="features" className="bg-background section-padding-x section-padding-y">
      <div className="mx-auto max-w-fluid-7xl">
        <div className="text-center">
          <p className="text-fluid-sm font-semibold uppercase tracking-wide text-accent">Features</p>
          <h2 className="mt-2 text-fluid-2xl font-bold tracking-tight text-foreground sm:text-fluid-3xl lg:text-fluid-4xl">
            Everything you need for compliance
          </h2>
          <p className="mx-auto mt-4 max-w-fluid-4xl text-fluid-base text-muted-foreground sm:text-fluid-lg">
            Our comprehensive platform provides all the tools you need to maintain stormwater compliance across all your
            construction sites.
          </p>
        </div>
        <div className="mt-10 grid gap-fluid-md sm:mt-16 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature) => (
            <div
              key={feature.title}
              className="group rounded-xl border border-border bg-card p-6 transition-all hover:border-accent/50 hover:shadow-lg"
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-accent/10 text-accent transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
                <feature.icon className="h-6 w-6" />
              </div>
              <h3 className="mb-2 text-fluid-lg font-semibold text-card-foreground">{feature.title}</h3>
              <p className="text-fluid-sm leading-relaxed text-muted-foreground">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
