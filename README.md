# khr-armory

Brandless procedural 3D launcher and `KHR_physics_rigid_bodies` / `KHR_implicit_shapes` glTF workbench built on Three.js, React Three Fiber (`pmndrs`), and `@khr3/core`.

## Capabilities

- **Modular Launcher Archetypes**: Semi-auto pistol, revolver, compact SMG, pump shotgun, bolt-action rifle, rotary 40mm launcher, and breach-load rocket launcher sharing a common fire-control unit, ergonomic grip rake (`8°–18°`), and 21.2mm rail mount system ([`./src/engine/weaponSpecs.ts`](./src/engine/weaponSpecs.ts)).
- **glTF Physics Schema (`KHR_physics_rigid_bodies` + `KHR_implicit_shapes`)**: Kinematic `Receiver` root body with composable 6-DOF prismatic/revolute joints, spring-damper drives, principal `inertiaDiagonal`, physics materials, collision filters, `extras.weaponRole` metadata, and IK/socket empties (`IK_Palm_Primary`, `IK_Index_Trigger`, `IK_Thumb_Safety`, `IK_Palm_Forend`, `Socket_Muzzle`, `Socket_Eject`) ([`./src/engine/jointGraph.ts`](./src/engine/jointGraph.ts)).
- **Coordinate Orientation**: Export in `+Z` forward (glTF / Three.js) or `-Z` forward (Godot / Blender / Unity).
- **Direct 3D Editing & 2D Extruder**: Click parts in the viewport ([`./src/components/ArmoryScene.tsx`](./src/components/ArmoryScene.tsx), [`./src/components/LabDock.tsx`](./src/components/LabDock.tsx)) to inspect/swap attachments or attach local move/resize gizmos; sketch custom 2D YZ profiles with boolean cutouts and extrude directly to `.glb` ([`./src/engine/orthoExtruder.ts`](./src/engine/orthoExtruder.ts)).
- **Import & Triangle BVH Inspector**: Drop `.glb` or `.gltf` files onto the viewport to tag segments ([`./src/engine/meshSegmenter.ts`](./src/engine/meshSegmenter.ts)), auto-fit KHR physics joints, and inspect BVH bounds or exploded assemblies ([`./src/engine/bvhExploder.ts`](./src/engine/bvhExploder.ts)).
- **Multi-LOD Ammo & Ballistics**: Parametric N-gon lathe cartridges (`buildAmmoLodChain` in [`./src/engine/proceduralGeometry.ts`](./src/engine/proceduralGeometry.ts)) across an 8-stage `20-gon -> 2-gon Alpha Billboard` chain (`[20, 16, 12, 8, 6, 4, 3, 2]`) exported with capsule colliders ([`./src/engine/glbPhysicsExporter.ts`](./src/engine/glbPhysicsExporter.ts), [`./src/engine/ballistics.ts`](./src/engine/ballistics.ts), [`./src/engine/simSolver.ts`](./src/engine/simSolver.ts)).

## Controls

| Input | Action |
| --- | --- |
| Click 3D part | Inspect part / attach transform gizmo |
| Double-click 3D part | Actuate slide, pump, breech, door, trigger, or mag |
| `Space` | Fire once |
| `F` | Cycle action (rack / pump / bolt / index) |
| `D` | Toggle doors & hatches |
| `R` | Reload / load |
| `V` | Toggle Aim view |
| `T` | Slow-mo + X-ray receiver |
| `H` | Collapse / expand bottom dock |
| `Esc` | Deselect gizmo or close dialog |

## Development

```bash
npm install
npm run dev
npm run lint
npm test
npm run build
```
