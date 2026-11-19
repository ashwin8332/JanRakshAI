import type { Metadata } from "next"
import EventsContent from "./events-content"

export const metadata: Metadata = {
  title: "Events",
  description: "Summits, demos, workshops and training programmes from JanRakshAI.",
}

// Re-evaluate hourly so events move from "upcoming" to "past" on their own
export const revalidate = 3600

export default function Page() {
  return <EventsContent />
}
