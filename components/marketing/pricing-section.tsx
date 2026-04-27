import { Button } from "@/components/ui/button"
import { Check } from "lucide-react"
import Link from "next/link"

const tiers = [
  {
    name: "Starter",
    price: "$299",
    period: "/site/month",
    description: "Perfect for small projects with 1-2 cameras",
    features: [
      "Up to 2 cameras per site",
      "Real-time alerts",
      "Daily compliance reports",
      "Email support",
      "30-day video storage",
    ],
    cta: "Start Free Trial",
    popular: false,
  },
  {
    name: "Professional",
    price: "$599",
    period: "/site/month",
    description: "Ideal for mid-size construction projects",
    features: [
      "Up to 6 cameras per site",
      "Real-time alerts + SMS",
      "Weekly compliance reports",
      "Priority phone support",
      "90-day video storage",
      "Custom alert thresholds",
      "API access",
    ],
    cta: "Start Free Trial",
    popular: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "",
    description: "For large contractors with multiple sites",
    features: [
      "Unlimited cameras",
      "Multi-site dashboard",
      "Custom reporting",
      "Dedicated account manager",
      "1-year video storage",
      "SLA guarantee",
      "On-site training",
      "Custom integrations",
    ],
    cta: "Contact Sales",
    popular: false,
  },
]

export function PricingSection() {
  return (
    <section id="pricing" className="bg-background px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-accent">Pricing</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl sm:text-4xl">
            Plans that scale with your business
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Choose the plan that fits your needs. All plans include a 14-day free trial.
          </p>
        </div>
        <div className="mt-10 grid gap-6 sm:mt-16 sm:gap-8 lg:grid-cols-3">
          {tiers.map((tier) => (
            <div
              key={tier.name}
              className={`relative rounded-2xl border ${
                tier.popular ? "border-accent bg-card shadow-xl" : "border-border bg-card"
              } p-6 sm:p-8`}
            >
              {tier.popular && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                  <span className="rounded-full bg-accent px-4 py-1 text-sm font-medium text-accent-foreground">
                    Most Popular
                  </span>
                </div>
              )}
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-card-foreground">{tier.name}</h3>
                <div className="mt-2 flex items-baseline">
                  <span className="text-4xl font-bold text-card-foreground">{tier.price}</span>
                  <span className="ml-1 text-muted-foreground">{tier.period}</span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{tier.description}</p>
              </div>
              <ul className="mb-8 space-y-3">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className="h-5 w-5 shrink-0 text-accent" />
                    <span className="text-sm text-muted-foreground">{feature}</span>
                  </li>
                ))}
              </ul>
              <Button
                asChild
                className={`w-full ${tier.popular ? "bg-accent text-accent-foreground hover:bg-accent/90" : ""}`}
                variant={tier.popular ? "default" : "outline"}
              >
                <Link href="/login">{tier.cta}</Link>
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
