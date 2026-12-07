import * as THREE from 'three';
import { getSkinById } from './cosmetics';
import type { CharacterSkinSpec } from './types';

export interface PlayerRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  applySkin: (skin: CharacterSkinSpec) => void;
  updateAnimation: (params: {
    dt: number;
    speedRatio: number;
    grounded: boolean;
    verticalVel: number;
    squashY: number;
  }) => void;
  dispose: () => void;
}

/**
 * Builds an expressive composite low-poly blocky parkour runner with live skin switching.
 */
export function createPlayerRig(initialSkinId = 'cobalt-runner'): PlayerRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const initialSkin = getSkinById(initialSkinId);

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd1a9,
      roughness: 0.72,
      metalness: 0.0,
    }),
  );
  const jacketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialSkin.jacketColor,
      roughness: 0.55,
      metalness: 0.05,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialSkin.accentColor,
      roughness: 0.42,
      metalness: 0.1,
    }),
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialSkin.pantsColor,
      roughness: 0.75,
      metalness: 0.0,
    }),
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialSkin.shoeColor,
      roughness: 0.5,
      metalness: 0.05,
    }),
  );
  const visorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialSkin.visorColor,
      roughness: 0.2,
      metalness: 0.45,
    }),
  );
  const capMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialSkin.capColor,
      roughness: 0.62,
      metalness: 0.0,
    }),
  );

  // Legs
  const legGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.4, 0.24));
  const shoeGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.14, 0.3));

  const createLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.52, 0);

    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.position.set(0, -0.2, 0);
    pivot.add(legMesh);

    const shoeMesh = new THREE.Mesh(shoeGeo, shoeMat);
    shoeMesh.position.set(0, -0.45, 0.03);
    pivot.add(shoeMesh);

    bodyPivot.add(pivot);
    return pivot;
  };

  const leftLegPivot = createLeg(-0.14);
  const rightLegPivot = createLeg(0.14);

  // Torso
  const torsoGeo = trackGeo(new THREE.BoxGeometry(0.54, 0.56, 0.32));
  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.position.set(0, 0.8, 0);
  bodyPivot.add(torso);

  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.12, 0.33));
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.set(0, 0.86, 0);
  bodyPivot.add(stripe);

  const packGeo = trackGeo(new THREE.BoxGeometry(0.36, 0.38, 0.14));
  const pack = new THREE.Mesh(packGeo, accentMat);
  pack.position.set(0, 0.82, 0.21);
  bodyPivot.add(pack);

  // Arms
  const armGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.46, 0.18));
  const handGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.12, 0.16));

  const createArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 1.02, 0);

    const armMesh = new THREE.Mesh(armGeo, jacketMat);
    armMesh.position.set(0, -0.21, 0);
    pivot.add(armMesh);

    const handMesh = new THREE.Mesh(handGeo, skinMat);
    handMesh.position.set(0, -0.46, 0);
    pivot.add(handMesh);

    bodyPivot.add(pivot);
    return pivot;
  };

  const leftArmPivot = createArm(-0.37);
  const rightArmPivot = createArm(0.37);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.1, 0);
  bodyPivot.add(headGroup);

  const headGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.44, 0.44));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 0.22, 0);
  headGroup.add(head);

  const visorGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.12, 0.08));
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.24, -0.21);
  headGroup.add(visor);

  const capGeo = trackGeo(new THREE.BoxGeometry(0.48, 0.12, 0.46));
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.set(0, 0.46, 0);
  headGroup.add(cap);

  const brimGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.05, 0.22));
  const brim = new THREE.Mesh(brimGeo, capMat);
  brim.position.set(0, 0.41, -0.28);
  headGroup.add(brim);

  const applySkin = (skin: CharacterSkinSpec) => {
    jacketMat.color.setHex(skin.jacketColor);
    accentMat.color.setHex(skin.accentColor);
    capMat.color.setHex(skin.capColor);
    pantsMat.color.setHex(skin.pantsColor);
    shoeMat.color.setHex(skin.shoeColor);
    visorMat.color.setHex(skin.visorColor);
  };

  let runPhase = 0;

  const updateAnimation: PlayerRig['updateAnimation'] = ({
    dt,
    speedRatio,
    grounded,
    verticalVel,
    squashY,
  }) => {
    const invXZ = 1 / Math.sqrt(Math.max(0.55, squashY));
    bodyPivot.scale.set(invXZ, squashY, invXZ);

    if (!grounded) {
      const targetArmPitch = THREE.MathUtils.clamp(-verticalVel * 0.08, -1.1, 0.8);
      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, targetArmPitch - 0.55, 14, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, targetArmPitch - 0.55, 14, dt);
      leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, -0.25, 12, dt);
      rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, 0.25, 12, dt);

      leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, 0.55, 14, dt);
      rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, -0.45, 14, dt);
      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, 0, 16, dt);
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, 0.08, 12, dt);
      return;
    }

    if (speedRatio > 0.06) {
      runPhase += dt * (9.5 + speedRatio * 5.0);
      const swing = Math.sin(runPhase) * 0.85 * Math.min(1.2, speedRatio);
      const bounce = Math.abs(Math.cos(runPhase)) * 0.065 * Math.min(1.2, speedRatio);

      leftLegPivot.rotation.x = swing;
      rightLegPivot.rotation.x = -swing;
      leftArmPivot.rotation.x = -swing * 0.9;
      rightArmPivot.rotation.x = swing * 0.9;
      leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, -0.08, 12, dt);
      rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, 0.08, 12, dt);

      bodyPivot.position.y = bounce;
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, 0.1 * Math.min(1.2, speedRatio), 14, dt);
    } else {
      runPhase += dt * 2.4;
      const idleBreath = Math.sin(runPhase) * 0.015;
      leftLegPivot.rotation.x = THREE.MathUtils.damp(leftLegPivot.rotation.x, 0, 14, dt);
      rightLegPivot.rotation.x = THREE.MathUtils.damp(rightLegPivot.rotation.x, 0, 14, dt);
      leftArmPivot.rotation.x = THREE.MathUtils.damp(leftArmPivot.rotation.x, 0, 14, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, 0, 14, dt);
      leftArmPivot.rotation.z = THREE.MathUtils.damp(leftArmPivot.rotation.z, -0.06, 10, dt);
      rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, 0.06, 10, dt);

      bodyPivot.position.y = idleBreath;
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, 0, 14, dt);
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    geometries.length = 0;
    materials.length = 0;
    root.clear();
  };

  return {
    root,
    bodyPivot,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    applySkin,
    updateAnimation,
    dispose,
  };
}
