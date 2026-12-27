import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { queryOptions } from "@tanstack/react-query";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Shield,
  Star,
  Wrench,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { CategoryCard } from "@/components/CategoryCard";
import { FeatureCard } from "@/components/FeatureCard";
import { getCategories } from "@/lib/categories.functions";

type Category = Awaited<ReturnType<typeof getCategories>>[number];

const categoriesQueryOptions = () =>
  queryOptions<Category[]>({
    queryKey: ["categories"],
    // The landing page must never blank out if the categories fetch hiccups.
    queryFn: async () => {
      try {
        const result = await getCategories();
        return Array.isArray(result) ? result : [];
      } catch (error) {
        console.error("Failed to load categories", error);
        return [];
      }
    },
  });


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FixNear India — Trusted Electronics Repair Technicians" },
      { name: "description", content: "Connect with verified electronics repair technicians near you in India. Laptops, ACs, TVs, washing machines, and more." },
      { property: "og:title", content: "FixNear India — Trusted Electronics Repair Technicians" },
      { property: "og:description", content: "Connect with verified electronics repair technicians near you in India. Laptops, ACs, TVs, washing machines, and more." },
      { property: "og:image", content: "/images/hero-technician.jpg" },
      { name: "twitter:image", content: "/images/hero-technician.jpg" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(categoriesQueryOptions()),
  errorComponent: ({ error }) => (
    <div role="alert" className="p-8 text-center text-muted-foreground">
      {error instanceof Error ? error.message : "This page did not load."}
    </div>
  ),
  notFoundComponent: () => <div className="p-8 text-center">Page not found.</div>,
  component: HomePage,

});

const features = [
  {
    title: "Verified Technicians",
    description: "Every technician is identity-verified, skill-checked, and reviewed by real customers.",
    Icon: Shield,
  },
  {
    title: "Nearby Matching",
    description: "We connect you with the closest available technician, reducing wait times and travel costs.",
    Icon: MapPin,
  },
  {
    title: "Fair Pricing",
    description: "Get transparent estimates before work begins. No hidden charges, no surprise fees.",
    Icon: CheckCircle2,
  },
  {
    title: "Fast Turnaround",
    description: "Most repairs are scheduled same-day or next-day, with real-time status updates.",
    Icon: Clock,
  },
  {
    title: "Wide Coverage",
    description: "From laptops and TVs to ACs, washing machines, inverters, and more — we cover it.",
    Icon: Wrench,
  },
  {
    title: "Easy Booking",
    description: "Describe your issue, upload a photo, choose a slot, and relax while we handle the rest.",
    Icon: Calendar,
  },
];

const steps = [
  {
    title: "Describe the problem",
    description: "Select your device category, add symptoms, and upload photos if needed.",
    Icon: Zap,
  },
  {
    title: "Get matched",
    description: "Our system finds nearby technicians based on skill, availability, and distance.",
    Icon: MapPin,
  },
  {
    title: "Repair & review",
    description: "Approve the estimate, get the repair done, and rate your experience.",
    Icon: Star,
  },
];

function HomePage() {
  const { data: categories } = useSuspenseQuery(categoriesQueryOptions());
  const { isAuthenticated } = useAuth();

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden px-4 pb-20 pt-28 sm:px-6 lg:px-8 lg:pb-28 lg:pt-36">
        <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <div className="absolute -right-24 -top-24 h-[520px] w-[520px] rounded-full bg-primary/14 blur-3xl" />
          <div className="absolute -bottom-36 -left-24 h-[440px] w-[440px] rounded-full bg-accent/60 blur-3xl dark:bg-accent/35" />
        </div>

        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium text-primary">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Now serving Bangalore, expanding across India
            </div>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Trusted repair technicians, <span className="text-primary">near you.</span>
            </h1>
            <p className="mt-6 max-w-lg text-lg text-muted-foreground">
              FixNear India connects customers with verified electronics repair experts. From laptops to air conditioners, get reliable help at fair prices.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={isAuthenticated ? "/new-request" : "/auth"}>
                <Button size="lg" className="group gap-2 font-medium">
                  Book a Repair <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Button>
              </Link>
              <Link to="/register-technician">
                <Button size="lg" variant="outline" className="font-medium">
                  Become a Technician
                </Button>
              </Link>
            </div>
            <div className="mt-10 flex items-center gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>Verified pros</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>Transparent pricing</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>Quick turnaround</span>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="relative"
          >
            <div className="glass-card group aspect-[4/3] overflow-hidden rounded-3xl p-2">
              <div className="h-full w-full overflow-hidden rounded-[1.1rem]">
                <img
                  src="/images/hero-technician.jpg"
                  alt="Professional technician repairing a laptop in a modern Indian electronics repair shop"
                  className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                  loading="eager"
                />
              </div>
            </div>

            {/* Subtle top-right response SLA pill on desktop */}
            <div className="glass-pill absolute -right-3 -top-4 hidden items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-foreground lg:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="tabular-nums">Response SLA: 6h</span>
              <span className="text-muted-foreground">• Live Preview</span>
            </div>

            {/* Floating frosted glass verified technician match preview */}
            <div className="glass-card mt-4 rounded-2xl p-4 lg:absolute lg:-bottom-8 lg:-left-8 lg:mt-0 lg:w-80 lg:shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/14 text-primary ring-1 ring-primary/25">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      Verified Match
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      AC &amp; Appliance Specialist
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-xs font-semibold tabular-nums text-primary">
                  <Star className="h-3 w-3 fill-current" /> 4.9
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-primary" />
                  <span className="tabular-nums">~15 min match</span>
                </span>
                <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Sample preview
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {["AC Repair", "Laptop", "Washing Machine"].map((label) => (
                  <Link
                    key={label}
                    to={isAuthenticated ? "/new-request" : "/auth"}
                    className="rounded-full border border-border/70 bg-background/60 px-2.5 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                  >
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Categories */}
      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">What do you need fixed?</h2>
            <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
              Choose from a wide range of electronics and appliances. Each category connects you to specialists trained for that device.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((category, index) => (
              <CategoryCard
                key={category.id}
                name={category.name}
                icon={category.icon ?? "wrench"}
                description={category.description ?? undefined}
                index={index}
              />
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-border/60 bg-card/25 px-4 py-20 backdrop-blur-sm sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">How it works</h2>
            <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
              Three simple steps to get your device back in working order.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {steps.map((step, index) => (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-50px" }}
                transition={{ duration: 0.4, delay: index * 0.1 }}
                className="glass-card card-interactive relative flex flex-col items-center rounded-2xl p-8 text-center"
              >
                <div className="brand-badge flex h-14 w-14 items-center justify-center rounded-2xl text-primary-foreground">
                  <step.Icon className="h-6 w-6" />
                </div>
                <div className="mt-6">
                  <h3 className="text-xl font-semibold text-foreground">{step.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{step.description}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Why FixNear India?</h2>
            <p className="mx-auto mt-4 max-w-2xl text-muted-foreground">
              Built for Indian homes and technicians, with trust, speed, and transparency at the center.
            </p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, index) => (
              <FeatureCard
                key={feature.title}
                title={feature.title}
                description={feature.description}
                Icon={feature.Icon}
                index={index}
              />
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="winter-cta relative overflow-hidden rounded-3xl px-6 py-16 text-primary-foreground sm:px-12 lg:px-20">
            <div className="absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/14 blur-3xl" aria-hidden="true" />
            <div className="absolute -bottom-20 -left-20 h-80 w-80 rounded-full bg-sky-200/18 blur-3xl" aria-hidden="true" />
            <div className="relative mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Ready to fix what's broken?</h2>
              <p className="mt-4 text-lg text-primary-foreground/80">
                Join thousands of customers who trust FixNear India for fast, reliable repairs.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link to={isAuthenticated ? "/new-request" : "/auth"}>
                  <Button size="lg" variant="secondary" className="group gap-2 font-medium">
                    Get Started <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </Button>
                </Link>
                <Link to="/about">
                  <Button size="lg" variant="outline" className="border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground">
                    Learn More
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
