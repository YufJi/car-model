import { Suspense, useMemo } from 'react'
import * as THREE from 'three'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import type { WeatherMood } from '../types'
import { JumpRamp, KnockableCones } from './PhysicsProps'
import { cloneSurfaceRepeat, getCircuitAssets } from './circuitAssets'
import {
  HorizonMountains,
  InstancedConcreteBarriers,
  InstancedPitLamps,
  InstancedTireWalls,
  TracksideForest,
  type BarrierPlacement,
  type LampPlacement,
  type TireWallPlacement,
} from './CircuitProps'

function buildOvalRibbon(
  rx: number,
  rz: number,
  width: number,
  y = 0.03,
  uvRepeatAlong = 56,
  uvRepeatAcross = 2,
  segments = 112,
): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const halfW = width / 2

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const a = t * Math.PI * 2
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    // Outward normal of ellipse
    const nx = cos / rx
    const nz = sin / rz
    const nLen = Math.hypot(nx, nz) || 1
    const ux = nx / nLen
    const uz = nz / nLen

    const cx = cos * rx
    const cz = sin * rz
    positions.push(cx - ux * halfW, y, cz - uz * halfW)
    positions.push(cx + ux * halfW, y, cz + uz * halfW)
    uvs.push(t * uvRepeatAlong, 0, t * uvRepeatAlong, uvRepeatAcross)

    if (i < segments) {
      const base = i * 2
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

/**
 * Sloped 3D raised FIA sausage curb geometry around an oval radius
 */
function buildRaisedCurb(
  rx: number,
  rz: number,
  width: number,
  height = 0.065,
  segments = 112,
): THREE.BufferGeometry {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const halfW = width / 2

  for (let i = 0; i <= segments; i++) {
    const t = i / segments
    const a = t * Math.PI * 2
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    const nx = cos / rx
    const nz = sin / rz
    const nLen = Math.hypot(nx, nz) || 1
    const ux = nx / nLen
    const uz = nz / nLen
    const cx = cos * rx
    const cz = sin * rz

    // 4-vertex beveled profile: inner edge -> inner crown -> outer crown -> outer edge
    const offsets = [-halfW, -halfW * 0.55, halfW * 0.55, halfW]
    const heights = [0.025, height, height, 0.025]
    const vCoords = [0, 0.25, 0.75, 1]
    for (let k = 0; k < 4; k++) {
      positions.push(cx + ux * offsets[k], heights[k], cz + uz * offsets[k])
      uvs.push(t * 150, vCoords[k])
    }

    if (i < segments) {
      const b = i * 4
      for (let k = 0; k < 3; k++) {
        indices.push(b + k, b + k + 4, b + k + 1, b + k + 1, b + k + 4, b + k + 5)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export function ProvingGroundMap({ mood }: { mood: WeatherMood }) {
  const assets = useMemo(() => getCircuitAssets(), [])
  const isWet = mood === 'night'

  // Circuit ribbons & raised FIA curbs
  const circuitGeo = useMemo(() => buildOvalRibbon(215, 130, 18.5, 0.03, 72, 2.2, 112), [])
  const innerCurbGeo = useMemo(() => buildRaisedCurb(205.2, 120.2, 1.6, 0.068, 112), [])
  const outerCurbGeo = useMemo(() => buildRaisedCurb(224.8, 139.8, 1.6, 0.068, 112), [])
  const gravelRunoffGeo = useMemo(() => buildOvalRibbon(236, 149, 20, 0.012, 64, 3, 96), [])
  const innerTrackLineGeo = useMemo(() => buildOvalRibbon(206.4, 121.4, 0.28, 0.036, 40, 1, 96), [])
  const outerTrackLineGeo = useMemo(() => buildOvalRibbon(223.6, 138.6, 0.28, 0.036, 40, 1, 96), [])

  // Dedicated repeat-calibrated PBR surfaces
  const mainStraightMaps = useMemo(() => cloneSurfaceRepeat(assets.asphaltTrack, 32, 2.2), [assets])
  const pitLaneMaps = useMemo(() => cloneSurfaceRepeat(assets.asphaltPit, 22, 2), [assets])
  const driftPadMaps = useMemo(() => cloneSurfaceRepeat(assets.asphaltPit, 8, 8), [assets])
  const slalomPadMaps = useMemo(() => cloneSurfaceRepeat(assets.asphaltPit, 16, 2.4), [assets])
  const paddockConcreteMaps = useMemo(() => cloneSurfaceRepeat(assets.concrete, 14, 3), [assets])

  // 48-segment continuous outer oval concrete + Armco guardrail perimeter (visual + exact Rapier colliders)
  const perimeterSegments = useMemo(() => {
    const count = 48
    const rx = 247
    const rz = 159
    const segs: Array<{ x: number; z: number; rotY: number; len: number }> = []
    for (let i = 0; i < count; i++) {
      const a0 = (i / count) * Math.PI * 2
      const a1 = ((i + 1) / count) * Math.PI * 2
      const x0 = Math.cos(a0) * rx
      const z0 = Math.sin(a0) * rz
      const x1 = Math.cos(a1) * rx
      const z1 = Math.sin(a1) * rz
      const dx = x1 - x0
      const dz = z1 - z0
      segs.push({
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        rotY: Math.atan2(-dz, dx),
        len: Math.hypot(dx, dz) + 0.45,
      })
    }
    return segs
  }, [])

  // Real CC0 scanned Concrete Road Barriers (Pit Wall + Gantry Protection + Chicane Dividers)
  const concreteBarriers = useMemo<BarrierPlacement[]>(() => {
    const items: BarrierPlacement[] = []
    // Continuous Pit Lane separating wall along South edge of Main Straight (z = +12.6, x = -102..+84)
    // Leaves wide Pit Entry (x < -105) & Pit Exit (x > +86)
    for (let x = -100; x <= 84; x += 4.0) {
      items.push({ position: [x, 0, 12.6], rotationY: 0, scale: [2.55, 1.04, 1.45] })
    }
    // North Main Grandstand front safety wall (z = -17.5, x = +16..+126)
    for (let x = 18; x <= 126; x += 4.0) {
      items.push({ position: [x, 0, -17.5], rotationY: Math.PI, scale: [2.55, 1.06, 1.45] })
    }
    return items
  }, [])

  // Real CC0 scanned FIA Rubber Tire Barrier Walls (corners, drift arena, chicane, gantry shielding)
  const tireWalls = useMemo<TireWallPlacement[]>(() => {
    const list: TireWallPlacement[] = [
      // East Turn 1/2 apex & runoff tire walls
      { x: 236, z: -28, rotationY: Math.PI * 0.42, columns: 10, rows: 3, striped: true },
      { x: 240, z: 0, rotationY: Math.PI * 0.5, columns: 12, rows: 3, striped: true },
      { x: 236, z: 28, rotationY: Math.PI * 0.58, columns: 10, rows: 3, striped: true },
      // West Turn 3/4 apex & runoff tire walls
      { x: -236, z: -28, rotationY: -Math.PI * 0.42, columns: 10, rows: 3, striped: true },
      { x: -240, z: 0, rotationY: Math.PI * 0.5, columns: 12, rows: 3, striped: true },
      { x: -236, z: 28, rotationY: -Math.PI * 0.58, columns: 10, rows: 3, striped: true },
      // Drift Skidpad outer safety walls & center donut stack around (-68, -68)
      { x: -68, z: -68, rotationY: 0, columns: 2, rows: 4, striped: true },
      { x: -68, z: -108, rotationY: 0, columns: 10, rows: 3, striped: true },
      { x: -108, z: -68, rotationY: Math.PI / 2, columns: 10, rows: 3, striped: true },
      // South slalom chicane safety blocks
      { x: -64, z: 72, rotationY: Math.PI / 2, columns: 6, rows: 3, striped: true },
      { x: 126, z: 72, rotationY: Math.PI / 2, columns: 6, rows: 3, striped: true },
    ]
    return list
  }, [])

  // Real CC0 scanned Pit Garage architectural lamps
  const pitLamps = useMemo<LampPlacement[]>(() => {
    const list: LampPlacement[] = []
    for (let i = 0; i < 6; i++) {
      list.push({
        position: [-66 + i * 24, 5.2, 27.6],
        rotationY: Math.PI,
        scale: 1.35,
      })
    }
    return list
  }, [])

  const cones = useMemo(() => {
    const list: Array<{ x: number; z: number }> = []
    // Slalom course on South Handling Pad (z = 72)
    for (let i = 0; i < 12; i++) {
      list.push({ x: -42 + i * 13, z: 72 + (i % 2 === 0 ? -3.6 : 3.6) })
    }
    // Drift pad inner/outer ring markers around (-68, -68)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      list.push({ x: -68 + Math.cos(a) * 29, z: -68 + Math.sin(a) * 29 })
    }
    return list
  }, [])

  const lightPoles = useMemo(
    () => [
      [-172, -16],
      [-105, -16],
      [-35, -16],
      [148, -16],
      [192, -16],
      [-172, 16],
      [120, 16],
      [178, 16],
      [-115, -108],
      [-18, -110],
      [96, -110],
      [-115, 110],
      [0, 112],
      [115, 110],
    ],
    [],
  )

  const startingGridSlots = useMemo(
    () => [
      [-162, 0],
      [-171, -4.4],
      [-180, 4.4],
      [-189, -4.4],
      [-198, 4.4],
    ],
    [],
  )

  return (
    <group>
      {/* 1. Seamless Driving Floor + Continuous 48-Segment Oval Perimeter Guardrail Colliders */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[360, 0.5, 280]}
          position={[0, -0.5, 0]}
          friction={1.25}
          restitution={0.05}
        />
      </RigidBody>

      {perimeterSegments.map((seg, idx) => (
        <RigidBody
          key={idx}
          type="fixed"
          colliders={false}
          position={[seg.x, 0, seg.z]}
          rotation={[0, seg.rotY, 0]}
        >
          <CuboidCollider
            args={[seg.len / 2, 1.15, 0.45]}
            position={[0, 1.15, 0]}
            friction={0.06}
            restitution={0.22}
          />
          {/* Concrete barrier base */}
          <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[seg.len, 0.84, 0.55]} />
            <meshStandardMaterial
              color={idx % 2 === 0 ? '#cbd5e1' : '#b91c1c'}
              roughness={0.78}
              metalness={0.05}
            />
          </mesh>
          {/* Double metallic Armco W-beam guardrail */}
          <mesh position={[0, 1.12, 0]} castShadow>
            <boxGeometry args={[seg.len, 0.24, 0.16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.78} roughness={0.32} />
          </mesh>
          <mesh position={[0, 1.52, 0]} castShadow>
            <boxGeometry args={[seg.len, 0.22, 0.16]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.78} roughness={0.35} />
          </mesh>
          {/* Catch fence upper rail */}
          <mesh position={[0, 2.35, 0]}>
            <boxGeometry args={[seg.len, 0.06, 0.06]} />
            <meshStandardMaterial color="#64748b" metalness={0.7} roughness={0.4} />
          </mesh>
          {/* Galvanized vertical fence post */}
          <mesh position={[-seg.len / 2, 1.2, 0]} castShadow>
            <boxGeometry args={[0.14, 2.4, 0.14]} />
            <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.35} />
          </mesh>
        </RigidBody>
      ))}

      {/* 2. Lush Manicured Circuit Grass Turf Ground (Poly Haven CC0 grass_ground PBR) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[760, 600]} />
        <meshStandardMaterial
          map={assets.grass.map}
          normalMap={assets.grass.normalMap}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          roughnessMap={assets.grass.roughnessMap}
          color={isWet ? '#4d6b52' : '#96b384'}
          roughness={isWet ? 0.65 : 0.95}
          metalness={0.02}
        />
      </mesh>

      {/* 3. FIA Gravel Runoff Traps Outside High-Speed Oval (Poly Haven CC0 bicolour_gravel PBR) */}
      <mesh geometry={gravelRunoffGeo} receiveShadow>
        <meshStandardMaterial
          map={assets.gravel.map}
          normalMap={assets.gravel.normalMap}
          normalScale={new THREE.Vector2(1.1, 1.1)}
          roughnessMap={assets.gravel.roughnessMap}
          color={isWet ? '#7b7871' : '#d6cfc2'}
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>

      {/* 4. Outer High-Speed Oval Circuit + 3D Raised FIA Curbs + Track Limit Lines */}
      <mesh geometry={circuitGeo} receiveShadow>
        <meshStandardMaterial
          map={assets.asphaltTrack.map}
          normalMap={assets.asphaltTrack.normalMap}
          normalScale={new THREE.Vector2(0.65, 0.65)}
          roughnessMap={assets.asphaltTrack.roughnessMap}
          color={isWet ? '#4a5568' : '#b8bec8'}
          roughness={isWet ? 0.26 : 0.84}
          metalness={isWet ? 0.4 : 0.05}
        />
      </mesh>
      <mesh geometry={innerTrackLineGeo}>
        <meshStandardMaterial color="#e2e8f0" roughness={0.65} />
      </mesh>
      <mesh geometry={outerTrackLineGeo}>
        <meshStandardMaterial color="#e2e8f0" roughness={0.65} />
      </mesh>
      <mesh geometry={innerCurbGeo} receiveShadow>
        <meshStandardMaterial map={assets.curbMap} roughness={0.68} />
      </mesh>
      <mesh geometry={outerCurbGeo} receiveShadow>
        <meshStandardMaterial map={assets.curbMap} roughness={0.68} />
      </mesh>

      {/* 5. Central 400m+ FIA Main Launch & Braking Straight (Poly Haven CC0 asphalt_track PBR) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} receiveShadow>
        <planeGeometry args={[410, 22]} />
        <meshStandardMaterial
          map={mainStraightMaps.map}
          normalMap={mainStraightMaps.normalMap}
          normalScale={new THREE.Vector2(0.7, 0.7)}
          roughnessMap={mainStraightMaps.roughnessMap}
          color={isWet ? '#4a5568' : '#b8bec8'}
          roughness={isWet ? 0.24 : 0.82}
          metalness={isWet ? 0.42 : 0.06}
        />
      </mesh>
      {/* Crisp white FIA edge lines + center launch guide + darkened rubber groove */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.036, -10.2]}>
        <planeGeometry args={[406, 0.32]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.036, 10.2]}>
        <planeGeometry args={[406, 0.32]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <planeGeometry args={[380, 3.6]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      {/* Checkered Start / Finish Line at x = -142 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-142, 0.038, 0]}>
        <planeGeometry args={[2.8, 20.6]} />
        <meshStandardMaterial map={assets.startLineMap} roughness={0.7} />
      </mesh>
      {/* F1-style Staggered Starting Grid Boxes (P1 at x = -155, z = 0) */}
      {startingGridSlots.map(([gx, gz], idx) => (
        <group key={idx} position={[gx, 0.038, gz]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[3.1, 0, 0]}>
            <planeGeometry args={[0.24, 2.7]} />
            <meshStandardMaterial color={idx === 0 ? '#facc15' : '#e2e8f0'} roughness={0.65} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.25, 0, -1.35]}>
            <planeGeometry args={[1.9, 0.22]} />
            <meshStandardMaterial color={idx === 0 ? '#facc15' : '#e2e8f0'} roughness={0.65} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.25, 0, 1.35]}>
            <planeGeometry args={[1.9, 0.22]} />
            <meshStandardMaterial color={idx === 0 ? '#facc15' : '#e2e8f0'} roughness={0.65} />
          </mesh>
        </group>
      ))}

      {/* 6. Dedicated South Pit Lane & Paddock Apron (Poly Haven CC0 asphalt_pit_lane & concrete PBR) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0.022, 19.5]} receiveShadow>
        <planeGeometry args={[280, 15]} />
        <meshStandardMaterial
          map={pitLaneMaps.map}
          normalMap={pitLaneMaps.normalMap}
          normalScale={new THREE.Vector2(0.7, 0.7)}
          roughnessMap={pitLaneMaps.roughnessMap}
          color={isWet ? '#475569' : '#a7afb9'}
          roughness={isWet ? 0.28 : 0.85}
          metalness={isWet ? 0.35 : 0.05}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-10, 0.026, 20.5]}>
        <planeGeometry args={[230, 0.24]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.65} />
      </mesh>

      {/* 7. FIA Start / Finish Steel Truss Gantry (with SOLID Rapier Tower Colliders!) */}
      <group position={[-142, 0, 0]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[0.75, 4.75, 0.75]} position={[0, 4.75, -13.2]} friction={0.1} restitution={0.25} />
          <CuboidCollider args={[0.75, 4.75, 0.75]} position={[0, 4.75, 13.2]} friction={0.1} restitution={0.25} />
        </RigidBody>
        {[-13.2, 13.2].map((tz) => (
          <group key={tz} position={[0, 0, tz]}>
            {/* Concrete plinth base */}
            <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.5, 1.2, 1.5]} />
              <meshStandardMaterial color="#94a3b8" roughness={0.85} />
            </mesh>
            {/* Steel column tower */}
            <mesh position={[0, 5.1, 0]} castShadow>
              <boxGeometry args={[1.05, 8.6, 1.05]} />
              <meshStandardMaterial color="#1e293b" metalness={0.72} roughness={0.3} />
            </mesh>
          </group>
        ))}
        {/* Elevated bridge truss */}
        <mesh position={[0, 8.8, 0]} castShadow>
          <boxGeometry args={[2.1, 2.0, 28]} />
          <meshStandardMaterial color="#0f172a" metalness={0.68} roughness={0.32} />
        </mesh>
        {/* High-res FIA Signboards facing both directions */}
        <mesh position={[-1.08, 8.8, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[24, 1.75]} />
          <meshBasicMaterial map={assets.gantryMainBoard} />
        </mesh>
        <mesh position={[1.08, 8.8, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[24, 1.75]} />
          <meshBasicMaterial map={assets.gantryMainBoard} />
        </mesh>
        {/* 5 F1 Starting Light Pods */}
        {[-4, -2, 0, 2, 4].map((lz) => (
          <group key={lz} position={[-1.12, 7.35, lz]}>
            <mesh>
              <boxGeometry args={[0.35, 0.85, 0.48]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.6} />
            </mesh>
            <mesh position={[-0.19, 0.16, 0]}>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshBasicMaterial color="#ef4444" toneMapped={false} />
            </mesh>
            <mesh position={[-0.19, -0.16, 0]}>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshBasicMaterial color="#22c55e" toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 8. Distance Marker Gantries (100M / 200M / 300M — ALL 6 Pillars with SOLID Colliders!) */}
      {[-42, 58, 158].map((gx, idx) => (
        <group key={gx} position={[gx, 0, 0]}>
          <RigidBody type="fixed" colliders={false}>
            <CuboidCollider args={[0.45, 3.8, 0.45]} position={[0, 3.8, -13.1]} friction={0.1} restitution={0.25} />
            <CuboidCollider args={[0.45, 3.8, 0.45]} position={[0, 3.8, 13.1]} friction={0.1} restitution={0.25} />
          </RigidBody>
          {[-13.1, 13.1].map((pz) => (
            <group key={pz} position={[0, 0, pz]}>
              <mesh position={[0, 0.45, 0]} castShadow>
                <boxGeometry args={[0.85, 0.9, 0.85]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.85} />
              </mesh>
              <mesh position={[0, 4.1, 0]} castShadow>
                <cylinderGeometry args={[0.22, 0.28, 7.2, 12]} />
                <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.32} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 7.65, 0]} castShadow>
            <boxGeometry args={[0.9, 1.35, 27.4]} />
            <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[-0.47, 7.65, 0]} rotation={[0, -Math.PI / 2, 0]}>
            <planeGeometry args={[18, 1.15]} />
            <meshBasicMaterial map={assets.distanceBoards[idx]} />
          </mesh>
          <mesh position={[0.47, 7.65, 0]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[18, 1.15]} />
            <meshBasicMaterial map={assets.distanceBoards[idx]} />
          </mesh>
        </group>
      ))}

      {/* Trackside FIA Brake Distance Boards (150m / 100m / 50m) with solid post colliders */}
      {[90, 125, 160].map((bx, idx) => (
        <RigidBody key={bx} type="fixed" colliders={false} position={[bx, 0, -12.3]}>
          <CuboidCollider args={[0.2, 0.85, 0.65]} position={[0, 0.85, 0]} friction={0.1} restitution={0.2} />
          <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[0.1, 0.8, 0.1]} />
            <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.05, 0]} rotation={[0, -Math.PI / 2, 0]} castShadow>
            <boxGeometry args={[1.15, 1.15, 0.08]} />
            <meshStandardMaterial map={assets.brakeBoards[idx]} roughness={0.5} />
          </mesh>
        </RigidBody>
      ))}

      {/* 9. South 6-Bay Pit Garage Complex + 3-Story Race Control Tower (100% SOLID Colliders!) */}
      <group position={[-10, 0, 34]}>
        <RigidBody type="fixed" colliders={false}>
          {/* Main Pit Building block */}
          <CuboidCollider args={[78, 4.4, 6.6]} position={[0, 4.4, 0]} friction={0.12} restitution={0.2} />
          {/* Elevated Race Control Tower block */}
          <CuboidCollider args={[8, 9, 6.6]} position={[-66, 9, 0]} friction={0.12} restitution={0.2} />
        </RigidBody>
        {/* Main architectural concrete shell */}
        <mesh position={[0, 4.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[156, 8.8, 13]} />
          <meshStandardMaterial
            map={paddockConcreteMaps.map}
            normalMap={paddockConcreteMaps.normalMap}
            roughnessMap={paddockConcreteMaps.roughnessMap}
            color="#cbd5e1"
            roughness={0.82}
          />
        </mesh>
        {/* Cantilevered Pit Canopy Overhang */}
        <mesh position={[0, 5.4, -7.8]} castShadow>
          <boxGeometry args={[158, 0.55, 3.8]} />
          <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
        </mesh>
        {/* Pit Signboard along Roof Fascia */}
        <mesh position={[10, 7.6, -6.58]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[36, 2.2]} />
          <meshBasicMaterial map={assets.pitSignBoard} />
        </mesh>
        {/* 6 Illuminated Garage Bays */}
        {[0, 1, 2, 3, 4, 5].map((bay) => {
          const bx = -56 + bay * 24
          return (
            <group key={bay} position={[bx, 0, -6.55]}>
              <mesh position={[0, 2.1, 0]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[14, 4.0]} />
                <meshStandardMaterial
                  color="#0b1324"
                  emissive="#1e3a5f"
                  emissiveIntensity={mood === 'night' ? 1.4 : 0.45}
                  roughness={0.5}
                />
              </mesh>
              {/* Glowing pit ceiling strip */}
              <mesh position={[0, 4.05, -0.04]}>
                <boxGeometry args={[13.6, 0.14, 0.12]} />
                <meshBasicMaterial color={bay % 2 === 0 ? '#38bdf8' : '#f97316'} toneMapped={false} />
              </mesh>
            </group>
          )
        })}
        {/* Upper VIP Glass Windows */}
        <mesh position={[12, 6.9, -6.55]}>
          <boxGeometry args={[118, 1.85, 0.1]} />
          <meshStandardMaterial
            color="#0f172a"
            metalness={0.92}
            roughness={0.08}
            emissive="#1e293b"
            emissiveIntensity={mood === 'night' ? 0.8 : 0.15}
          />
        </mesh>
        {/* 3-Story Glass Race Control Tower on West End */}
        <group position={[-66, 0, 0]}>
          <mesh position={[0, 11.5, 0]} castShadow receiveShadow>
            <boxGeometry args={[15.5, 11, 12.6]} />
            <meshStandardMaterial color="#1e293b" metalness={0.5} roughness={0.45} />
          </mesh>
          {/* Panoramic Observation Deck Glass */}
          <mesh position={[0, 14.8, 0]}>
            <boxGeometry args={[16.2, 3.2, 13.2]} />
            <meshStandardMaterial
              color="#0c192c"
              metalness={0.95}
              roughness={0.06}
              emissive="#0284c7"
              emissiveIntensity={mood === 'night' ? 0.9 : 0.25}
            />
          </mesh>
          {/* Roof & Telemetry Antenna Mast */}
          <mesh position={[0, 16.9, 0]} castShadow>
            <boxGeometry args={[17.2, 0.6, 14]} />
            <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 20.5, 0]}>
            <cylinderGeometry args={[0.12, 0.22, 6.6, 8]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 23.9, 0]}>
            <sphereGeometry args={[0.28, 10, 10]} />
            <meshBasicMaterial color="#ef4444" toneMapped={false} />
          </mesh>
        </group>
      </group>

      {/* 10. North Main Grandstand Stadium (x = +72, z = -30 — 100% SOLID Collider!) */}
      <group position={[72, 0, -30]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[55, 5.2, 8.2]} position={[0, 5.2, -2.5]} friction={0.12} restitution={0.2} />
        </RigidBody>
        {/* Concrete Stadium Podium */}
        <mesh position={[0, 1.0, -2.5]} castShadow receiveShadow>
          <boxGeometry args={[110, 2.0, 15.5]} />
          <meshStandardMaterial
            map={paddockConcreteMaps.map}
            normalMap={paddockConcreteMaps.normalMap}
            roughnessMap={paddockConcreteMaps.roughnessMap}
            color="#cbd5e1"
            roughness={0.85}
          />
        </mesh>
        {/* 6 Tiered Spectator Seating Banks */}
        {[0, 1, 2, 3, 4, 5].map((tier) => (
          <group key={tier} position={[0, 2.25 + tier * 0.95, 3.2 - tier * 1.9]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[106, 0.85, 1.75]} />
              <meshStandardMaterial color="#334155" roughness={0.78} />
            </mesh>
            {/* Motorsport colored seat rows */}
            <mesh position={[0, 0.5, -0.35]}>
              <boxGeometry args={[104, 0.36, 0.65]} />
              <meshStandardMaterial
                color={tier % 3 === 0 ? '#dc2626' : tier % 3 === 1 ? '#e2e8f0' : '#0284c7'}
                roughness={0.55}
              />
            </mesh>
          </group>
        ))}
        {/* Back wall + Steel Roof Columns */}
        <mesh position={[0, 6.2, -10]} castShadow>
          <boxGeometry args={[110, 9.2, 0.8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.7} />
        </mesh>
        {[-48, -24, 0, 24, 48].map((cx) => (
          <mesh key={cx} position={[cx, 6.5, -8.8]} rotation={[0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.65, 10.5, 0.65]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.75} roughness={0.3} />
          </mesh>
        ))}
        {/* Cantilevered Motorsport Canopy Roof */}
        <mesh position={[0, 11.4, -2.5]} rotation={[0.13, 0, 0]} castShadow>
          <boxGeometry args={[114, 0.5, 16.5]} />
          <meshStandardMaterial color="#0f172a" metalness={0.68} roughness={0.32} />
        </mesh>
        <mesh position={[0, 10.35, 5.5]}>
          <boxGeometry args={[114, 0.18, 0.18]} />
          <meshBasicMaterial color="#38bdf8" toneMapped={false} />
        </mesh>
      </group>

      {/* 11. Open Drift Skidpad Arena at (-68, -68) with Paved Pit Asphalt & Concentric Rings */}
      <group position={[-68, 0, -68]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.022, 0]} receiveShadow>
          <circleGeometry args={[39, 64]} />
          <meshStandardMaterial
            map={driftPadMaps.map}
            normalMap={driftPadMaps.normalMap}
            normalScale={new THREE.Vector2(0.7, 0.7)}
            roughnessMap={driftPadMaps.roughnessMap}
            color={isWet ? '#475569' : '#aeb6c1'}
            roughness={isWet ? 0.24 : 0.8}
            metalness={isWet ? 0.42 : 0.06}
          />
        </mesh>
        {[13, 25, 36].map((r, i) => (
          <mesh key={r} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 0]}>
            <ringGeometry args={[r - 0.35, r + 0.35, 64]} />
            <meshBasicMaterial
              color={i === 1 ? '#f97316' : '#22d3ee'}
              transparent
              opacity={0.78}
              toneMapped={false}
            />
          </mesh>
        ))}
        {/* Connector access lane from Main Straight to Drift Skidpad */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.024, 48]} receiveShadow>
          <planeGeometry args={[16, 26]} />
          <meshStandardMaterial
            map={pitLaneMaps.map}
            normalMap={pitLaneMaps.normalMap}
            roughnessMap={pitLaneMaps.roughnessMap}
            color={isWet ? '#475569' : '#aeb6c1'}
            roughness={isWet ? 0.25 : 0.82}
          />
        </mesh>
      </group>

      {/* 12. South Slalom & Handling Apron at z = +72 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[30, 0.022, 72]} receiveShadow>
        <planeGeometry args={[196, 24]} />
        <meshStandardMaterial
          map={slalomPadMaps.map}
          normalMap={slalomPadMaps.normalMap}
          normalScale={new THREE.Vector2(0.7, 0.7)}
          roughnessMap={slalomPadMaps.roughnessMap}
          color={isWet ? '#475569' : '#aeb6c1'}
          roughness={isWet ? 0.26 : 0.82}
        />
      </mesh>
      {/* Jump Ramp Concrete Apron at Northeast Infield */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[98, 0.022, -74]} receiveShadow>
        <planeGeometry args={[110, 26]} />
        <meshStandardMaterial
          map={paddockConcreteMaps.map}
          normalMap={paddockConcreteMaps.normalMap}
          roughnessMap={paddockConcreteMaps.roughnessMap}
          color="#b8c0cc"
          roughness={0.85}
        />
      </mesh>

      {/* 13. Trackside Floodlight Towers (ALL 14 Towers with SOLID Concrete Footing Colliders!) */}
      {lightPoles.map(([px, pz], idx) => (
        <RigidBody key={idx} type="fixed" colliders={false} position={[px, 0, pz]}>
          <CuboidCollider args={[0.45, 7, 0.45]} position={[0, 7, 0]} friction={0.1} restitution={0.25} />
          <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.85, 0.9, 0.85]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.85} />
          </mesh>
          <mesh position={[0, 7.2, 0]} castShadow>
            <cylinderGeometry args={[0.15, 0.26, 13.6, 10]} />
            <meshStandardMaterial color="#475569" metalness={0.76} roughness={0.3} />
          </mesh>
          <mesh position={[0, 14.1, 0]} castShadow>
            <boxGeometry args={[3.2, 0.65, 1.1]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, 13.75, 0]}>
            <boxGeometry args={[2.8, 0.14, 0.85]} />
            <meshBasicMaterial
              color={mood === 'night' ? '#e0f2fe' : '#f1f5f9'}
              toneMapped={mood !== 'night'}
            />
          </mesh>
        </RigidBody>
      ))}

      {/* 14. Open-Source CC0 Poly Haven 3D Scanned Barriers, Tire Walls & Pit Lamps (1:1 Colliders) */}
      <Suspense fallback={null}>
        <InstancedConcreteBarriers items={concreteBarriers} />
        <InstancedTireWalls walls={tireWalls} />
        <InstancedPitLamps items={pitLamps} />
      </Suspense>

      {/* 15. Trackside Evergreen Forest & 360° Horizon Mountain Range */}
      <TracksideForest isNight={mood === 'night'} />
      <HorizonMountains mood={mood} />

      {/* 16. Two Drivable 3D Jump & Suspension Test Ramps */}
      <JumpRamp position={[75, 0, -74]} rotationY={0} width={9} length={19} height={2.1} accent="#22d3ee" />
      <JumpRamp position={[120, 0, -74]} rotationY={Math.PI} width={9} length={19} height={2.1} accent="#f97316" />

      {/* 17. Real Knockable Physics Cones */}
      <KnockableCones cones={cones} accent="#f97316" />
    </group>
  )
}
