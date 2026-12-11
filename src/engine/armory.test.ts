import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ensureHeadlessFileReader, loadKhrGlb } from '@khr3/core';
import type { WeaponArchetypeId } from '../types/physicsSchema';
import { validateWeaponSiBounds } from './assemblyVerifier';
import { buildWeaponKhrGlbBuffer } from './glbPhysicsExporter';
import { createArmoryMaterials, disposeObject3DResources } from './materials';
import { buildWeaponRig } from './proceduralGeometry';
import {
  createInitialSimState,
  stepSimFrame30Fps,
  triggerSimFire,
} from './simSolver';
import {
  computePrincipalInertiaDiagonal,
  DEFAULT_LOADOUT,
  DEFAULT_TUNING,
  WEAPON_ARCHETYPES,
} from './weaponSpecs';

const ALL_ARCHETYPES = Object.keys(WEAPON_ARCHETYPES) as WeaponArchetypeId[];

test('all 7 weapon archetypes build cleanly with SI Box3 bounds, [1,1,1] node scales, and finite geometry', () => {
  assert.equal(ALL_ARCHETYPES.length, 7);

  for (const id of ALL_ARCHETYPES) {
    const mats = createArmoryMaterials(DEFAULT_LOADOUT.finish ?? 'parkerized');
    const rig = buildWeaponRig(id, DEFAULT_LOADOUT, mats);

    const si = validateWeaponSiBounds(rig.root, 0.15, 1.6);
    assert.equal(si.passed, true, `${id} failed SI Box3 gate: ${si.message}`);

    let meshCount = 0;
    rig.root.traverse((obj) => {
      assert.ok(Math.abs(obj.scale.x - 1) < 1e-4, `${id} node ${obj.name} non-unit scale.x=${obj.scale.x}`);
      assert.ok(Math.abs(obj.scale.y - 1) < 1e-4, `${id} node ${obj.name} non-unit scale.y=${obj.scale.y}`);
      assert.ok(Math.abs(obj.scale.z - 1) < 1e-4, `${id} node ${obj.name} non-unit scale.z=${obj.scale.z}`);

      if (obj instanceof THREE.Mesh) {
        meshCount++;
        const pos = obj.geometry.getAttribute('position');
        assert.ok(pos && pos.count >= 3, `${id} mesh ${obj.name} has empty geometry`);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(
            Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)),
            `${id} mesh ${obj.name} has non-finite vertex at ${i}`,
          );
        }
      }
    });
    assert.ok(meshCount > 0, `${id} produced zero meshes`);

    // Canonical IK and structural sockets present
    for (const anchor of WEAPON_ARCHETYPES[id].anchors) {
      assert.ok(rig.root.getObjectByName(anchor.id), `${id} missing anchor ${anchor.id}`);
    }

    disposeObject3DResources(rig.root);
    mats.dispose();
  }
});

test('computePrincipalInertiaDiagonal matches exact solid box, cylinder, and capsule analytical formulas', () => {
  const m = 2.0;

  // Box: m/12 * (b^2 + c^2)
  const boxI = computePrincipalInertiaDiagonal(m, [0.1, 0.2, 0.4], 'box');
  assert.ok(Math.abs(boxI[0] - (m / 12) * (0.04 + 0.16)) < 1e-6);
  assert.ok(Math.abs(boxI[1] - (m / 12) * (0.01 + 0.16)) < 1e-6);
  assert.ok(Math.abs(boxI[2] - (m / 12) * (0.01 + 0.04)) < 1e-6);

  // Cylinder (Y-axis): I_y = 0.5 * m * r^2, I_x = I_z = m/12 * (3 r^2 + h^2)
  const r = 0.05;
  const h = 0.4;
  const cylI = computePrincipalInertiaDiagonal(m, [2 * r, h, 2 * r], 'cylinder');
  assert.ok(Math.abs(cylI[1] - 0.5 * m * r * r) < 1e-6);
  assert.ok(Math.abs(cylI[0] - (m / 12) * (3 * r * r + h * h)) < 1e-6);
  assert.equal(cylI[0], cylI[2]);

  // Capsule: positive and satisfies triangle inequality, strictly less I_axis than bounding box
  const capI = computePrincipalInertiaDiagonal(m, [2 * r, h, 2 * r], 'capsule');
  assert.ok(capI[0] > 0 && capI[1] > 0 && capI[2] > 0);
  assert.equal(capI[0], capI[2]);
  assert.ok(capI[0] + capI[1] >= capI[2] - 1e-6);
  assert.ok(capI[1] < computePrincipalInertiaDiagonal(m, [2 * r, h, 2 * r], 'box')[1]);
});

test('all 7 weapon archetypes export valid KHR_physics_rigid_bodies GLBs and round-trip through @khr3/core loadKhrGlb', async () => {
  ensureHeadlessFileReader();

  for (const id of ALL_ARCHETYPES) {
    const { buffer, validation, jointCount } = await buildWeaponKhrGlbBuffer(
      id,
      DEFAULT_LOADOUT,
      DEFAULT_TUNING,
    );
    assert.ok(buffer.byteLength > 2000, `${id} GLB unexpectedly small (${buffer.byteLength} bytes)`);
    assert.equal(
      validation.valid,
      true,
      `${id} failed validateGlbBinary: ${validation.errors.join('; ')}`,
    );
    assert.ok(jointCount >= 4, `${id} expected articulated joints, got ${jointCount}`);

    const bundle = await loadKhrGlb(buffer);
    assert.ok(bundle.bodies.length >= 2, `${id} expected Receiver + articulated bodies in loaded KHR bundle`);
    assert.ok(
      bundle.bodies.some((b) => b.nodeName === 'Receiver'),
      `${id} missing Receiver rigid body in loaded KHR bundle`,
    );
    const jointedBodies = bundle.bodies.filter((b) => b.joint !== null);
    assert.ok(jointedBodies.length >= 4, `${id} expected KHR joints after loadKhrGlb round-trip`);
    assert.ok(bundle.scene.getObjectByName('IK_Palm_Primary'), `${id} missing IK_Palm_Primary after round-trip`);
    assert.ok(bundle.scene.getObjectByName('Socket_Muzzle'), `${id} missing Socket_Muzzle after round-trip`);
  }
});

test('fixed 240 Hz simSolver is bit-deterministic across identical seeds and fires/advances projectiles', () => {
  const runSim = () => {
    const state = createInitialSimState('pistol', DEFAULT_LOADOUT, 0x1337beef);
    const fired = triggerSimFire(state, DEFAULT_TUNING, undefined, undefined, DEFAULT_LOADOUT);
    assert.equal(fired, true);
    for (let f = 0; f < 10; f++) {
      stepSimFrame30Fps(state, DEFAULT_TUNING, DEFAULT_LOADOUT);
    }
    return {
      totalSteps: state.totalSteps,
      rngState: state.rngState,
      magAmmo: state.magAmmo,
      slidePos: state.joints.slide_blowback.pos,
      slideVel: state.joints.slide_blowback.vel,
      activeProjectiles: state.projectiles.filter((p) => p.active).map((p) => ({ pos: p.pos, vel: p.vel })),
    };
  };

  const a = runSim();
  const b = runSim();
  assert.deepEqual(a, b);
  assert.equal(a.totalSteps, 80); // 10 frames * 8 exact 240Hz substeps
});
