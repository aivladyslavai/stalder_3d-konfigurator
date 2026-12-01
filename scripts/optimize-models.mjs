// Shrinks the scenery models used by the outdoor scene.
//
//   node scripts/optimize-models.mjs <sourceDir> <outDir>
//
// Always run it on the original, unoptimized models (for example a copy taken
// from git) so textures are not compressed twice.
//
// - Every texture becomes WebP at its original resolution (alpha is kept).
// - The two lotus models are decorative flowers 10 m+ from the camera: their
//   geometry is simplified and their 4K textures are reduced to 1K.
// - Geometry stays unquantized, so mergeByMaterial() can still merge meshes.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { MeshoptSimplifier } from 'meshoptimizer'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, simplify, textureCompress, weld } from '@gltf-transform/functions'

const MODELS = [
  'palm',
  'coconut-palm',
  'date-palm',
  'rhizome',
  'pothos',
  'float',
  'beach-chair-2',
  'cooler',
  'cocktail',
  'flipflops',
  'tropical',
  'plants',
  'loft',
  'lotus-pink',
  'lotus-white',
]

const FAR_DECOR = new Set(['lotus-pink', 'lotus-white'])

const [srcDir, outDir] = process.argv.slice(2)
if (!srcDir || !outDir) {
  console.error('usage: node scripts/optimize-models.mjs <sourceDir> <outDir>')
  process.exit(1)
}
fs.mkdirSync(outDir, { recursive: true })

await MeshoptSimplifier.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)

const mb = (n) => (n / 1e6).toFixed(1)
let before = 0
let after = 0

for (const name of MODELS) {
  const src = path.join(srcDir, `${name}.glb`)
  const out = path.join(outDir, `${name}.glb`)
  const doc = await io.read(src)
  const far = FAR_DECOR.has(name)

  // weld() only merges identical vertices, so the shape is unchanged.
  const steps = [dedup(), prune(), weld()]
  if (far) {
    steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: 0.06, error: 0.004 }))
  }
  steps.push(
    textureCompress({
      encoder: sharp,
      targetFormat: 'webp',
      quality: 88,
      ...(far ? { resize: [1024, 1024] } : {}),
    }),
  )
  await doc.transform(...steps)
  await io.write(out, doc)

  const a = fs.statSync(src).size
  const b = fs.statSync(out).size
  before += a
  after += b
  console.log(`${name.padEnd(14)} ${mb(a).padStart(6)} MB -> ${mb(b).padStart(5)} MB`)
}

console.log(`${'total'.padEnd(14)} ${mb(before).padStart(6)} MB -> ${mb(after).padStart(5)} MB`)
