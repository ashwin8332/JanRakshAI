import type { Metadata } from "next"
import AboutContent from "./about-content"

export const metadata: Metadata = {
  title: "About",
  description: "JanRakshAI forecasts crime risk, plans patrols and estimates crowds for Indian cities, and explains every number.",
}


export default function Page() {
  return <AboutContent />
}
