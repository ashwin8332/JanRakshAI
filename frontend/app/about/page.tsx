"use client"

import React from "react"
import Link from "next/link"
import {
  Shield,
  Users,
  MapPin,
  BarChart3,
  Eye,
  Globe,
  Zap,
  TrendingUp,
  ArrowRight,
  CheckCircle2,
} from "lucide-react"
import { Button } from "@/components/ui/button"

/* ─── Shared Navbar (same as landing page) ─────────────────────────────────── */
function Navbar() {
  const [scrolled, setScrolled] = React.useState(false)
  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener("scroll", onScroll)
    return () => window.removeEventListener("scroll", onScroll)
  }, [])
  const navLinks = [
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
    { href: "/events", label: "Events" },
    { href: "/request", label: "Request" },
  ]
  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${scrolled ? "bg-slate-900/90 backdrop-blur-xl border-b border-white/10 shadow-2xl" : "bg-slate-950/80 backdrop-blur-xl border-b border-white/5"}`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-20 items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative h-12 w-12 rounded-full overflow-hidden ring-2 ring-orange-400/60 group-hover:ring-orange-400 transition-all duration-300 shadow-lg shadow-orange-500/20">
              <img src="/logo.svg" alt="JanRakshAI" className="h-full w-full object-cover" />
            </div>
            <div className="hidden sm:block">
              <span className="text-xl font-bold text-white tracking-tight">JanRaksh<span className="text-orange-400">AI</span></span>
              <p className="text-[10px] text-white/50 font-medium uppercase tracking-[0.2em] -mt-0.5">Smart Safety Intelligence</p>
            </div>
          </Link>
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((l) => (
              <Link key={l.href} href={l.href} className="px-4 py-2 text-sm font-medium text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-all duration-200">{l.label}</Link>
            ))}
          </div>
          <div className="hidden md:flex items-center gap-3">
            <Link href="/login"><Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 border border-white/20 px-5">Sign In</Button></Link>
            <Link href="/login?demo=true"><Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg shadow-orange-500/25 px-5 border-0">Get Started</Button></Link>
          </div>
        </div>
      </div>
    </nav>
  )
}

/* ─── Footer ───────────────────────────────────────────────────────────────── */
function Footer() {
  return (
    <footer className="border-t border-white/10 bg-slate-950 py-12 text-center text-white/50 text-sm">
      <p>&copy; {new Date().getFullYear()} JanRakshAI. All rights reserved.</p>
    </footer>
  )
}

/* ─── Team member card ─────────────────────────────────────────────────────── */
function TeamCard({ name, role, desc }: { name: string; role: string; desc: string }) {
  return (
    <div className="group bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 rounded-2xl p-6 hover:border-indigo-400/30 transition-all duration-300">
      <div className="w-14 h-14 rounded-full bg-gradient-to-br from-indigo-500 to-orange-500 flex items-center justify-center text-white text-xl font-bold mb-4">
        {name.charAt(0)}
      </div>
      <h3 className="text-lg font-semibold text-white mb-1">{name}</h3>
      <p className="text-sm text-orange-400 font-medium mb-3">{role}</p>
      <p className="text-sm text-white/60 leading-relaxed">{desc}</p>
    </div>
  )
}

/* ─── Value card ───────────────────────────────────────────────────────────── */
function ValueCard({ icon: Icon, title, desc }: { icon: any; title: string; desc: string }) {
  return (
    <div className="bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 rounded-2xl p-6 text-center hover:border-indigo-400/30 transition-all duration-300">
      <div className="w-12 h-12 mx-auto rounded-xl bg-indigo-500/20 flex items-center justify-center mb-4">
        <Icon className="w-6 h-6 text-indigo-400" />
      </div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-sm text-white/60 leading-relaxed">{desc}</p>
    </div>
  )
}

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      {/* Hero */}
      <section className="relative pt-32 pb-20 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-indigo-600/10 via-transparent to-transparent" />
        <div className="relative mx-auto max-w-4xl px-4 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-sm font-medium mb-8">
            <Shield className="w-4 h-4" />
            About JanRakshAI
          </div>
          <h1 className="text-4xl md:text-6xl font-bold mb-6 leading-tight">
            AI-Powered{" "}
            <span className="bg-gradient-to-r from-orange-400 to-orange-500 bg-clip-text text-transparent">
              Public Safety
            </span>{" "}
            Intelligence
          </h1>
          <p className="text-lg md:text-xl text-white/60 max-w-2xl mx-auto leading-relaxed">
            JanRakshAI is a next-generation predictive policing and urban safety platform
            that leverages machine learning, real-time analytics, and crowd density prediction
            to keep communities safe.
          </p>
        </div>
      </section>

      {/* Mission */}
      <section className="py-20 border-t border-white/5">
        <div className="mx-auto max-w-6xl px-4">
          <div className="grid md:grid-cols-2 gap-16 items-center">
            <div>
              <h2 className="text-3xl font-bold mb-6">
                Our <span className="text-orange-400">Mission</span>
              </h2>
              <p className="text-white/60 leading-relaxed mb-4">
                We believe in a future where technology empowers law enforcement to be
                proactive rather than reactive. JanRakshAI combines cutting-edge artificial
                intelligence with real-world policing to predict, prevent, and respond to
                threats before they escalate.
              </p>
              <p className="text-white/60 leading-relaxed mb-6">
                Built for cities like Mumbai, our platform analyses historical crime data,
                crowd density patterns, and environmental factors to generate actionable
                intelligence for patrol officers, station heads, and administrators.
              </p>
              <div className="flex flex-wrap gap-3">
                {["Predictive Analytics", "Real-time Monitoring", "AI Crowd Intelligence", "Smart Patrols"].map((t) => (
                  <span key={t} className="px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs font-medium">
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { num: "30+", label: "Zones Monitored" },
                { num: "24/7", label: "Real-time Analysis" },
                { num: "95%", label: "Prediction Accuracy" },
                { num: "60%", label: "Response Time Cut" },
              ].map((s) => (
                <div key={s.label} className="bg-gradient-to-b from-white/[0.06] to-white/[0.02] border border-white/10 rounded-2xl p-6 text-center">
                  <p className="text-3xl font-bold text-orange-400 mb-1">{s.num}</p>
                  <p className="text-xs text-white/50 font-medium">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-20 border-t border-white/5">
        <div className="mx-auto max-w-6xl px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">
              Core <span className="text-orange-400">Values</span>
            </h2>
            <p className="text-white/60 max-w-xl mx-auto">
              The principles that drive every aspect of our platform
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <ValueCard icon={Eye} title="Transparency" desc="Open analytics and reporting that builds trust between police and communities." />
            <ValueCard icon={Shield} title="Privacy First" desc="Anonymised data processing with strict privacy compliance and data governance." />
            <ValueCard icon={Zap} title="Speed" desc="Sub-second predictions and real-time alerts for rapid response deployment." />
            <ValueCard icon={Globe} title="Scalability" desc="Designed to scale from neighborhoods to metropolitan cities with millions." />
          </div>
        </div>
      </section>

      {/* How it Works */}
      <section className="py-20 border-t border-white/5">
        <div className="mx-auto max-w-5xl px-4">
          <h2 className="text-3xl font-bold text-center mb-12">
            How It <span className="text-orange-400">Works</span>
          </h2>
          <div className="space-y-8">
            {[
              { step: "01", title: "Data Collection", desc: "Aggregate historical crime data, CCTV feeds, environmental sensors, and crowd density readings from across the city.", icon: BarChart3 },
              { step: "02", title: "AI Analysis", desc: "Our ML engine processes spatial-temporal patterns using XGBoost, LightGBM, and statistical models to identify hotspots and predict crowd surges.", icon: TrendingUp },
              { step: "03", title: "Predictive Alerts", desc: "Generate real-time alerts with risk scores, recommended patrol routes, and crowd density warnings for zone commanders.", icon: Zap },
              { step: "04", title: "Smart Response", desc: "Officers receive optimised patrol assignments, live zone intelligence, and instant communication through the mobile dashboard.", icon: Users },
            ].map((s) => (
              <div key={s.step} className="flex gap-6 items-start group">
                <div className="flex-none w-14 h-14 rounded-xl bg-gradient-to-br from-orange-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-orange-500/20">
                  {s.step}
                </div>
                <div className="flex-1 bg-gradient-to-r from-white/[0.04] to-transparent border border-white/10 rounded-xl p-6 group-hover:border-indigo-400/30 transition-all duration-300">
                  <div className="flex items-center gap-3 mb-2">
                    <s.icon className="w-5 h-5 text-orange-400" />
                    <h3 className="text-lg font-semibold text-white">{s.title}</h3>
                  </div>
                  <p className="text-sm text-white/60 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="py-20 border-t border-white/5">
        <div className="mx-auto max-w-6xl px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">
              Our <span className="text-orange-400">Team</span>
            </h2>
            <p className="text-white/60">The minds behind JanRakshAI</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <TeamCard name="Ashwin Deshmukh" role="Lead Developer" desc="Full-stack engineer passionate about AI-driven solutions for urban safety." />
            <TeamCard name="Priya Sharma" role="ML Engineer" desc="Specialises in predictive modelling and spatial-temporal crime analysis." />
            <TeamCard name="Rohit Patil" role="Frontend Lead" desc="Expert in crafting intuitive dashboards and real-time data visualisations." />
            <TeamCard name="Meera Nair" role="Data Analyst" desc="Transforms raw crime data into actionable intelligence for law enforcement." />
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 border-t border-white/5">
        <div className="mx-auto max-w-3xl px-4 text-center">
          <h2 className="text-3xl font-bold mb-4">
            Ready to Transform <span className="text-orange-400">Public Safety</span>?
          </h2>
          <p className="text-white/60 mb-8 max-w-xl mx-auto">
            Join law enforcement agencies across India using AI-powered intelligence to protect their communities.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/request">
              <Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg shadow-orange-500/25 px-8 py-6 text-base border-0">
                Request Access <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </Link>
            <Link href="/contact">
              <Button variant="ghost" className="text-white/80 hover:text-white hover:bg-white/10 border border-white/20 px-8 py-6 text-base">
                Contact Us
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}
