import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function composeQuaternion(forward, up) {
  const correctedForward = forward.clone().projectOnPlane(up).normalize();
  const side = new THREE.Vector3().crossVectors(up, correctedForward).normalize();
  const trueForward = new THREE.Vector3().crossVectors(side, up).normalize();
  const matrix = new THREE.Matrix4().makeBasis(side, up, trueForward);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}

function capturePose(object) {
  return {
    rotation: object.rotation.clone(),
    position: object.position.clone()
  };
}

function applyPose(object, pose, rotation, position = null) {
  if (!object || !pose) {
    return;
  }
  object.rotation.set(
    pose.rotation.x + (rotation?.x || 0),
    pose.rotation.y + (rotation?.y || 0),
    pose.rotation.z + (rotation?.z || 0)
  );
  object.position.set(
    pose.position.x + (position?.x || 0),
    pose.position.y + (position?.y || 0),
    pose.position.z + (position?.z || 0)
  );
}

function createNamedLimb(name, geometry, material, yOffset) {
  const group = new THREE.Group();
  group.name = name;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = yOffset;
  mesh.castShadow = true;
  group.add(mesh);
  return group;
}

function createFallbackRider(skinMaterial, fabricMaterial, accentMaterial, darkMaterial) {
  const rider = new THREE.Group();
  rider.name = 'rider';

  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'riderTorso';
  torsoPivot.position.set(0, 1.24, -0.18);
  torsoPivot.rotation.x = 0.22;
  rider.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.38, 12, 16), fabricMaterial);
  torso.position.set(0, 0.28, 0.16);
  torso.castShadow = true;
  torsoPivot.add(torso);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.18, 10, 16), accentMaterial);
  chest.scale.set(1.1, 0.8, 1.2);
  chest.position.set(0, 0.32, 0.2);
  chest.castShadow = true;
  torsoPivot.add(chest);

  const headPivot = new THREE.Group();
  headPivot.name = 'riderHead';
  headPivot.position.set(0, 0.7, 0.3);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), skinMaterial);
  head.castShadow = true;
  headPivot.add(head);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.9),
    new THREE.MeshStandardMaterial({ color: 0x181d24, roughness: 0.44, metalness: 0.5 })
  );
  helmet.position.y = 0.05;
  helmet.castShadow = true;
  headPivot.add(helmet);

  for (const side of [-1, 1]) {
    const shoulder = createNamedLimb(side < 0 ? 'riderUpperArmL' : 'riderUpperArmR', new THREE.CapsuleGeometry(0.06, 0.36, 10, 16), fabricMaterial, -0.18);
    shoulder.position.set(side * 0.23, 0.47, 0.20);
    shoulder.rotation.z = side * 0.52;
    shoulder.rotation.x = -1.25;
    torsoPivot.add(shoulder);

    const forearm = createNamedLimb(side < 0 ? 'riderForearmL' : 'riderForearmR', new THREE.CapsuleGeometry(0.05, 0.34, 10, 16), fabricMaterial, -0.17);
    forearm.position.set(0, -0.36, 0.02);
    forearm.rotation.x = -0.38;
    shoulder.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skinMaterial);
    hand.position.set(0, -0.34, 0.02);
    forearm.add(hand);

    const hip = createNamedLimb(side < 0 ? 'riderThighL' : 'riderThighR', new THREE.CapsuleGeometry(0.09, 0.42, 12, 16), fabricMaterial, -0.21);
    hip.position.set(side * 0.14, 1.18, -0.02);
    hip.rotation.x = 1.28;
    hip.rotation.z = side * 0.14;
    rider.add(hip);

    const knee = createNamedLimb(side < 0 ? 'riderCalfL' : 'riderCalfR', new THREE.CapsuleGeometry(0.075, 0.36, 10, 16), darkMaterial, -0.18);
    knee.position.set(0.02 * side, -0.42, 0.04);
    knee.rotation.x = -1.02;
    knee.rotation.z = side * -0.06;
    hip.add(knee);

    const bootGroup = new THREE.Group();
    bootGroup.position.set(0.02, -0.36, -0.02);
    bootGroup.rotation.x = 0.18;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.18, 10, 16), darkMaterial);
    boot.rotation.x = Math.PI / 2;
    boot.castShadow = true;
    bootGroup.add(boot);
    knee.add(bootGroup);
  }

  return rider;
}

function createEmergencyBike() {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xd8471f, roughness: 0.56, metalness: 0.2 });
  const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.88 });
  const metalMaterial = new THREE.MeshStandardMaterial({ color: 0xaab3c4, roughness: 0.32, metalness: 0.9 });
  const skinMaterial = new THREE.MeshStandardMaterial({ color: 0xc3926a, roughness: 0.88 });
  const fabricMaterial = new THREE.MeshStandardMaterial({ color: 0x2e3b4e, roughness: 0.95 });

  const frontWheelPivot = new THREE.Group();
  frontWheelPivot.name = 'frontWheelPivot';
  frontWheelPivot.position.set(0, 0.43, 1.42);
  const frontWheelSpin = new THREE.Group();
  frontWheelSpin.name = 'frontWheelSpin';
  const frontWheel = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.09, 14, 24), darkMaterial);
  frontWheel.rotation.y = Math.PI / 2;
  frontWheelSpin.add(frontWheel);
  frontWheelPivot.add(frontWheelSpin);
  group.add(frontWheelPivot);

  const rearWheelPivot = new THREE.Group();
  rearWheelPivot.name = 'rearWheelPivot';
  rearWheelPivot.position.set(0, 0.43, -1.28);
  const rearWheelSpin = new THREE.Group();
  rearWheelSpin.name = 'rearWheelSpin';
  const rearWheel = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.09, 14, 24), darkMaterial);
  rearWheel.rotation.y = Math.PI / 2;
  rearWheelSpin.add(rearWheel);
  rearWheelPivot.add(rearWheelSpin);
  group.add(rearWheelPivot);

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 1.82), darkMaterial);
  chassis.position.set(0, 0.88, 0.06);
  group.add(chassis);

  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.92), bodyMaterial);
  tank.position.set(0, 1.02, 0.34);
  group.add(tank);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 1.04), darkMaterial);
  seat.position.set(0, 1.1, -0.16);
  group.add(seat);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.72), bodyMaterial);
  tail.position.set(0, 1.02, -0.94);
  group.add(tail);

  const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.42), bodyMaterial);
  fairing.position.set(0, 1.18, 0.96);
  group.add(fairing);

  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.76), metalMaterial);
  engine.position.set(0, 0.7, -0.08);
  group.add(engine);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.98, 12), metalMaterial);
  exhaust.position.set(-0.28, 0.68, -0.56);
  exhaust.rotation.z = Math.PI / 2;
  exhaust.rotation.y = 0.08;
  exhaust.rotation.x = -0.22;
  group.add(exhaust);

  const forkLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.76, 10), metalMaterial);
  forkLeft.position.set(-0.11, 0.8, 1.22);
  forkLeft.rotation.x = 0.78;
  group.add(forkLeft);
  const forkRight = forkLeft.clone();
  forkRight.position.x = 0.11;
  group.add(forkRight);

  const handlebar = new THREE.Group();
  handlebar.name = 'handlebar';
  handlebar.position.set(0, 1.3, 1.02);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.76, 10), metalMaterial);
  bar.rotation.z = Math.PI / 2;
  handlebar.add(bar);
  const gripLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 10), darkMaterial);
  gripLeft.position.set(-0.36, -0.02, 0.02);
  gripLeft.rotation.z = Math.PI / 2;
  gripLeft.rotation.x = -0.18;
  handlebar.add(gripLeft);
  const gripRight = gripLeft.clone();
  gripRight.position.x = 0.36;
  handlebar.add(gripRight);
  group.add(handlebar);

  for (const side of [-1, 1]) {
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 8), metalMaterial);
    mirrorStem.position.set(side * 0.24, 0.12, -0.05);
    mirrorStem.rotation.z = side * -0.16;
    mirrorStem.rotation.x = 0.3;
    handlebar.add(mirrorStem);

    const mirror = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.28, metalness: 0.55 })
    );
    mirror.position.set(side * 0.26, 0.18, -0.08);
    handlebar.add(mirror);
  }

  for (const side of [-1, 1]) {
    const pegMount = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.09, 8), metalMaterial);
    pegMount.position.set(side * 0.15, 0.62, 0.18);
    pegMount.rotation.z = Math.PI / 2;
    group.add(pegMount);

    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 10), darkMaterial);
    peg.position.set(side * 0.19, 0.58, 0.18);
    peg.rotation.z = Math.PI / 2;
    group.add(peg);
  }

  const rider = createFallbackRider(skinMaterial, fabricMaterial, bodyMaterial, darkMaterial);
  group.add(rider);

  return { scene: group };
}

export class BikeSystem {
  constructor(sceneManager, initialCameraMode = 'third-person') {
    this.sceneManager = sceneManager;
    this.position = new THREE.Vector3(0, 0, 0);
    this.velocity = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, 1);
    this.side = new THREE.Vector3(1, 0, 0);
    this.up = new THREE.Vector3(0, 1, 0);
    this.tempPlanarForward = new THREE.Vector3();
    this.tempLateral = new THREE.Vector3();
    this.tempFrontPoint = new THREE.Vector3();
    this.tempRearPoint = new THREE.Vector3();
    this.tempLeftPoint = new THREE.Vector3();
    this.tempRightPoint = new THREE.Vector3();
    this.tempAveragedNormal = new THREE.Vector3();
    this.tempCameraOffset = new THREE.Vector3();
    this.tempCameraLook = new THREE.Vector3();
    this.cameraState = {
      position: new THREE.Vector3(),
      lookAt: new THREE.Vector3(),
      followStrength: 7.5,
      lookStrength: 8.5
    };
    this.heading = 0;
    this.speed = 12;
    this.steer = 0;
    this.lean = 0;
    this.cameraMode = initialCameraMode;
    this.cameraModes = ['third-person', 'first-person', 'cinematic'];
    this.headlightMode = 'auto';
    this.nitro = 1;
    this.suspension = 0;
    this.shake = 0;
    this.onRoadAssist = 0;
    this.rpm = 1800;

    this.root = new THREE.Group();
    this.visual = new THREE.Group();
    this.root.add(this.visual);
    this.root.position.copy(this.position);
    this.sceneManager.add(this.root);

    this.headlight = new THREE.SpotLight(0xfff4d6, 5.8, 110, 0.6, 0.42, 0.9);
    this.headlight.position.set(0, 1.1, 1.28);
    this.headlight.castShadow = false;
    this.headlight.target.position.set(0, 0.72, 30);
    this.root.add(this.headlight);
    this.root.add(this.headlight.target);

    this.brakeLight = new THREE.PointLight(0xff3f1f, 0.16, 7);
    this.brakeLight.position.set(0, 0.95, -1.42);
    this.root.add(this.brakeLight);
  }

  async load() {
    const loader = new GLTFLoader();
    let gltf;
    try {
      gltf = await loader.loadAsync('/assets/models/bike.gltf');
    } catch (error) {
      gltf = createEmergencyBike();
    }

    this.model = gltf.scene;
    this.model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    this.model.scale.setScalar(0.95);

    this.frontWheelPivot = this.model.getObjectByName('frontWheelPivot');
    this.rearWheelPivot = this.model.getObjectByName('rearWheelPivot');
    this.frontWheelSpin = this.model.getObjectByName('frontWheelSpin') || this.frontWheelPivot;
    this.rearWheelSpin = this.model.getObjectByName('rearWheelSpin') || this.rearWheelPivot;
    this.handlebar = this.model.getObjectByName('handlebar');
    this.rider = this.model.getObjectByName('rider');
    this.riderRig = {
      torso: this.model.getObjectByName('riderTorso'),
      head: this.model.getObjectByName('riderHead'),
      upperArmL: this.model.getObjectByName('riderUpperArmL'),
      upperArmR: this.model.getObjectByName('riderUpperArmR'),
      forearmL: this.model.getObjectByName('riderForearmL'),
      forearmR: this.model.getObjectByName('riderForearmR'),
      thighL: this.model.getObjectByName('riderThighL'),
      thighR: this.model.getObjectByName('riderThighR'),
      calfL: this.model.getObjectByName('riderCalfL'),
      calfR: this.model.getObjectByName('riderCalfR')
    };
    this.riderPose = Object.fromEntries(
      Object.entries(this.riderRig)
        .filter(([, value]) => Boolean(value))
        .map(([key, value]) => [key, capturePose(value)])
    );
    this.visual.add(this.model);
  }

  cycleCamera() {
    const index = this.cameraModes.indexOf(this.cameraMode);
    this.cameraMode = this.cameraModes[(index + 1) % this.cameraModes.length];
    return this.cameraMode;
  }

  setCameraMode(mode) {
    if (this.cameraModes.includes(mode)) {
      this.cameraMode = mode;
    }
  }

  cycleHeadlightMode() {
    const modes = ['auto', 'on', 'off'];
    const index = modes.indexOf(this.headlightMode);
    this.headlightMode = modes[(index + 1) % modes.length];
    return this.headlightMode;
  }

  setHeadlightMode(mode) {
    if (['auto', 'on', 'off'].includes(mode)) {
      this.headlightMode = mode;
    }
  }

  shiftOrigin(zOffset) {
    this.position.z -= zOffset;
    this.root.position.z -= zOffset;
    if (this.debugArrow) this.debugArrow.position.z -= zOffset;
  }

  reset(terrain, z = 0) {
    const snap = terrain.getRoadSnap(z, 0);
    this.position.set(snap.x, snap.height + 0.03, snap.z);
    this.heading = Math.atan2(snap.tangent.x, snap.tangent.z);
    this.forward.copy(snap.tangent);
    this.side.set(this.forward.z, 0, -this.forward.x).normalize();
    this.up.copy(snap.normal);
    this.speed = 12;
    this.steer = 0;
    this.lean = 0;
    this.suspension = 0;
    this.onRoadAssist = 0;
    this.rpm = 1800;
    this.root.position.copy(this.position);
    this.root.quaternion.copy(composeQuaternion(this.forward, this.up));
  }

  returnToRoad(terrain) {
    const laneOffset = this.speed > 20 ? 1.8 : 0;
    const snap = terrain.getRoadSnap(this.position.z + 6, laneOffset);
    this.position.set(snap.x, snap.height + 0.03, snap.z);
    this.heading = Math.atan2(snap.tangent.x, snap.tangent.z);
    this.forward.copy(snap.tangent);
    this.side.set(this.forward.z, 0, -this.forward.x).normalize();
    this.up.copy(snap.normal);
    this.root.position.copy(this.position);
    this.root.quaternion.copy(composeQuaternion(this.forward, this.up));
  }

  alignHeadingToRoad(targetTangent, amount) {
    const currentHeading = this.heading;
    const targetHeading = Math.atan2(targetTangent.x, targetTangent.z);
    const delta = Math.atan2(
      Math.sin(targetHeading - currentHeading),
      Math.cos(targetHeading - currentHeading)
    );
    this.heading += delta * amount;
  }

  animateRider(dt, input) {
    if (!this.rider || !this.riderPose) {
      return;
    }

    const speedRatio = clamp(this.speed / 36, 0, 1);
    const drivePulse = Math.sin(performance.now() * 0.008 + this.speed * 0.03) * (0.015 + speedRatio * 0.012);
    const torsoPitch = 0.02 + speedRatio * 0.11 + input.throttle * 0.04 - input.brake * 0.06;
    const headPitch = -torsoPitch * 0.18 + input.brake * 0.04;
    const armSteer = this.steer * 0.24;
    const legTuck = speedRatio * 0.1 + input.brake * 0.08;
    const kneeBend = 0.08 + speedRatio * 0.08 + input.brake * 0.1;
    const kneeSqueeze = 0.04 + speedRatio * 0.03;

    applyPose(this.riderRig.torso, this.riderPose.torso, {
      x: torsoPitch + drivePulse,
      y: -this.steer * 0.08,
      z: -this.lean * 0.18
    });
    applyPose(this.riderRig.head, this.riderPose.head, {
      x: headPitch,
      y: this.steer * 0.1,
      z: this.lean * 0.08
    });
    applyPose(this.riderRig.upperArmL, this.riderPose.upperArmL, {
      x: -0.28 - armSteer * 0.42,
      y: 0.02,
      z: 0.08 - armSteer * 0.28
    });
    applyPose(this.riderRig.upperArmR, this.riderPose.upperArmR, {
      x: -0.28 + armSteer * 0.42,
      y: -0.02,
      z: -0.08 - armSteer * 0.28
    });
    applyPose(this.riderRig.forearmL, this.riderPose.forearmL, {
      x: 0.34 + input.brake * 0.08,
      y: 0.02,
      z: 0.03 + armSteer * 0.18
    });
    applyPose(this.riderRig.forearmR, this.riderPose.forearmR, {
      x: 0.34 + input.throttle * 0.04,
      y: -0.02,
      z: -0.03 + armSteer * 0.18
    });
    applyPose(this.riderRig.thighL, this.riderPose.thighL, {
      x: -legTuck + drivePulse * 0.35,
      y: 0.03,
      z: kneeSqueeze - this.lean * 0.06
    });
    applyPose(this.riderRig.thighR, this.riderPose.thighR, {
      x: -legTuck - drivePulse * 0.35,
      y: -0.03,
      z: -kneeSqueeze - this.lean * 0.06
    });
    applyPose(this.riderRig.calfL, this.riderPose.calfL, {
      x: -kneeBend,
      y: 0.02,
      z: -0.04
    });
    applyPose(this.riderRig.calfR, this.riderPose.calfR, {
      x: -kneeBend,
      y: -0.02,
      z: 0.04
    });
  }

  update(dt, input, terrain, weatherState, daylight = 1) {
    const autoThrottle = input.brake > 0.4 ? 0.04 : 0.4;
    const throttleForce = autoThrottle + input.throttle * 0.7 - input.brake * 1.15;
    const drag = 0.18 + this.speed * 0.038 + weatherState.rain * 0.08;
    let acceleration = throttleForce * 13 - drag;

    if (input.nitro && this.nitro > 0.02) {
      acceleration += 19;
      this.nitro = Math.max(0, this.nitro - dt * 0.22);
    } else {
      this.nitro = Math.min(1, this.nitro + dt * 0.075);
    }

    this.speed += acceleration * dt;
    this.speed = clamp(this.speed, 5, input.nitro ? 48 : 36);
    const speedRatio = this.speed / 36;
    const targetRpm = 1500 + speedRatio * 6200 + input.throttle * 1500 + input.nitro * 900 - input.brake * 700;
    this.rpm = THREE.MathUtils.damp(this.rpm, clamp(targetRpm, 1100, 9800), 8, dt);

    this.steer = THREE.MathUtils.damp(this.steer, input.steer, 5.6, dt);
    const driftMultiplier = input.drift ? 1.18 : 1;
    const turnRate =
      this.steer *
      (0.28 + this.speed * 0.012) *
      (0.84 / (1 + this.speed * 0.036)) *
      driftMultiplier;
    this.heading += turnRate * dt;

    const planarForward = this.tempPlanarForward.set(Math.sin(this.heading), 0, Math.cos(this.heading)).normalize();
    this.velocity.copy(planarForward).multiplyScalar(this.speed);
    this.position.addScaledVector(this.velocity, dt);

    const wheelBase = 2.72;
    const trackWidth = 0.55;
    const lateral = this.tempLateral.set(planarForward.z, 0, -planarForward.x);
    const frontPoint = this.tempFrontPoint.copy(this.position).addScaledVector(planarForward, wheelBase * 0.5);
    const rearPoint = this.tempRearPoint.copy(this.position).addScaledVector(planarForward, -wheelBase * 0.5);
    const leftPoint = this.tempLeftPoint.copy(this.position).addScaledVector(lateral, -trackWidth);
    const rightPoint = this.tempRightPoint.copy(this.position).addScaledVector(lateral, trackWidth);

    const centerSample = terrain.getSurfaceSample(this.position.x, this.position.z);
    const frontSample = terrain.getSurfaceSample(frontPoint.x, frontPoint.z);
    const rearSample = terrain.getSurfaceSample(rearPoint.x, rearPoint.z);
    const leftSample = terrain.getSurfaceSample(leftPoint.x, leftPoint.z);
    const rightSample = terrain.getSurfaceSample(rightPoint.x, rightPoint.z);

    const averagedNormal = this.tempAveragedNormal
      .copy(centerSample.normal)
      .add(frontSample.normal)
      .add(rearSample.normal)
      .add(leftSample.normal)
      .add(rightSample.normal)
      .normalize();

    this.forward.copy(planarForward.projectOnPlane(averagedNormal).normalize());
    this.side.crossVectors(averagedNormal, this.forward).normalize();
    this.up.copy(averagedNormal);

    const terrainRoll = Math.atan2(rightSample.height - leftSample.height, trackWidth * 2);
    const desiredLean = clamp(-this.steer * (this.speed / 20), -0.5, 0.5) + terrainRoll * 0.18;
    this.lean = THREE.MathUtils.damp(this.lean, desiredLean, 6.5, dt);

    const roughness = Math.abs(frontSample.height - rearSample.height) + Math.abs(leftSample.height - rightSample.height);
    this.suspension = THREE.MathUtils.damp(this.suspension, roughness * 0.045, 7.5, dt);
    this.shake = THREE.MathUtils.damp(this.shake, roughness * 0.012 + (this.speed / 48) * 0.032, 3.5, dt);

    const roadOffset = this.position.x - centerSample.road.center;
    const hardRoadLimit = centerSample.road.width * 0.48;
    const softRoadLimit = centerSample.road.width * 0.34;
    if (Math.abs(roadOffset) > hardRoadLimit) {
      this.position.x = centerSample.road.center + clamp(roadOffset, -hardRoadLimit, hardRoadLimit);
      this.alignHeadingToRoad(centerSample.road.tangent, Math.min(dt * 8, 0.32));
      this.onRoadAssist = THREE.MathUtils.damp(this.onRoadAssist, 1, 4.5, dt);
    } else if (Math.abs(roadOffset) > softRoadLimit) {
      const edgeRatio = (Math.abs(roadOffset) - softRoadLimit) / Math.max(hardRoadLimit - softRoadLimit, 0.001);
      this.position.x = THREE.MathUtils.lerp(this.position.x, centerSample.road.center + clamp(roadOffset, -softRoadLimit, softRoadLimit), dt * (2 + edgeRatio * 4));
      this.alignHeadingToRoad(centerSample.road.tangent, Math.min(dt * (2 + edgeRatio * 3), 0.18));
      this.onRoadAssist = THREE.MathUtils.damp(this.onRoadAssist, 0.75, 4, dt);
      this.speed = Math.min(this.speed, 28);
    } else {
      this.onRoadAssist = THREE.MathUtils.damp(this.onRoadAssist, 0, 3, dt);
    }

    // Re-sample after road-assist corrections. Using wheel-contact samples avoids clipping on steep ramps.
    const correctedPlanarForward = this.tempPlanarForward.set(Math.sin(this.heading), 0, Math.cos(this.heading)).normalize();
    const correctedFrontPoint = this.tempFrontPoint.copy(this.position).addScaledVector(correctedPlanarForward, wheelBase * 0.5);
    const correctedRearPoint = this.tempRearPoint.copy(this.position).addScaledVector(correctedPlanarForward, -wheelBase * 0.5);
    const finalCenter = terrain.getSurfaceSample(this.position.x, this.position.z);
    const finalFront = terrain.getSurfaceSample(correctedFrontPoint.x, correctedFrontPoint.z);
    const finalRear = terrain.getSurfaceSample(correctedRearPoint.x, correctedRearPoint.z);

    const contactY = (finalFront.height + finalRear.height) * 0.5 + 0.045;
    this.position.y = Math.max(finalCenter.height + 0.03, contactY);
    this.up
      .copy(finalCenter.normal)
      .add(finalFront.normal)
      .add(finalRear.normal)
      .normalize();
    this.forward.copy(correctedPlanarForward.projectOnPlane(this.up).normalize());
    this.side.crossVectors(this.up, this.forward).normalize();
    this.root.position.copy(this.position);
    this.root.quaternion.copy(composeQuaternion(this.forward, this.up));
    this.visual.rotation.set(0, 0, this.lean, 'XYZ');
    this.visual.position.y = Math.sin(performance.now() * 0.018) * this.suspension * 0.5;

    if (this.handlebar) {
      this.handlebar.rotation.y = this.steer * 0.45;
    }
    if (this.rider) {
      this.rider.rotation.z = this.lean * 0.45;
      this.rider.position.y = -this.suspension * 0.12;
    }
    this.animateRider(dt, input);

    const wheelSpin = this.speed * dt * 2.1;
    if (this.frontWheelPivot) {
      this.frontWheelPivot.rotation.y = this.steer * 0.32;
    }
    if (this.frontWheelSpin) {
      this.frontWheelSpin.rotation.x -= wheelSpin;
    }
    if (this.rearWheelSpin) {
      this.rearWheelSpin.rotation.x -= wheelSpin;
    }

    const autoHeadlight = 0.35 + (1 - daylight) * 7.2 + weatherState.fog * 1.4;
    const headlightIntensity =
      this.headlightMode === 'on'
        ? Math.max(9.5, autoHeadlight)
        : this.headlightMode === 'off'
          ? 0
          : autoHeadlight;
    const taillightBase = this.headlightMode === 'off' ? 0.04 : 0.12 + (1 - daylight) * 0.22;
    this.headlight.intensity = headlightIntensity;
    this.brakeLight.intensity = taillightBase + input.brake * 1.5;
  }

  getCameraState() {
    const offset = (target, x, y, z) => target.set(x, y, z).applyQuaternion(this.root.quaternion).add(this.position);
    const lookPoint = offset(this.tempCameraLook, 0, 1.35, 11);

    if (this.cameraMode === 'first-person') {
      offset(this.cameraState.position, 0, 1.75, 0.22);
      this.cameraState.lookAt.copy(lookPoint).addScaledVector(this.forward, 9);
      this.cameraState.followStrength = 14;
      this.cameraState.lookStrength = 14;
      return this.cameraState;
    }

    if (this.cameraMode === 'cinematic') {
      offset(this.cameraState.position, Math.sin(performance.now() * 0.0008) * 1.4, 3.8, -9.6);
      offset(this.cameraState.lookAt, 0, 1.4, 12);
      this.cameraState.followStrength = 4.5;
      this.cameraState.lookStrength = 5.2;
      return this.cameraState;
    }

    offset(this.cameraState.position, 0, 2.9, -7.5);
    offset(this.cameraState.lookAt, 0, 1.25, 10.5);
    this.cameraState.followStrength = 7.5;
    this.cameraState.lookStrength = 8.5;
    return this.cameraState;
  }

  getCameraShake() {
    return this.cameraMode === 'first-person' ? this.shake * 0.5 : this.shake;
  }

  getSpeedKmh() {
    return this.speed * 4.4;
  }

  getRpm() {
    return this.rpm;
  }

  getRpmNormalized() {
    return clamp((this.rpm - 1000) / 9000, 0, 1);
  }
}
