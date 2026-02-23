"use client"

import React, { Suspense } from "react"

import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { Shield, Eye, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

type Role = "admin" | "police-leader"

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const isDemo = searchParams.get("demo") === "true"
  
  const [email, setEmail] = useState(isDemo ? "admin@janrakshai.gov" : "")
  const [password, setPassword] = useState(isDemo ? "demo123" : "")
  const [role, setRole] = useState<Role>("admin")
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    
    // Simulate login delay
    await new Promise(resolve => setTimeout(resolve, 800))
    
    // Store role in localStorage for demo purposes
    localStorage.setItem("userRole", role)
    localStorage.setItem("userEmail", email)
    
    // Redirect based on role
    if (role === "admin") {
      router.push("/admin")
    } else {
      router.push("/patrol")
    }
  }

  const handleDemoLogin = async (selectedRole: Role) => {
    setIsLoading(true)
    localStorage.setItem("userRole", selectedRole)
    localStorage.setItem("userEmail", selectedRole === "admin" ? "admin@janrakshai.gov" : "officer@janrakshai.gov")
    
    await new Promise(resolve => setTimeout(resolve, 500))
    
    if (selectedRole === "admin") {
      router.push("/admin")
    } else {
      router.push("/patrol")
    }
  }

  return (
    <div className="min-h-screen h-screen flex bg-background overflow-hidden">
      {/* Left Section - Image with theme background */}
      <div className="hidden lg:flex w-1/2 bg-gradient-to-br from-slate-900 to-indigo-950 relative items-center justify-start overflow-visible">
        <div className="absolute inset-0 opacity-30 overflow-hidden">
          <div className="absolute top-10 left-10 w-72 h-72 bg-indigo-600 rounded-full mix-blend-screen filter blur-3xl"></div>
          <div className="absolute bottom-10 right-10 w-72 h-72 bg-orange-500 rounded-full mix-blend-screen filter blur-3xl"></div>
        </div>
        <div className="relative z-12 w-full h-full flex items-center justify-start px-0">
          <img
            src="/login.png"
            alt="JanRakshAI Analyst"
            className="w-185 max-w-none h-auto object-contain translate-x-18"
            style={{
              filter: "drop-shadow(0 25px 50px rgba(0, 0, 0, 0.4))",
            }}
          />
        </div>
      </div>

      {/* Right Section - Login Form */}
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center px-6 lg:px-8 overflow-hidden bg-card">
        <div className="w-full max-w-md">
          {/* Logo */}
          <Link href="/" className="mb-8 flex items-center justify-center gap-3 group">
            <div className="relative h-12 w-12 rounded-full overflow-hidden ring-2 ring-orange-400/60 group-hover:ring-orange-400 transition-all duration-300 shadow-lg shadow-orange-500/20">
              <img src="/logo.svg" alt="JanRakshAI" className="h-full w-full object-cover" />
            </div>
            <div>
              <span className="text-xl font-bold text-foreground tracking-tight">
                JanRaksh<span className="text-orange-400">AI</span>
              </span>
              <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-[0.2em] -mt-0.5">
                Smart Safety Intelligence
              </p>
            </div>
          </Link>

          <Card className="border-border">
            <CardHeader className="text-center">
              <CardTitle className="text-2xl">Welcome back</CardTitle>
              <CardDescription>Sign in to access the command center</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin} className="space-y-4">
                {/* Role Selector */}
                <div className="space-y-2">
                  <Label>Select Role</Label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRole("admin")}
                      className={`rounded-lg border-2 p-4 text-left transition-all ${
                        role === "admin"
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-muted-foreground/30"
                      }`}
                    >
                      <div className="text-sm font-medium text-foreground">Admin</div>
                      <div className="text-xs text-muted-foreground">Command Center</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole("police-leader")}
                      className={`rounded-lg border-2 p-4 text-left transition-all ${
                        role === "police-leader"
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-muted-foreground/30"
                      }`}
                    >
                      <div className="text-sm font-medium text-foreground">Police Leader</div>
                      <div className="text-xs text-muted-foreground">Patrol Unit</div>
                    </button>
                  </div>
                </div>

                {/* Email */}
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="name@department.gov"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                {/* Password */}
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Forgot Password */}
                <div className="text-right">
                  <button type="button" className="text-sm text-primary hover:underline">
                    Forgot password?
                  </button>
                </div>

                {/* Submit */}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? "Signing in..." : "Sign In"}
                </Button>
              </form>

              {/* Demo Login */}
              <div className="mt-6">
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">Quick Demo Access</span>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Button
                    variant="outline"
                    onClick={() => handleDemoLogin("admin")}
                    disabled={isLoading}
                  >
                    Demo Admin
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleDemoLogin("police-leader")}
                    disabled={isLoading}
                  >
                    Demo Patrol
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Need access?{" "}
            <button className="text-primary hover:underline">Contact your department admin</button>
          </p>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-muted-foreground">Loading...</div>
      </div>
    }>
      <LoginForm />
    </Suspense>
  )
}
