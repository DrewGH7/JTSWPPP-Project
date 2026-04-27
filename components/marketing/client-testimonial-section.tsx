export function ClientTestimonialSection() {
  return (
    <section className="bg-muted/30 section-padding-x section-padding-y">
      <div className="mx-auto max-w-fluid-7xl">
        <div className="text-center" style={{ marginBottom: 'clamp(1.5rem, 4vw, 3rem)' }}>
          <h2 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl lg:text-6xl">
            What Our Clients Say
          </h2>
          <p className="mx-auto text-base text-muted-foreground sm:text-lg md:text-xl lg:text-2xl" style={{ marginTop: 'clamp(0.75rem, 2vw, 1rem)', maxWidth: 'min(42rem, 90%)' }}>
            Hear directly from our satisfied clients about their experience working with JT SWPPP.
          </p>
        </div>

        <div className="flex justify-center">
          {/* Video Container */}
          <div style={{ width: '100%', maxWidth: 'min(48rem, 85vw)' }}>
            <div
              className="overflow-hidden bg-black shadow-2xl"
              style={{
                aspectRatio: '16/9',
                borderRadius: 'clamp(0.5rem, 1.5vw, 1rem)',
                border: '1px solid var(--border)'
              }}
            >
              <video
                src="/ClientTestimonial.mov"
                controls
                playsInline
                className="h-full w-full object-cover"
              >
                Your browser does not support the video tag.
              </video>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
