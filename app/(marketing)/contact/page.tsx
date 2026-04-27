"use client"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Navbar } from "@/components/marketing/navbar"
import { Footer } from "@/components/marketing/footer"
import { Mail, Phone, CheckCircle, X } from "lucide-react"
import { useState } from "react"
import Link from "next/link"

export default function ContactPage() {
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    message: ""
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showConfirmation, setShowConfirmation] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError("")

    try {
      const zohoFormData = new FormData()
      zohoFormData.append("xnQsjsdp", "16ab95bc8effce7aec52021ec4e4d1cefb635cd04bd8befdaf100c8fed76f9e5")
      zohoFormData.append("xmIwtLD", "1b992158e44969cf36e58fae88649ef9b5a1c5426c8f13ec70bfb48af2b6d3b8be5c3dd257a404923850ee463b148bfc")
      zohoFormData.append("actionType", "TGVhZHM=")
      zohoFormData.append("returnURL", "https://jtswppp.com/contact")
      zohoFormData.append("Last Name", `${formData.firstName} ${formData.lastName}`)
      zohoFormData.append("Phone", formData.phone)
      zohoFormData.append("Email", formData.email)
      zohoFormData.append("Description", formData.message)
      zohoFormData.append("aG9uZXlwb3Q", "")

      await fetch("https://crm.zoho.com/crm/WebToLeadForm", {
        method: "POST",
        body: zohoFormData,
        mode: "no-cors",
      })

      // Zoho doesn't return a readable response with no-cors, so we assume success
      setShowConfirmation(true)
      setFormData({ firstName: "", lastName: "", email: "", phone: "", message: "" })
    } catch {
      setError("Failed to send message. Please try again or email us directly.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    })
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="pt-14 xl:pt-16">
        {/* Contact Section */}
        <section className="section-padding-x py-8 sm:py-12 md:py-14 lg:py-16">
          <div className="mx-auto max-w-2xl">
            {/* Header */}
            <div className="text-center mb-5 sm:mb-8 md:mb-10">
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl md:text-3xl lg:text-4xl">
                Contact
              </h1>
              <p className="mt-2.5 text-sm text-muted-foreground leading-relaxed sm:mt-3 sm:text-base sm:leading-relaxed md:text-lg max-w-xl mx-auto">
                Get in touch to learn more about our SWPPP services, request a quote, or ask about how we can support your next project. We're ready to assist.
              </p>
            </div>

            {/* Contact Form */}
            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5">
              <div className="grid gap-4 sm:gap-5 sm:grid-cols-2">
                <Input
                  id="firstName"
                  name="firstName"
                  placeholder="First Name"
                  required
                  value={formData.firstName}
                  onChange={handleChange}
                  className="h-9 text-sm sm:h-10 sm:text-base md:h-11 px-3 sm:px-4"
                />
                <Input
                  id="lastName"
                  name="lastName"
                  placeholder="Last Name"
                  required
                  value={formData.lastName}
                  onChange={handleChange}
                  className="h-9 text-sm sm:h-10 sm:text-base md:h-11 px-3 sm:px-4"
                />
              </div>

              <Input
                id="phone"
                name="phone"
                type="tel"
                placeholder="Phone"
                required
                value={formData.phone}
                onChange={handleChange}
                className="h-9 text-sm sm:h-10 sm:text-base md:h-11 px-3 sm:px-4"
              />

              <Input
                id="email"
                name="email"
                type="email"
                placeholder="Email"
                value={formData.email}
                onChange={handleChange}
                className="h-9 text-sm sm:h-10 sm:text-base md:h-11 px-3 sm:px-4"
              />

              <Textarea
                id="message"
                name="message"
                placeholder="Message"
                required
                rows={5}
                value={formData.message}
                onChange={handleChange}
                className="text-sm sm:text-base px-3 sm:px-4 py-2 sm:py-2.5 resize-none"
              />

              {error && (
                <p className="text-sm text-red-500 text-center">{error}</p>
              )}

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full h-9 text-sm font-semibold sm:h-10 sm:text-base md:h-11"
              >
                {isSubmitting ? "Sending..." : "Send"}
              </Button>
            </form>
          </div>
        </section>

        {/* Contact Info & Social Section */}
        <section className="bg-muted/30 section-padding-x pt-2 pb-12 sm:pt-3 sm:pb-14 md:pt-4 md:pb-16">
          <div className="mx-auto max-w-3xl">
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center sm:gap-12 md:gap-16">
              {/* Phone */}
              <Link
                href="tel:+14353137468"
                className="group flex items-center gap-2.5 text-foreground transition-colors hover:text-primary"
              >
                <Phone className="h-5 w-5 sm:h-6 sm:w-6 md:h-7 md:w-7" />
                <span className="text-base font-medium sm:text-lg md:text-xl">435.313.7468</span>
              </Link>

              {/* Email */}
              <Link
                href="mailto:solutions@jtswppp.com"
                className="group flex items-center gap-2.5 text-foreground transition-colors hover:text-primary"
              >
                <Mail className="h-5 w-5 sm:h-6 sm:w-6 md:h-7 md:w-7" />
                <span className="text-base font-medium sm:text-lg md:text-xl">solutions@jtswppp.com</span>
              </Link>
            </div>

            {/* Social Media */}
            <div className="flex items-center justify-center gap-5 sm:gap-6 md:gap-8 mt-8 sm:mt-10 md:mt-12">
              {/* Facebook */}
              <Link
                href="https://www.facebook.com/p/JT-SWPPP-61579042953666/"
                target="_blank"
                rel="noopener noreferrer"
                className="social-icon flex items-center justify-center h-12 w-12 sm:h-14 sm:w-14 md:h-16 md:w-16 rounded-full bg-primary shadow-md"
                aria-label="Facebook"
              >
                <svg className="h-5 w-5 sm:h-6 sm:w-6 md:h-7 md:w-7 fill-primary-foreground" viewBox="0 0 24 24">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                </svg>
              </Link>

              {/* Instagram */}
              <Link
                href="https://www.instagram.com/jt_swppp/"
                target="_blank"
                rel="noopener noreferrer"
                className="social-icon flex items-center justify-center h-12 w-12 sm:h-14 sm:w-14 md:h-16 md:w-16 rounded-full bg-primary shadow-md"
                aria-label="Instagram"
              >
                <svg className="h-5 w-5 sm:h-6 sm:w-6 md:h-7 md:w-7 fill-primary-foreground" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/>
                </svg>
              </Link>
            </div>
          </div>
        </section>
      </main>
      <Footer />

      {/* Confirmation Modal */}
      {showConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-background rounded-lg shadow-xl max-w-md w-full p-6 relative animate-in fade-in zoom-in duration-200">
            <button
              onClick={() => setShowConfirmation(false)}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center mb-4">
                <CheckCircle className="h-10 w-10 text-green-600" />
              </div>
              <h2 className="text-xl font-semibold text-foreground mb-2">
                Message Sent!
              </h2>
              <p className="text-muted-foreground mb-6">
                Thank you for reaching out! We'll get back to you as soon as possible.
              </p>
              <Button
                onClick={() => setShowConfirmation(false)}
                className="w-full sm:w-auto px-8"
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
