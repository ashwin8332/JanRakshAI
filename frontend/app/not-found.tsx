"use client"

import { Compass } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Button } from "@astryxdesign/core/Button"
import { EmptyState } from "@/components/page-states"

export default function NotFound() {
  return (
    <VStack gap={0} hAlign="center" vAlign="center" className="min-h-dvh bg-body p-6">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={
          <HStack gap={2}>
            <Button label="Go home" variant="primary" href="/" />
            <Button label="Sign in" variant="secondary" href="/login" />
          </HStack>
        }
      />
    </VStack>
  )
}
