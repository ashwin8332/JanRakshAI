"use client"

import { useEffect } from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { VStack, HStack } from "@astryxdesign/core/Stack"
import { Button } from "@astryxdesign/core/Button"
import { Icon } from "@astryxdesign/core/Icon"
import { Text } from "@astryxdesign/core/Text"
import { EmptyState } from "@/components/page-states"

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <VStack gap={2} hAlign="center" vAlign="center" className="min-h-[60vh] p-6">
      <EmptyState
        icon={AlertTriangle}
        title="Something went wrong"
        description="This screen hit an unexpected problem. Your data is safe. Try again, or go back to the start."
        action={
          <HStack gap={2}>
            <Button label="Try again" variant="primary" icon={<Icon icon={RefreshCw} size="sm" />} onClick={reset} />
            <Button label="Go home" variant="secondary" href="/" />
          </HStack>
        }
      />
      {error.digest && <Text type="supporting">Reference: {error.digest}</Text>}
    </VStack>
  )
}
