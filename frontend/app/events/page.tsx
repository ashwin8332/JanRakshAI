"use client"

import React from "react"
import Link from "next/link"
import {
  Calendar,
  MapPin,
  Clock,
  Users,
  ArrowRight,
  Shield,
  Radio,
  BarChart3,
  BookOpen,
  Award,
  ExternalLink,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

/* ─── Navbar ───────────────────────────────────────────────────────────────── */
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

/* ─── Data ────────────────────────────────────────────────────────────────── */
const upcomingEvents = [
  {
    id: 1,
    title: "Smart Policing Summit 2026",
    date: "March 15, 2026",
    time: "10:00 AM – 5:00 PM",
    location: "Bombay Exhibition Centre, Mumbai",
    category: "Conference",
    categoryColor: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
    description: "Annual summit bringing together technology leaders and law enforcement to discuss AI-driven public safety innovations.",
    attendees: 450,
    featured: true,
  },
  {
    id: 2,
    title: "JanRakshAI Platform Demo Day",
    date: "March 28, 2026",
    time: "2:00 PM – 4:00 PM",
    location: "Online (Live Stream)",
    category: "Demo",
    categoryColor: "bg-orange-500/20 text-orange-300 border-orange-500/30",
    description: "Live demonstration of the JanRakshAI platform including the new crowd density AI module and real-time patrol tracking.",
    attendees: 1200,
    featured: true,
  },
  {
    id: 3,
    title: "Community Safety Workshop – Dharavi",
    date: "April 5, 2026",
    time: "9:00 AM – 12:00 PM",
    location: "Dharavi Community Hall, Mumbai",
    category: "Workshop",
    categoryColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    description: "Hands-on workshop educating residents on using JanRakshAI's public reporting features and safety best practices.",
    attendees: 120,
    featured: false,
  },
  {
    id: 4,
    title: "AI in Law Enforcement – Policy Roundtable",
    date: "April 18, 2026",
    time: "11:00 AM – 3:00 PM",
    location: "Maharashtra Police Headquarters, Mumbai",
    category: "Roundtable",
    categoryColor: "bg-violet-500/20 text-violet-300 border-violet-500/30",
    description: "Closed-door policy discussion with senior IPS officers on ethical AI deployment in Indian police forces.",
    attendees: 60,
    featured: false,
  },
  {
    id: 5,
    title: "Hackathon: Crime Analytics Challenge",
    date: "May 10–11, 2026",
    time: "All Day",
    location: "IIT Bombay, Powai",
    category: "Hackathon",
    categoryColor: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    description: "48-hour hackathon for students and developers to build novel solutions using JanRakshAI open APIs and crime datasets.",
    attendees: 300,
    featured: false,
  },
  {
    id: 6,
    title: "Officer Training: Predictive Patrol Tools",
    date: "May 22, 2026",
    time: "8:00 AM – 2:00 PM",
    location: "Mumbai Police Training Academy",
    category: "Training",
    categoryColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
    description: "Certified training program for on-ground officers on using the patrol dashboard, body-cam integration, and emergency alerts.",
    attendees: 80,
    featured: false,
  },
]

const pastHighlights = [
  { title: "National Police Modernisation Conclave 2025", date: "Nov 2025", attendees: 600, icon: Award },
  { title: "JanRakshAI Beta Launch – Press Briefing", date: "Sep 2025", attendees: 200, icon: Radio },
  { title: "Data for Safety: A CSC Workshop", date: "Jul 2025", attendees: 95, icon: BarChart3 },
  { title: "Ethics of Predictive Policing – Academic Panel", date: "Apr 2025", attendees: 140, icon: BookOpen },
]

/* ─── Page ────────────────────────────────────────────────────────────────── */
export default function EventsPage() {
  const featured = upcomingEvents.filter((e) => e.featured)
  const regular = upcomingEvents.filter((e) => !e.featured)

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />

      {/* Hero */}
      <section className="pt-40 pb-16 px-4 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-[600px] h-[400px] bg-indigo-600/10 rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-[400px] h-[300px] bg-orange-500/8 rounded-full blur-3xl" />
        </div>
        <div className="relative mx-auto max-w-4xl text-center">
          <div className="inline-flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/20 rounded-full px-4 py-1.5 mb-6">
            <Calendar className="h-4 w-4 text-indigo-400" />
            <span className="text-sm text-indigo-300 font-medium">Events & Programs</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight mb-6">
            Learn, Collaborate &{" "}
            <span className="bg-gradient-to-r from-orange-400 to-orange-600 bg-clip-text text-transparent">
              Build Safer Cities
            </span>
          </h1>
          <p className="text-lg text-white/60 max-w-2xl mx-auto leading-relaxed">
            Join summits, workshops, hackathons, and demos organised around AI-powered public safety. Stay ahead of the curve with JanRakshAI's growing community.
          </p>
        </div>
      </section>

      {/* Featured Events */}
      <section className="py-12 px-4">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-2xl font-bold text-white mb-8">Featured Upcoming Events</h2>
          <div className="grid lg:grid-cols-2 gap-6">
            {featured.map((event) => (
              <div key={event.id} className="relative bg-gradient-to-br from-slate-800/60 to-slate-900/80 border border-white/10 rounded-2xl p-6 hover:border-orange-500/30 transition-all duration-300 group overflow-hidden">
                <div className="absolute top-0 right-0 w-48 h-48 bg-orange-500/5 rounded-full blur-3xl group-hover:bg-orange-500/10 transition-all duration-500" />
                <div className="relative">
                  <div className="flex items-start justify-between mb-4">
                    <span className={`inline-flex items-center text-xs font-semibold px-3 py-1 rounded-full border ${event.categoryColor}`}>
                      {event.category}
                    </span>
                    <span className="text-xs text-white/40 font-medium">{event.attendees}+ attendees</span>
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2 group-hover:text-orange-300 transition-colors">{event.title}</h3>
                  <p className="text-white/60 text-sm mb-5 leading-relaxed">{event.description}</p>
                  <div className="space-y-2 mb-5">
                    <div className="flex items-center gap-2 text-sm text-white/50">
                      <Calendar className="h-4 w-4 text-indigo-400 shrink-0" />
                      <span>{event.date}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-white/50">
                      <Clock className="h-4 w-4 text-indigo-400 shrink-0" />
                      <span>{event.time}</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-white/50">
                      <MapPin className="h-4 w-4 text-orange-400 shrink-0" />
                      <span>{event.location}</span>
                    </div>
                  </div>
                  <Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white border-0 group/btn">
                    Register Now
                    <ArrowRight className="ml-2 h-4 w-4 group-hover/btn:translate-x-1 transition-transform" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* All Upcoming Events */}
      <section className="py-10 px-4">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-2xl font-bold text-white mb-8">All Upcoming Events</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {regular.map((event) => (
              <div key={event.id} className="bg-slate-800/40 border border-white/8 rounded-xl p-5 hover:border-white/20 hover:bg-slate-800/60 transition-all duration-300 group flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className={`inline-flex text-xs font-semibold px-2.5 py-1 rounded-full border ${event.categoryColor}`}>
                    {event.category}
                  </span>
                  <div className="flex items-center gap-1 text-xs text-white/40">
                    <Users className="h-3.5 w-3.5" />
                    <span>{event.attendees}</span>
                  </div>
                </div>
                <h3 className="font-semibold text-white mb-2 group-hover:text-orange-300 transition-colors leading-snug">{event.title}</h3>
                <p className="text-white/50 text-sm mb-4 flex-1 leading-relaxed">{event.description}</p>
                <div className="space-y-1.5 text-xs text-white/40">
                  <div className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-indigo-400" />{event.date}</div>
                  <div className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-orange-400" />{event.location}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Past Highlights */}
      <section className="py-16 px-4 border-t border-white/5">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-2xl font-bold text-white mb-2">Past Highlights</h2>
          <p className="text-white/50 text-sm mb-8">Events we've been proud to organise and participate in.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {pastHighlights.map((item, i) => (
              <div key={i} className="bg-slate-800/30 border border-white/6 rounded-xl p-4 flex items-start gap-3">
                <div className="p-2 bg-indigo-500/10 rounded-lg shrink-0">
                  <item.icon className="h-5 w-5 text-indigo-400" />
                </div>
                <div>
                  <p className="text-sm font-medium text-white/80 leading-snug">{item.title}</p>
                  <p className="text-xs text-white/40 mt-1">{item.date} · {item.attendees} attendees</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-4 border-t border-white/5">
        <div className="mx-auto max-w-2xl text-center">
          <Shield className="h-12 w-12 text-orange-400 mx-auto mb-6 opacity-80" />
          <h2 className="text-3xl font-bold text-white mb-4">Want to Host or Co-organise an Event?</h2>
          <p className="text-white/60 mb-8">Partner with JanRakshAI to run a safety-focused workshop, training program, or technology demo in your city.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/contact">
              <Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white border-0 px-8">
                Get in Touch <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link href="/request">
              <Button variant="ghost" className="text-white/70 hover:text-white border border-white/20 hover:bg-white/10 px-8">
                Request Access
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 py-10 px-4">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-white/40 text-sm">
            <Shield className="h-4 w-4" />
            <span>© 2026 JanRakshAI. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-6 text-sm text-white/40">
            {["/about", "/contact", "/events", "/request"].map((href) => (
              <Link key={href} href={href} className="hover:text-white/70 transition-colors capitalize">{href.replace("/", "")}</Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  )
}
