"use client"

import React, { useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  Shield,
  MapPin,
  Users,
  Bell,
  BarChart3,
  Radio,
  ArrowRight,
  CheckCircle2,
  Menu,
  X,
  ChevronDown,
  Eye,
  Zap,
  Globe,
  TrendingUp,
} from "lucide-react"
import { Button } from "@/components/ui/button"

// ─── Navbar ────────────────────────────────────────────────────────────────────
function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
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
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? "bg-slate-900/90 backdrop-blur-xl border-b border-white/10 shadow-2xl"
          : "bg-transparent"
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-20 items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-3 group">
            <div className="relative h-12 w-12 rounded-full overflow-hidden ring-2 ring-orange-400/60 group-hover:ring-orange-400 transition-all duration-300 shadow-lg shadow-orange-500/20">
              <img src="/logo.svg" alt="JanRakshAI" className="h-full w-full object-cover" />
            </div>
            <div className="hidden sm:block">
              <span className="text-xl font-bold text-white tracking-tight">
                JanRaksh<span className="text-orange-400">AI</span>
              </span>
              <p className="text-[10px] text-white/50 font-medium uppercase tracking-[0.2em] -mt-0.5">
                Smart Safety Intelligence
              </p>
            </div>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="px-4 py-2 text-sm font-medium text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-all duration-200"
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* Auth Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <Link href="/login">
              <Button
                variant="ghost"
                className="text-white/80 hover:text-white hover:bg-white/10 border border-white/20 px-5"
              >
                Sign In
              </Button>
            </Link>
            <Link href="/login?demo=true">
              <Button className="bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg shadow-orange-500/25 px-5 border-0">
                Get Started
              </Button>
            </Link>
          </div>

          {/* Mobile Toggle */}
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 text-white/80 hover:text-white"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-slate-900/95 backdrop-blur-xl border-t border-white/10">
          <div className="px-4 py-6 space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="block px-4 py-3 text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-all"
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-4 border-t border-white/10 flex gap-3">
              <Link href="/login" className="flex-1">
                <Button variant="outline" className="w-full border-white/20 text-white hover:bg-white/10">
                  Sign In
                </Button>
              </Link>
              <Link href="/login?demo=true" className="flex-1">
                <Button className="w-full bg-orange-500 hover:bg-orange-600 text-white">
                  Get Started
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </nav>
  )
}

// ─── Landing Page ──────────────────────────────────────────────────────────────
export default function LandingPage() {
  const videoRef = useRef<HTMLVideoElement>(null)

  return (
    <div className="min-h-screen bg-slate-950">
      <Navbar />

      {/* ── Hero Section with Video Background ─────────────────────────── */}
      <section className="relative w-full h-screen overflow-hidden">
        {/* Video Background */}
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
          poster="/placeholder.jpg"
        >
          <source src="/JanRakshakAI.mp4" type="video/mp4" />
        </video>

        {/* Gradient Overlays */}
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-900/50 to-slate-950/90" />
        <div className="absolute inset-0 bg-gradient-to-r from-indigo-950/30 via-transparent to-indigo-950/30" />

        {/* Hero Content */}
        <div className="relative z-10 w-full h-full flex flex-col items-center justify-center px-6">
          {/* Logo Badge */}
          <div className="mb-8 flex items-center gap-2 px-4 py-2 rounded-full border border-white/20 bg-white/5 backdrop-blur-sm">
            <div className="h-5 w-5 rounded-full overflow-hidden">
              <img src="/logo.svg" alt="" className="h-full w-full object-cover" />
            </div>
            <span className="text-sm font-medium text-white/80 tracking-wider uppercase">
              AI-Powered Crowd & Crime Intelligence
            </span>
          </div>

          <div className="text-center space-y-6 max-w-4xl">
            <h1 className="text-6xl sm:text-7xl md:text-8xl lg:text-9xl font-bold text-white tracking-tighter leading-none">
              JanRaksh<span className="bg-gradient-to-r from-orange-400 to-orange-500 bg-clip-text text-transparent">AI</span>
            </h1>

            <p
              className="text-xl md:text-2xl text-white/70 tracking-wider font-light max-w-2xl mx-auto"
              style={{ letterSpacing: "0.08em" }}
            >
              Predict. Prevent. Protect.
            </p>

            <p className="text-base text-white/50 max-w-xl mx-auto leading-relaxed">
              India&apos;s Smart Safety &amp; Crowd Intelligence platform — leveraging AI to predict crime hotspots,
              optimize patrols, and keep communities safer.
            </p>
          </div>

          {/* CTA Buttons */}
          <div className="flex gap-4 justify-center flex-wrap mt-12">
            <Link href="/login">
              <Button className="px-8 py-3 text-base bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-semibold shadow-xl shadow-orange-500/30 border-0 rounded-xl h-12 transition-all duration-300 hover:scale-105">
                Access Command Center
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Button
              onClick={() =>
                document.getElementById("features")?.scrollIntoView({ behavior: "smooth" })
              }
              variant="outline"
              className="px-8 py-3 text-base border-2 border-white/30 text-white hover:bg-white/10 font-medium bg-transparent rounded-xl h-12 transition-all duration-300"
            >
              Explore Features
              <ChevronDown className="ml-2 h-4 w-4" />
            </Button>
          </div>

          {/* Scroll indicator */}
          <div className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 animate-bounce">
            <div className="w-6 h-10 rounded-full border-2 border-white/30 flex justify-center pt-2">
              <div className="w-1.5 h-3 rounded-full bg-white/60" />
            </div>
          </div>
        </div>
      </section>

      {/* ── Stats Bar ──────────────────────────────────────────────────── */}
      <section className="relative bg-slate-900 border-y border-white/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { value: "35%", label: "Crime Reduction", icon: TrendingUp },
              { value: "2.5x", label: "Faster Response", icon: Zap },
              { value: "98%", label: "Area Coverage", icon: Globe },
              { value: "24/7", label: "Active Monitoring", icon: Eye },
            ].map((stat) => (
              <div
                key={stat.label}
                className="flex items-center gap-4 p-4 rounded-xl bg-white/5 border border-white/10 hover:border-orange-400/30 transition-all duration-300 group"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-orange-500/10 text-orange-400 group-hover:bg-orange-500/20 transition-colors">
                  <stat.icon className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-white">{stat.value}</div>
                  <div className="text-sm text-white/50">{stat.label}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features Section ───────────────────────────────────────────── */}
      <section
        id="features"
        className="relative bg-gradient-to-b from-slate-950 to-slate-900 py-24 overflow-hidden"
      >
        {/* Decorative BG */}
        <div className="absolute inset-0 opacity-30">
          <div className="absolute top-20 left-1/4 w-96 h-96 bg-indigo-600 rounded-full blur-[120px]" />
          <div className="absolute bottom-20 right-1/4 w-96 h-96 bg-orange-600 rounded-full blur-[120px]" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 mb-4">
              <span className="h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
              <span className="text-sm font-medium text-indigo-300">Core Capabilities</span>
            </div>
            <h2 className="text-4xl sm:text-5xl font-bold text-white tracking-tight mt-4">
              Advanced Analysis Tools
            </h2>
            <p className="mt-4 text-lg text-white/60">
              Intelligent crime prediction and prevention powered by real-time data
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            <FeatureCard
              icon={<BarChart3 className="h-6 w-6" />}
              title="Hotspot Analysis"
              description="AI-driven crime prediction identifies high-risk zones before incidents occur"
            />
            <FeatureCard
              icon={<MapPin className="h-6 w-6" />}
              title="Patrol Optimization"
              description="Smart route planning ensures maximum coverage with available resources"
            />
            <FeatureCard
              icon={<Users className="h-6 w-6" />}
              title="Officer Management"
              description="Real-time tracking of personnel status, assignments, and availability"
            />
            <FeatureCard
              icon={<Radio className="h-6 w-6" />}
              title="Live Monitoring"
              description="Bodycam integration and patrol tracking for situational awareness"
            />
            <FeatureCard
              icon={<Bell className="h-6 w-6" />}
              title="Alert System"
              description="Instant notifications for emergencies, backup requests, and critical updates"
            />
            <FeatureCard
              icon={<Shield className="h-6 w-6" />}
              title="FIR Management"
              description="Streamlined incident reporting from field to database with GPS tagging"
            />
          </div>
        </div>
      </section>

      {/* ── Role Section ───────────────────────────────────────────────── */}
      <section className="relative bg-slate-900 py-24 border-t border-white/10">
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-bold text-white tracking-tight">
              Role-Based Access
            </h2>
            <p className="mt-4 text-lg text-white/60">
              Tailored interfaces for different operational needs
            </p>
          </div>
          <div className="grid gap-8 lg:grid-cols-2">
            <RoleCard
              title="Admin / Command Center"
              description="Full system access for decision makers and operations controllers"
              features={[
                "City-wide crime analytics",
                "FIR and hotspot management",
                "Patrol deployment control",
                "Officer assignment",
                "Live monitoring dashboard",
              ]}
              accent="indigo"
            />
            <RoleCard
              title="Police Leader / Patrol"
              description="Streamlined mobile interface for field operations"
              features={[
                "Assigned patrol routes",
                "Real-time risk alerts",
                "Field FIR submission",
                "Bodycam control",
                "Emergency backup requests",
              ]}
              accent="orange"
            />
          </div>
        </div>
      </section>

      {/* ── CTA Section ──────────────────────────────────────────────── */}
      <section className="relative bg-gradient-to-r from-indigo-950 via-slate-950 to-indigo-950 py-20 border-t border-white/10">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute inset-0 bg-gradient-to-r from-orange-600/20 via-transparent to-indigo-600/20" />
        </div>
        <div className="relative mx-auto max-w-4xl px-4 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Ready to Transform Public Safety?
          </h2>
          <p className="text-lg text-white/60 mb-8 max-w-2xl mx-auto">
            Join the growing network of smart cities using AI-powered intelligence to protect their communities.
          </p>
          <div className="flex gap-4 justify-center flex-wrap">
            <Link href="/login">
              <Button className="px-8 py-3 h-12 text-base bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white font-semibold shadow-xl shadow-orange-500/30 border-0 rounded-xl">
                Get Started Today
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link href="/contact">
              <Button variant="outline" className="px-8 py-3 h-12 text-base border-white/30 text-white hover:bg-white/10 rounded-xl">
                Contact Us
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="relative bg-slate-950 border-t border-white/10 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 md:grid-cols-4">
            {/* Brand */}
            <div className="md:col-span-1">
              <Link href="/" className="flex items-center gap-3 mb-4">
                <div className="h-10 w-10 rounded-full overflow-hidden ring-2 ring-orange-400/40">
                  <img src="/logo.svg" alt="JanRakshAI" className="h-full w-full object-cover" />
                </div>
                <span className="text-lg font-bold text-white">
                  JanRaksh<span className="text-orange-400">AI</span>
                </span>
              </Link>
              <p className="text-sm text-white/40 leading-relaxed">
                India&apos;s Smart Safety &amp; Crowd Intelligence Platform
              </p>
            </div>

            {/* Platform */}
            <div>
              <h4 className="text-sm font-semibold text-white/80 uppercase tracking-wider mb-4">Platform</h4>
              <ul className="space-y-2">
                {["Hotspot Analysis", "Patrol Optimization", "FIR Management", "Live Monitoring"].map((item) => (
                  <li key={item}>
                    <span className="text-sm text-white/40 hover:text-white/70 transition-colors cursor-default">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Company */}
            <div>
              <h4 className="text-sm font-semibold text-white/80 uppercase tracking-wider mb-4">Company</h4>
              <ul className="space-y-2">
                {[
                  { label: "About", href: "/about" },
                  { label: "Events", href: "/events" },
                  { label: "Contact", href: "/contact" },
                  { label: "Request Access", href: "/request" },
                ].map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="text-sm text-white/40 hover:text-white/70 transition-colors">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Legal */}
            <div>
              <h4 className="text-sm font-semibold text-white/80 uppercase tracking-wider mb-4">Legal</h4>
              <ul className="space-y-2">
                {["Privacy Policy", "Terms of Service", "Security", "Compliance"].map((item) => (
                  <li key={item}>
                    <span className="text-sm text-white/40 hover:text-white/70 transition-colors cursor-default">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-sm text-white/30">
              &copy; {new Date().getFullYear()} JanRakshAI. All rights reserved.
            </p>
            <p className="text-sm text-white/30">
              Intelligent Crime Prevention Platform
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}

// ─── Components ────────────────────────────────────────────────────────────────

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode
  title: string
  description: string
}) {
  return (
    <div className="group relative rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm p-6 transition-all duration-300 hover:border-indigo-400/40 hover:bg-white/10 hover:shadow-xl hover:shadow-indigo-500/10 hover:-translate-y-1">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500/20 group-hover:text-indigo-300 transition-colors">
        {icon}
      </div>
      <h3 className="mt-4 font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm text-white/50 leading-relaxed">{description}</p>
    </div>
  )
}

function RoleCard({
  title,
  description,
  features,
  accent,
}: {
  title: string
  description: string
  features: string[]
  accent: "indigo" | "orange"
}) {
  const checkColor = accent === "indigo" ? "text-indigo-400" : "text-orange-400"
  const borderHover = accent === "indigo" ? "hover:border-indigo-400/40" : "hover:border-orange-400/40"
  const gradient = accent === "indigo" ? "from-indigo-500/20 to-indigo-900/20" : "from-orange-500/20 to-orange-900/20"

  return (
    <div
      className={`relative rounded-2xl border border-white/10 bg-gradient-to-br ${gradient} p-8 transition-all duration-300 ${borderHover} hover:shadow-xl hover:-translate-y-1`}
    >
      <h3 className="text-xl font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm text-white/50">{description}</p>
      <ul className="mt-6 space-y-3">
        {features.map((feature, i) => (
          <li key={i} className="flex items-center gap-3 text-sm text-white/70">
            <CheckCircle2 className={`h-5 w-5 ${checkColor} shrink-0`} />
            {feature}
          </li>
        ))}
      </ul>
    </div>
  )
}
