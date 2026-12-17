import fs from 'node:fs'
import path from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'

const io = new NodeIO()
const doc = new Document()
const buffer = doc.createBuffer()
const scene = doc.createScene('SampleGPLevel')
doc.getRoot().setDefaultScene(scene)

function addMaterial(name, color, roughness = 0.85, metallic = 0.05) {
  return doc
    .createMaterial(name)
    .setBaseColorFactor(color)
    .setRoughnessFactor(roughness)
    .setMetallicFactor(metallic)
    .setDoubleSided(false)
}

function computeNormals(positions, indices) {
  const normals = new Float32Array(positions.length)
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3
    const ib = indices[i + 1] * 3
    const ic = indices[i + 2] * 3
    const ax = positions[ia], ay = positions[ia + 1], az = positions[ia + 2]
    const bx = positions[ib], by = positions[ib + 1], bz = positions[ib + 2]
    const cx = positions[ic], cy = positions[ic + 1], cz = positions[ic + 2]
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az
    const nx = e1y * e2z - e1z * e2y
    const ny = e1z * e2x - e1x * e2z
    const nz = e1x * e2y - e1y * e2x
    for (const idx of [ia, ib, ic]) {
      normals[idx] += nx
      normals[idx + 1] += ny
      normals[idx + 2] += nz
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1
    normals[i] /= len
    normals[i + 1] /= len
    normals[i + 2] /= len
  }
  return normals
}

function addMeshNode(name, positions, indices, material) {
  const posArr = new Float32Array(positions)
  const idxArr = new Uint32Array(indices)
  const normals = computeNormals(posArr, idxArr)
  const posAcc = doc
    .createAccessor(`${name}_pos`)
    .setType('VEC3')
    .setArray(posArr)
    .setBuffer(buffer)
  const norAcc = doc
    .createAccessor(`${name}_nor`)
    .setType('VEC3')
    .setArray(normals)
    .setBuffer(buffer)
  const idxAcc = doc
    .createAccessor(`${name}_idx`)
    .setType('SCALAR')
    .setArray(idxArr)
    .setBuffer(buffer)
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', posAcc)
    .setAttribute('NORMAL', norAcc)
    .setIndices(idxAcc)
    .setMaterial(material)
    .setMode(4)
  const mesh = doc.createMesh(`${name}_mesh`).addPrimitive(prim)
  const node = doc.createNode(name).setMesh(mesh)
  scene.addChild(node)
  return node
}

function addGroundRect(x0, x1, z0, z1, y, material) {
  return addMeshNode(
    material.getName().replace('_mat', ''),
    [
      x0, y, z0,
      x1, y, z0,
      x1, y, z1,
      x0, y, z1,
    ],
    [0, 2, 1, 0, 3, 2],
    material,
  )
}

function addOvalRibbon(rx, rz, width, y, segments) {
  const positions = []
  const indices = []
  const half = width / 2
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    let nx = cos / rx
    let nz = sin / rz
    const nl = Math.hypot(nx, nz) || 1
    nx /= nl
    nz /= nl
    const cx = cos * rx
    const cz = sin * rz
    positions.push(cx - nx * half, y, cz - nz * half)
    positions.push(cx + nx * half, y, cz + nz * half)
    if (i < segments) {
      const b = i * 2
      indices.push(b, b + 2, b + 1, b + 1, b + 2, b + 3)
    }
  }
  return { positions, indices }
}

function addRingWall(rx, rz, height, thickness, segments) {
  const positions = []
  const indices = []
  const pushV = (x, y, z) => {
    positions.push(x, y, z)
    return positions.length / 3 - 1
  }
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2
    const a1 = ((i + 1) / segments) * Math.PI * 2
    const p = (a, rScale, y) => {
      const c = Math.cos(a)
      const s = Math.sin(a)
      return [c * (rx + rScale), y, s * (rz + rScale)]
    }
    const in0b = p(a0, -thickness / 2, 0)
    const in1b = p(a1, -thickness / 2, 0)
    const in0t = p(a0, -thickness / 2, height)
    const in1t = p(a1, -thickness / 2, height)
    const out0b = p(a0, thickness / 2, 0)
    const out1b = p(a1, thickness / 2, 0)
    const out0t = p(a0, thickness / 2, height)
    const out1t = p(a1, thickness / 2, height)

    const i0b = pushV(...in0b), i1b = pushV(...in1b)
    const i0t = pushV(...in0t), i1t = pushV(...in1t)
    const o0b = pushV(...out0b), o1b = pushV(...out1b)
    const o0t = pushV(...out0t), o1t = pushV(...out1t)

    // inner face
    indices.push(i0b, i1t, i1b, i0b, i0t, i1t)
    // outer face
    indices.push(o0b, o1b, o1t, o0b, o1t, o0t)
    // top face
    indices.push(i0t, o0t, o1t, i0t, o1t, i1t)
  }
  return { positions, indices }
}

// Materials
const matGrass = addMaterial('grass_mat', [0.3, 0.44, 0.26, 1], 0.95, 0.02)
const matRoad = addMaterial('road_mat', [0.22, 0.24, 0.27, 1], 0.82, 0.06)
const matGravel = addMaterial('gravel_mat', [0.66, 0.59, 0.46, 1], 0.96, 0.02)
const matCurb = addMaterial('curb_mat', [0.8, 0.18, 0.18, 1], 0.65, 0.04)
const matWall = addMaterial('wall_mat', [0.8, 0.83, 0.86, 1], 0.72, 0.1)
const matCollider = addMaterial('collider_mat', [0.5, 0.5, 0.5, 1], 1, 0)

// Visual + surface-tagged meshes
addMeshNode(
  'GRASS_ground',
  [-130, 0, -100, 130, 0, -100, 130, 0, 100, -130, 0, 100],
  [0, 2, 1, 0, 3, 2],
  matGrass,
)

const road = addOvalRibbon(72, 46, 20, 0.035, 96)
addMeshNode('ROAD_sample_oval', road.positions, road.indices, matRoad)

const curb = addOvalRibbon(60.5, 34.5, 1.6, 0.06, 96)
addMeshNode('CURB_inner', curb.positions, curb.indices, matCurb)

addMeshNode(
  'GRAVEL_runoff',
  [84, 0.03, -30, 102, 0.03, -30, 102, 0.03, 30, 84, 0.03, 30],
  [0, 2, 1, 0, 3, 2],
  matGravel,
)

// Collision-only meshes (COL_* prefix => invisible in game, used as Rapier Trimesh)
addMeshNode(
  'COL_ground',
  [-140, 0, -110, 140, 0, -110, 140, 0, 110, -140, 0, 110],
  [0, 2, 1, 0, 3, 2],
  matCollider,
)
const walls = addRingWall(92, 66, 1.35, 0.7, 96)
addMeshNode('WALL_outer', walls.positions, walls.indices, matWall)
addMeshNode('COL_outer_walls', walls.positions, walls.indices, matWall)

// Spawn helper node (hidden in game; position is ground level, rotation Y = pi faces -X)
const spawnNode = doc.createNode('SPAWN_p1').setTranslation([0, 0.035, 46]).setRotation([0, 1, 0, 0])
scene.addChild(spawnNode)

const outPath = 'public/assets/levels/sample-loop.glb'
fs.mkdirSync(path.dirname(outPath), { recursive: true })
await io.write(outPath, doc)
const sizeKB = Math.round(fs.statSync(outPath).size / 1024)
console.log(`Generated ${outPath} (${sizeKB} KB)`)
