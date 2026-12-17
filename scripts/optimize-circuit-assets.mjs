import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, simplify, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'

await MeshoptSimplifier.ready

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)

const TARGETS = [
  {
    id: 'concrete_road_barrier_02',
    input: 'public/assets/circuit/models/concrete_road_barrier_02/concrete_road_barrier_02.gltf',
    output: 'public/assets/circuit/models-opt/concrete_road_barrier_02.glb',
    ratio: 0.04,
    error: 0.025,
  },
  {
    id: 'old_tyre',
    input: 'public/assets/circuit/models/old_tyre/old_tyre.gltf',
    output: 'public/assets/circuit/models-opt/old_tyre.glb',
    ratio: 0.14,
    error: 0.025,
  },
  {
    id: 'street_lamp_02',
    input: 'public/assets/circuit/models/street_lamp_02/street_lamp_02.gltf',
    output: 'public/assets/circuit/models-opt/street_lamp_02.glb',
    ratio: 0.06,
    error: 0.025,
  },
]

function measureDoc(doc) {
  let tris = 0
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices()
      const pos = prim.getAttribute('POSITION')
      tris += idx ? idx.getCount() / 3 : pos ? pos.getCount() / 3 : 0
      if (pos) {
        const pMin = pos.getMin([0, 0, 0])
        const pMax = pos.getMax([0, 0, 0])
        for (let i = 0; i < 3; i++) {
          if (pMin[i] < min[i]) min[i] = pMin[i]
          if (pMax[i] > max[i]) max[i] = pMax[i]
        }
      }
    }
  }
  return {
    tris: Math.round(tris),
    size: max.map((v, i) => Number((v - min[i]).toFixed(3))),
  }
}

function dirSizeBytes(filePath) {
  const dir = path.dirname(filePath)
  let total = 0
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name)
      if (entry.isDirectory()) walk(full)
      else total += fs.statSync(full).size
    }
  }
  walk(dir)
  return total
}

function resizePropTextures(doc, maxDim = 512) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'su7-opt-'))
  try {
    for (const tex of doc.getRoot().listTextures()) {
      const img = tex.getImage()
      if (!img) continue
      const src = path.join(tmpDir, 'in.jpg')
      const dst = path.join(tmpDir, 'out.jpg')
      fs.writeFileSync(src, img)
      try {
        execFileSync('sips', ['-Z', String(maxDim), '-s', 'format', 'jpeg', '-s', 'formatOptions', '80', src, '--out', dst], {
          stdio: 'ignore',
        })
        if (fs.existsSync(dst)) {
          tex.setImage(fs.readFileSync(dst))
          tex.setMimeType('image/jpeg')
        }
      } catch {
        // Skip resize if sips is unavailable on non-macOS hosts
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

fs.mkdirSync('public/assets/circuit/models-opt', { recursive: true })

for (const target of TARGETS) {
  if (!fs.existsSync(target.input)) {
    console.warn(`[skip] missing ${target.input}`)
    continue
  }
  const beforeBytes = dirSizeBytes(target.input)
  const doc = await io.read(target.input)
  const before = measureDoc(doc)

  await doc.transform(
    weld({ tolerance: 0.0005 }),
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: target.ratio,
      error: target.error,
      lockBorder: false,
    }),
    dedup(),
    prune(),
  )
  resizePropTextures(doc, 512)

  const after = measureDoc(doc)
  await io.write(target.output, doc)
  const afterBytes = fs.statSync(target.output).size

  const triDrop = (((before.tris - after.tris) / Math.max(1, before.tris)) * 100).toFixed(1)
  console.log(
    `${target.id}: tris ${before.tris} -> ${after.tris} (-${triDrop}%) | size ${(beforeBytes / 1024).toFixed(0)}KB -> ${(afterBytes / 1024).toFixed(0)}KB | sizeM ${JSON.stringify(before.size)} -> ${JSON.stringify(after.size)}`,
  )
}
