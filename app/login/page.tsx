import Link from "next/link"
import Image from "next/image"
import { LoginForm } from "@/components/auth/login-form"

interface LoginPageProps {
  searchParams?: Promise<{
    next?: string | string[]
  }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  // Resolve `next` server-side to avoid client-side search-param hooks in this route.
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const nextValue = resolvedSearchParams?.next
  const nextPath = Array.isArray(nextValue) ? nextValue[0] : nextValue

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

        <div>
          <blockquote className="space-y-4">
            <p className="text-fluid-xl leading-relaxed text-primary-foreground/90">
              &ldquo;JT SWPPP has transformed how we manage compliance across our 15 construction sites. The AI
              detection catches issues we would have missed, and the real-time alerts have saved us from multiple
              potential violations.&rdquo;
            </p>
            <footer className="text-primary-foreground/70">
              <p className="font-medium text-primary-foreground">Michael Torres</p>
              <p className="text-sm">VP of Operations, BuildRight Construction</p>
            </footer>
          </blockquote>
        </div>

        <div className="flex items-center gap-fluid-lg text-fluid-sm text-primary-foreground/60">
          <div>
            <p className="text-fluid-2xl font-bold text-primary-foreground">500+</p>
            <p>Sites Monitored</p>
          </div>
          <div className="h-10 w-px bg-primary-foreground/20" />
          <div>
            <p className="text-fluid-2xl font-bold text-primary-foreground">99.9%</p>
            <p>Detection Rate</p>
          </div>
          <div className="h-10 w-px bg-primary-foreground/20" />
          <div>
            <p className="text-fluid-2xl font-bold text-primary-foreground">$2M+</p>
            <p>Fines Prevented</p>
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
            <h1 className="text-fluid-2xl font-bold tracking-tight text-foreground">Welcome back</h1>
            <p className="text-fluid-base text-muted-foreground">Sign in to your account to continue</p>
          </div>

          <LoginForm initialNextPath={nextPath} />

          <p className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="font-medium text-accent hover:underline">
              Start your free trial
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
