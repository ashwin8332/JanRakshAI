// Copies MapLibre's web worker into public/ so it is served as a static file.
// MapLibre 6 runs map processing in a module worker that bundlers do not emit;
// components/city-map.tsx points MapLibre at this file with setWorkerUrl().
import { copyFileSync, mkdirSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const require = createRequire(import.meta.url)
const pkgDir = dirname(require.resolve("maplibre-gl/package.json"))
const target = join(root, "public", "vendor")
mkdirSync(target, { recursive: true })
copyFileSync(join(pkgDir, "dist", "maplibre-gl-worker.mjs"), join(target, "maplibre-gl-worker.mjs"))
console.log("Copied maplibre-gl-worker.mjs to public/vendor/")
