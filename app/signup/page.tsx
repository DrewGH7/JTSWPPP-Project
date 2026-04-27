import Link from "next/link"
import Image from "next/image"
import { SignupForm } from "@/components/auth/signup-form"
import { Check } from "lucide-react"

const benefits = [
  "24/7 AI-powered compliance monitoring",
  "Real-time alerts via email and SMS",
  "Detailed inspection reports",
  "14-day free trial, no credit card required",
]

export default function SignupPage() {
  return (
    <div className="flex min-h-screen">
      <div className="hidden w-1/2 bg-primary lg:flex lg:flex-col lg:justify-between lg:p-8 xl:p-12 2xl:p-16">
        <Link href="/" className="flex items-center gap-2">
          <Image
            src="/images/jtswppp-20logo.avif"
            alt="JT SWPPP"
            width={160}
            height={48}
            className="h-12 w-auto brightness-0 invert"
          />
        </Link>

        <div className="space-y-8">
          <div>
            <h2 className="text-fluid-3xl font-bold text-primary-foreground">
              Start protecting your construction sites today
            </h2>
            <p className="mt-4 text-fluid-lg text-primary-foreground/80">
              Join hundreds of construction companies using AI to maintain stormwater compliance.
            </p>
          </div>

          <ul className="space-y-4">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-center gap-3 text-primary-foreground/90">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent">
                  <Check className="h-4 w-4 text-accent-foreground" />
                </div>
                {benefit}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl bg-primary-foreground/5 p-6">
          <p className="text-primary-foreground/90">
            &ldquo;The setup was incredibly easy. We had cameras installed and the AI monitoring our sites within a
            week.&rdquo;
          </p>
          <div className="mt-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary-foreground/20" />
            <div>
              <p className="font-medium text-primary-foreground">Jennifer Adams</p>
              <p className="text-sm text-primary-foreground/60">Project Manager, Apex Builders</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex w-full items-center justify-center px-4 sm:px-6 lg:w-1/2 lg:px-8 2xl:px-12">
        <div className="w-full max-w-md space-y-8 2xl:max-w-lg">
          <div className="text-center lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2">
              <Image src="/images/jtswppp-20logo.avif" alt="JT SWPPP" width={140} height={40} className="h-10 w-auto" />
            </Link>
          </div>

          <div className="space-y-2 text-center">
            <h1 className="text-fluid-2xl font-bold tracking-tight text-foreground">Create your account</h1>
            <p className="text-fluid-base text-muted-foreground">Start your 14-day free trial</p>
          </div>

          <SignupForm />

          <p className="text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-accent hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
