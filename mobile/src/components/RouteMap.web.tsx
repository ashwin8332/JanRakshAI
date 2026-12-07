import { Linking } from "react-native"
import { Body, Button, Card } from "@/components/ui"
import type { Patrol } from "@/lib/types"

export interface MapStop {
  name?: string
  detail?: string
  lat: number
  lng: number
}

/** react-native-maps has no web version; in a browser preview, link out to OpenStreetMap instead. */
export function RouteMap({ stops, done }: { patrol: Patrol; stops: MapStop[]; done: number }) {
  const target = stops[Math.min(done, stops.length - 1)]
  return (
    <Card muted>
      <Body subtle>The live map shows on Android and iOS. In the browser preview, open the next stop in OpenStreetMap.</Body>
      {target ? (
        <Button
          label="Open next stop in OpenStreetMap"
          icon="open-outline"
          onPress={() => Linking.openURL(`https://www.openstreetmap.org/?mlat=${target.lat}&mlon=${target.lng}#map=18/${target.lat}/${target.lng}`)}
        />
      ) : null}
    </Card>
  )
}
