import { Navbar } from "@/components/marketing/navbar"
import { Footer } from "@/components/marketing/footer"
import Image from "next/image"

const founders = [
  {
    name: "Jonah Joines",
    role: "Co-founder",
    department: "Operations",
    image: "/images/JonahHeadShot.jpeg",
    alt: "Jonah Joines - Co-Founder of JT SWPPP",
  },
  {
    name: "Tyler Awerkamp",
    role: "Co-founder",
    department: "Sales & Marketing",
    image: "/images/TylerHeadShot.jpeg",
    alt: "Tyler Awerkamp - Co-Founder of JT SWPPP",
  },
]

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="pt-14 xl:pt-16">
        {/* Founders Section */}
        <section className="bg-slate-50 section-padding-x py-12 sm:py-14 md:py-16 lg:py-20">
          <div className="mx-auto max-w-fluid-6xl">
            {/* Founder Photos */}
            <div className="flex flex-row items-center justify-center gap-4 sm:gap-10 md:gap-12 lg:gap-16 mb-16 sm:mb-24 md:mb-28 lg:mb-32">
              {founders.map((founder) => (
                <div key={founder.name} className="relative">
                  {/* Photo Container */}
                  <div className="relative h-40 w-32 overflow-hidden shadow-lg sm:h-64 sm:w-56 md:h-72 md:w-64 lg:h-80 lg:w-72">
                    <Image
                      src={founder.image}
                      alt={founder.alt}
                      fill
                      className="object-cover object-[center_5%]"
                    />
                  </div>

                  {/* Name Tag - positioned bottom right, extending outside */}
                  <div className="absolute -bottom-5 -right-2 bg-[#2a2f33] text-white pl-2 pr-3 py-1.5 shadow-lg w-28 sm:-bottom-10 sm:-right-4 sm:pl-4 sm:pr-8 sm:py-3 sm:w-44 md:-bottom-12 md:-right-6 md:pl-5 md:pr-10 md:w-52 lg:-bottom-14 lg:pl-6 lg:pr-12 lg:w-60">
                    <h3 className="text-[10px] font-bold text-left whitespace-nowrap sm:text-lg md:text-xl sm:whitespace-normal">
                      {founder.name}
                    </h3>
                    <p className="text-[9px] text-white/90 text-left sm:text-sm md:text-base">
                      {founder.role}
                    </p>
                    <p className="text-[9px] text-white/90 text-left sm:text-sm md:text-base">
                      {founder.department}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* About the Founders */}
            <div className="max-w-5xl mx-auto lg:max-w-6xl xl:max-w-7xl">
              <h2 className="text-xl font-bold text-foreground mb-3 sm:mb-4 sm:text-2xl md:text-3xl lg:text-4xl">
                About the Founders
              </h2>

              <div className="space-y-2.5 text-sm leading-relaxed text-muted-foreground sm:space-y-3 sm:text-base sm:leading-relaxed md:text-lg md:leading-relaxed">
                <p>
                  Jonah Joines and Tyler Awerkamp, founders of JT SWPPP, began their journey not in an office, but on the ground, engaged in construction cleanup. This hands-on experience provided us with firsthand insight into the daily challenges, tight schedules, and operational demands that general contractors face on every Utah construction site.
                </p>

                <p>
                  Our pivot into specialized Stormwater Pollution Prevention Plans (SWPPP) was driven by a direct, real-world need. A co-founder's father, a seasoned general contractor in St. George, Utah, sought reliable SWPPP support. We saw the complexities, the potential for costly SWPPP non-compliance, and the need for truly efficient stormwater solutions that resonated with a GC's perspective. This wasn't just another service to offer; it was a mission to solve a problem we understood and appreciated having potential to help GC's and the environment.
                </p>

                <p>
                  This personal connection ignited our commitment. We became certified SWPPP experts, spending the last couple years mastering compliance regulations and best practices. However, even with our growing expertise, we recognized a persistent gap in the industry: traditional SWPPP inspection processes were often manual, prone to inconsistency, and could lead to unexpected costs and delays for busy general contractors.
                </p>

                {/* Pull Quote */}
                <blockquote className="my-5 sm:my-8 md:my-10 lg:my-12 border-l-4 border-primary pl-4 sm:pl-5 md:pl-6">
                  <p className="text-base font-medium text-foreground italic sm:text-lg md:text-xl lg:text-2xl leading-snug sm:leading-relaxed">
                    "We're builders at heart. We're not just another vendor; we're your compliance partner."
                  </p>
                </blockquote>

                <p>
                  This recognition led to our transformation. Today, JT SWPPP stands apart as a tech-forward SWPPP company, leveraging cutting-edge innovation to overcome these challenges. Our pioneering use of AI cameras on job sites to conduct and file SWPPP inspections is at the core of our solution. This technology fundamentally changes the game, making our inspection process significantly more reliable, inherently more cost-efficient, and ultimately less expensive for general contractors like you.
                </p>

                <p>
                  At the end of the day, we're builders at heart. We match that hands-on experience with technology that actually makes a difference on site. We're not just another vendor; we're your compliance partner. We'll get to know your project, make sure your inspections are handled correctly, and save you money in the process. Let us cover your back on SWPPP, so you can keep your project moving forward.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Video Section */}
        <section className="bg-muted/30 section-padding-x pt-8 pb-14 sm:pt-10 sm:pb-16 md:pt-12 md:pb-20">
          <div className="mx-auto max-w-fluid-4xl xl:max-w-fluid-5xl 2xl:max-w-fluid-6xl">
            <div className="text-center mb-6 sm:mb-8">
              <h2 className="text-xl font-bold text-foreground sm:text-2xl md:text-3xl lg:text-4xl">
                Learn More About Us
              </h2>
            </div>

            {/* Founders Video - YouTube Embed */}
            <div className="aspect-video w-full rounded-lg overflow-hidden shadow-lg">
              <iframe
                className="w-full h-full"
                src="https://www.youtube.com/embed/0jLMfCEDiLw"
                title="Learn More About JT SWPPP"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
