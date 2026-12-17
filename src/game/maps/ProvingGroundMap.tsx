import { Suspense, useMemo } from 'react'
import * as THREE from 'three'
import { CuboidCollider, RigidBody, TrimeshCollider } from '@react-three/rapier'
import type { WeatherMood } from '../types'
import { JumpRamp, KnockableCones } from './PhysicsProps'
import { getCircuitAssets, getCircuitRepeatedSurfaces } from './circuitAssets'
import { getGpCircuitSceneData } from '../trackSpline'
import {
  HorizonMountains,
  InstancedConcreteBarriers,
  InstancedDistanceGantryStructures,
  InstancedFloodlightTowers,
  InstancedGrandstandColumns,
  InstancedGrandstandTiers,
  InstancedPerimeterGuardrail,
  InstancedPitBayBackdrops,
  InstancedPitLamps,
  InstancedStartLightPods,
  InstancedTireWalls,
  TracksideForest,
  type BarrierPlacement,
  type LampPlacement,
  type TireWallPlacement,
} from './CircuitProps'

const DISTANCE_GANTRY_XS = [-42, 58, 158] as const
const START_LIGHT_POD_Z = [-4, -2, 0, 2, 4] as const
const ROOF_COLUMN_XS = [-48, -24, 0, 24, 48] as const

export function ProvingGroundMap({
  mood,
  treeDensity = 1,
}: {
  mood: WeatherMood
  treeDensity?: number
}) {
  const assets = useMemo(() => getCircuitAssets(), [])
  const repeats = useMemo(() => getCircuitRepeatedSurfaces(), [])
  const isWet = mood === 'night'

  // Spline-based GP circuit (elevation, S-bends, hairpin, curbs, gravel traps, barriers & Trimesh)
  const trackScene = useMemo(() => getGpCircuitSceneData(), [])

  // Dedicated repeat-calibrated PBR surfaces
  const splineRoadMaps = repeats.splineRoad
  const splineGravelMaps = repeats.splineGravel
  const splineShoulderMaps = repeats.splineShoulder
  const pitLaneMaps = repeats.pitLane
  const driftPadMaps = repeats.driftPad
  const slalomPadMaps = repeats.slalomPad
  const paddockConcreteMaps = repeats.paddockConcrete

  // 56-segment continuous perimeter concrete + Armco guardrail (visual + exact Rapier colliders)
  const perimeterSegments = useMemo(() => {
    const count = 56
    const rx = 258
    const rz = 168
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
    const items: BarrierPlacement[] = [...trackScene.barriers]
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
  }, [trackScene.barriers])

  // Real CC0 scanned FIA Rubber Tire Barrier Walls (corners, drift arena, chicane, gantry shielding)
  const tireWalls = useMemo<TireWallPlacement[]>(() => {
    const list: TireWallPlacement[] = [
      // Drift Skidpad outer safety walls & center donut stack around (-68, -68)
      { x: -68, z: -68, rotationY: 0, columns: 2, rows: 4, striped: true },
      { x: -68, z: -108, rotationY: 0, columns: 10, rows: 3, striped: true },
      { x: -108, z: -68, rotationY: Math.PI / 2, columns: 10, rows: 3, striped: true },
      // South slalom chicane safety blocks
      { x: -64, z: 72, rotationY: Math.PI / 2, columns: 6, rows: 3, striped: true },
      { x: 126, z: 72, rotationY: Math.PI / 2, columns: 6, rows: 3, striped: true },
      // Auto-generated FIA tire walls at the apex of every tight 90-degree GP corner
      ...trackScene.tireWalls,
    ]
    return list
  }, [trackScene.tireWalls])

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

  const lightPoles = useMemo<Array<[number, number]>>(
    () => [
      [-172, -16],
      [-105, -16],
      [-35, -16],
      [148, -16],
      [-172, 16],
      [145, 16],
      [-120, 44],
      [0, 44],
      [118, 44],
      [-115, -108],
      [-18, -110],
      [96, -110],
    ],
    [],
  )

  const startingGridSlots = useMemo(
    () => [
      [-160, 0],
      [-168, -4.4],
      [-176, 4.4],
      [-184, -4.4],
    ],
    [],
  )

  return (
    <group>
      {/* 1. Seamless Driving Floor + Spline Elevation Trimesh + Continuous Perimeter Guardrail Colliders */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[360, 0.5, 280]}
          position={[0, -0.5, 0]}
          friction={1.25}
          restitution={0.05}
        />
        <TrimeshCollider
          args={[trackScene.colliderVertices, trackScene.colliderIndices]}
          friction={1.18}
          restitution={0.02}
        />
      </RigidBody>

      <InstancedPerimeterGuardrail segments={perimeterSegments} />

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

      {/* 3. FIA Gravel Runoff Traps on Corner Exits (Poly Haven CC0 bicolour_gravel PBR) */}
      <mesh geometry={trackScene.gravelGeo} receiveShadow>
        <meshStandardMaterial
          map={splineGravelMaps.map}
          normalMap={splineGravelMaps.normalMap}
          normalScale={new THREE.Vector2(1.1, 1.1)}
          roughnessMap={splineGravelMaps.roughnessMap}
          color={isWet ? '#7b7871' : '#d6cfc2'}
          roughness={0.96}
          metalness={0.02}
        />
      </mesh>

      {/* 4. 3D GP Circuit: 372m Straight + S-Bends + Crested Back Straight + West Hairpin */}
      <mesh geometry={trackScene.shoulderGeo} receiveShadow>
        <meshStandardMaterial
          map={splineShoulderMaps.map}
          normalMap={splineShoulderMaps.normalMap}
          normalScale={new THREE.Vector2(0.8, 0.8)}
          roughnessMap={splineShoulderMaps.roughnessMap}
          color={isWet ? '#3f5b45' : '#7f9c6f'}
          roughness={isWet ? 0.68 : 0.94}
          metalness={0.02}
        />
      </mesh>
      <mesh geometry={trackScene.roadGeo} receiveShadow>
        <meshStandardMaterial
          map={splineRoadMaps.map}
          normalMap={splineRoadMaps.normalMap}
          normalScale={new THREE.Vector2(0.7, 0.7)}
          roughnessMap={splineRoadMaps.roughnessMap}
          color={isWet ? '#4a5568' : '#b8bec8'}
          roughness={isWet ? 0.25 : 0.83}
          metalness={isWet ? 0.42 : 0.05}
        />
      </mesh>
      <mesh geometry={trackScene.lineGeo}>
        <meshStandardMaterial color="#e2e8f0" roughness={0.62} />
      </mesh>
      <mesh geometry={trackScene.curbGeo} receiveShadow>
        <meshStandardMaterial map={assets.curbMap} roughness={0.68} />
      </mesh>

      {/* 5. 372m Main Launch & Braking Straight Decals (rubber racing groove + grid + start line) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.068, 0]}>
        <planeGeometry args={[360, 3.6]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      {/* Checkered Start / Finish Line at x = -142 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-142, 0.071, 0]}>
        <planeGeometry args={[2.8, 18.6]} />
        <meshStandardMaterial map={assets.startLineMap} roughness={0.7} />
      </mesh>
      {/* F1-style Staggered Starting Grid Boxes (P1 at x = -160, z = 0) */}
      {startingGridSlots.map(([gx, gz], idx) => (
        <group key={idx} position={[gx, 0.073, gz]}>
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

      {/* 6. Dedicated South Pit Lane, Entry/Exit Aprons & Infield Facility Connectors */}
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
      {/*
        Pit entry/exit aprons, drift connector, slalom connector & jump-ramp access lane
        (all matching the analytic surface zones in trackData.ts)
      */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-131, 0.024, 14.25]} receiveShadow>
        <planeGeometry args={[38, 9.5]} />
        <meshStandardMaterial
          map={pitLaneMaps.map}
          roughnessMap={pitLaneMaps.roughnessMap}
          color={isWet ? '#475569' : '#a7afb9'}
          roughness={isWet ? 0.28 : 0.85}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[114, 0.024, 14.25]} receiveShadow>
        <planeGeometry args={[36, 9.5]} />
        <meshStandardMaterial
          map={pitLaneMaps.map}
          roughnessMap={pitLaneMaps.roughnessMap}
          color={isWet ? '#475569' : '#a7afb9'}
          roughness={isWet ? 0.28 : 0.85}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[30, 0.024, 42.5]} receiveShadow>
        <planeGeometry args={[16, 31]} />
        <meshStandardMaterial
          map={pitLaneMaps.map}
          roughnessMap={pitLaneMaps.roughnessMap}
          color={isWet ? '#475569' : '#a7afb9'}
          roughness={isWet ? 0.28 : 0.85}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[98, 0.024, -34.5]} receiveShadow>
        <planeGeometry args={[12, 51]} />
        <meshStandardMaterial
          map={pitLaneMaps.map}
          roughnessMap={pitLaneMaps.roughnessMap}
          color={isWet ? '#475569' : '#a7afb9'}
          roughness={isWet ? 0.28 : 0.85}
        />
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
        <InstancedStartLightPods zOffsets={START_LIGHT_POD_Z} />
      </group>

      {/* 8. Distance Marker Gantries (100M / 200M / 300M — ALL 6 Pillars with SOLID Colliders!) */}
      <InstancedDistanceGantryStructures xs={DISTANCE_GANTRY_XS} />
      {DISTANCE_GANTRY_XS.map((gx, idx) => (
        <group key={gx} position={[gx, 0, 0]}>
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
        <InstancedPitBayBackdrops isNight={mood === 'night'} />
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
        <InstancedGrandstandTiers />
        {/* Back wall + Steel Roof Columns */}
        <mesh position={[0, 6.2, -10]} castShadow>
          <boxGeometry args={[110, 9.2, 0.8]} />
          <meshStandardMaterial color="#1e293b" roughness={0.7} />
        </mesh>
        <InstancedGrandstandColumns xs={ROOF_COLUMN_XS} />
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

      {/* 13. Trackside Floodlight Towers (Instanced + Combined Solid Footing Colliders) */}
      <InstancedFloodlightTowers positions={lightPoles} isNight={mood === 'night'} />

      {/* 14. Open-Source CC0 Poly Haven 3D Scanned Barriers, Tire Walls & Pit Lamps (1:1 Colliders) */}
      <Suspense fallback={null}>
        <InstancedConcreteBarriers items={concreteBarriers} />
        <InstancedTireWalls walls={tireWalls} />
        <InstancedPitLamps items={pitLamps} />
      </Suspense>

      {/* 15. Trackside Evergreen Forest & 360° Horizon Mountain Range */}
      <TracksideForest isNight={mood === 'night'} density={treeDensity} />
      <HorizonMountains mood={mood} />

      {/* 16. Two Drivable 3D Jump & Suspension Test Ramps */}
      <JumpRamp position={[75, 0, -74]} rotationY={0} width={9} length={19} height={2.1} accent="#22d3ee" />
      <JumpRamp position={[120, 0, -74]} rotationY={Math.PI} width={9} length={19} height={2.1} accent="#f97316" />

      {/* 17. Real Knockable Physics Cones */}
      <KnockableCones cones={cones} accent="#f97316" />
    </group>
  )
}
