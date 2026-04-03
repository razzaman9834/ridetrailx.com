import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

if (!globalThis.FileReader) {
  globalThis.FileReader = class FileReaderPolyfill {
    constructor() {
      this.result = null;
      this.onload = null;
      this.onloadend = null;
      this.listeners = new Map();
    }

    addEventListener(type, callback) {
      this.listeners.set(type, callback);
    }

    dispatch(type) {
      const event = { target: this, type };
      if (type === 'load' && this.onload) this.onload(event);
      if (type === 'loadend' && this.onloadend) this.onloadend(event);
      if (this.listeners.has(type)) this.listeners.get(type)(event);
    }

    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer();
      this.dispatch('load');
      this.dispatch('loadend');
    }

    async readAsDataURL(blob) {
      const buffer = Buffer.from(await blob.arrayBuffer());
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${buffer.toString('base64')}`;
      this.dispatch('load');
      this.dispatch('loadend');
    }
  };
}

const outputDir = path.resolve('public/assets/models');
const outputFile = path.join(outputDir, 'bike.gltf');

fs.mkdirSync(outputDir, { recursive: true });

const paint = new THREE.MeshPhysicalMaterial({
  color: 0xbd2f18,
  roughness: 0.3,
  metalness: 0.62,
  clearcoat: 0.9,
  clearcoatRoughness: 0.18
});
const dark = new THREE.MeshStandardMaterial({
  color: 0x0e1014,
  roughness: 0.82,
  metalness: 0.18
});
const silver = new THREE.MeshPhysicalMaterial({
  color: 0xc4ccd8,
  roughness: 0.2,
  metalness: 0.96,
  clearcoat: 0.28
});
const chrome = new THREE.MeshPhysicalMaterial({
  color: 0xe6edf6,
  roughness: 0.1,
  metalness: 1,
  clearcoat: 0.22
});
const tireMaterial = new THREE.MeshStandardMaterial({
  color: 0x111111,
  roughness: 0.95,
  metalness: 0.04
});
const skin = new THREE.MeshStandardMaterial({
  color: 0xc5946a,
  roughness: 0.86
});
const cloth = new THREE.MeshStandardMaterial({
  color: 0x2c3948,
  roughness: 0.96
});
const helmet = new THREE.MeshPhysicalMaterial({
  color: 0x171c23,
  roughness: 0.26,
  metalness: 0.58,
  clearcoat: 0.85,
  clearcoatRoughness: 0.16
});
const trim = new THREE.MeshStandardMaterial({
  color: 0x272d36,
  roughness: 0.58,
  metalness: 0.36
});
const glass = new THREE.MeshPhysicalMaterial({
  color: 0x99bdd7,
  transparent: true,
  opacity: 0.46,
  roughness: 0.08,
  metalness: 0.18,
  transmission: 0.15,
  clearcoat: 0.6
});

function createTube(name, start, end, radius, material) {
  const direction = new THREE.Vector3().subVectors(end, start);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 12);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createWheel(name) {
  const group = new THREE.Group();
  group.name = name;

  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(0.43, 0.09, 16, 28),
    tireMaterial
  );
  tire.rotation.y = Math.PI / 2;
  tire.castShadow = true;
  tire.receiveShadow = true;

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.03, 10, 18),
    silver
  );
  rim.rotation.y = Math.PI / 2;
  rim.castShadow = true;
  rim.receiveShadow = true;

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 0.18, 18),
    chrome
  );
  hub.rotation.z = Math.PI / 2;
  hub.castShadow = true;
  hub.receiveShadow = true;

  for (const side of [-1, 1]) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.018, 24),
      new THREE.MeshStandardMaterial({ color: 0x7d8794, roughness: 0.34, metalness: 0.82 })
    );
    disc.rotation.z = Math.PI / 2;
    disc.position.x = side * 0.07;
    disc.castShadow = true;
    group.add(disc);
  }

  for (let i = 0; i < 10; i += 1) {
    const spoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, 0.6, 6),
      silver
    );
    spoke.rotation.z = Math.PI / 2;
    spoke.rotation.x = (Math.PI * i) / 5;
    spoke.castShadow = true;
    group.add(spoke);
  }

  group.add(tire, rim, hub);
  return group;
}

function createRider() {
  const rider = new THREE.Group();
  rider.name = 'rider';
  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'riderTorso';
  torsoPivot.position.set(0, 1.24, -0.18);
  torsoPivot.rotation.x = 0.22;
  rider.add(torsoPivot);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.38, 12, 16), cloth);
  torso.position.set(0, 0.28, 0.16);
  torso.castShadow = true;
  torsoPivot.add(torso);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.18, 10, 16), paint);
  chest.scale.set(1.1, 0.8, 1.2);
  chest.position.set(0, 0.32, 0.2);
  chest.castShadow = true;
  torsoPivot.add(chest);

  const headPivot = new THREE.Group();
  headPivot.name = 'riderHead';
  headPivot.position.set(0, 0.7, 0.3);
  torsoPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), skin);
  head.castShadow = true;
  headPivot.add(head);

  const helmetShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.9),
    helmet
  );
  helmetShell.position.y = 0.05;
  helmetShell.castShadow = true;
  headPivot.add(helmetShell);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.13), glass);
  visor.position.set(0, -0.02, 0.18);
  headPivot.add(visor);

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.name = side < 0 ? 'riderUpperArmL' : 'riderUpperArmR';
    shoulder.position.set(side * 0.23, 0.47, 0.20); // Moved back in Z
    shoulder.rotation.z = side * 0.52;
    shoulder.rotation.x = -1.25; // Adjusted since we moved Z back
    torsoPivot.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.36, 10, 16), cloth);
    upperArm.position.y = -0.18;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.name = side < 0 ? 'riderForearmL' : 'riderForearmR';
    forearm.position.set(0, -0.36, 0.02);
    forearm.rotation.x = -0.38;
    shoulder.add(forearm);

    const forearmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.34, 10, 16), cloth);
    forearmMesh.position.y = -0.17;
    forearmMesh.castShadow = true;
    forearm.add(forearmMesh);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), skin);
    hand.position.set(0, -0.34, 0.02);
    forearm.add(hand);

    const hip = new THREE.Group();
    hip.name = side < 0 ? 'riderThighL' : 'riderThighR';
    hip.position.set(side * 0.14, 1.18, -0.02);
    hip.rotation.x = 1.28;
    hip.rotation.z = side * 0.14;
    rider.add(hip);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.42, 12, 16), cloth);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.name = side < 0 ? 'riderCalfL' : 'riderCalfR';
    knee.position.set(0.02 * side, -0.42, 0.04);
    knee.rotation.x = -1.02;
    knee.rotation.z = side * -0.06;
    hip.add(knee);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.36, 10, 16), dark);
    calf.position.y = -0.18;
    calf.castShadow = true;
    knee.add(calf);

    const bootGroup = new THREE.Group();
    bootGroup.position.set(0.02, -0.36, -0.02);
    bootGroup.rotation.x = 0.18;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.18, 10, 16), dark);
    boot.rotation.x = Math.PI / 2;
    boot.castShadow = true;
    bootGroup.add(boot);
    knee.add(bootGroup);
  }

  return rider;
}

const bike = new THREE.Group();
bike.name = 'bike';

const rearHub = new THREE.Vector3(0, 0.43, -1.28);
const frontHub = new THREE.Vector3(0, 0.43, 1.44);
bike.add(createTube('forkLeft', new THREE.Vector3(-0.11, 1.12, 0.98), new THREE.Vector3(-0.11, 0.5, 1.44), 0.035, chrome));
bike.add(createTube('forkRight', new THREE.Vector3(0.11, 1.12, 0.98), new THREE.Vector3(0.11, 0.5, 1.44), 0.035, chrome));
bike.add(createTube('swingArmLeft', new THREE.Vector3(-0.24, 0.62, -0.18), new THREE.Vector3(-0.18, 0.46, -1.24), 0.05, trim));
bike.add(createTube('swingArmRight', new THREE.Vector3(0.24, 0.62, -0.18), new THREE.Vector3(0.18, 0.46, -1.24), 0.05, trim));
bike.add(createTube('rearShock', new THREE.Vector3(-0.16, 1.04, -0.3), new THREE.Vector3(-0.08, 0.66, -0.86), 0.032, chrome));
bike.add(createTube('frameTopLeft', new THREE.Vector3(-0.19, 1.02, 0.3), new THREE.Vector3(-0.16, 0.74, -0.42), 0.036, trim));
bike.add(createTube('frameTopRight', new THREE.Vector3(0.19, 1.02, 0.3), new THREE.Vector3(0.16, 0.74, -0.42), 0.036, trim));
bike.add(createTube('frameDownLeft', new THREE.Vector3(-0.15, 0.86, 0.38), new THREE.Vector3(-0.12, 0.52, -0.16), 0.032, trim));
bike.add(createTube('frameDownRight', new THREE.Vector3(0.15, 0.86, 0.38), new THREE.Vector3(0.12, 0.52, -0.16), 0.032, trim));

const rearWheelPivot = new THREE.Group();
rearWheelPivot.name = 'rearWheelPivot';
rearWheelPivot.position.copy(rearHub);
const rearWheelSpin = new THREE.Group();
rearWheelSpin.name = 'rearWheelSpin';
rearWheelSpin.add(createWheel('rearWheel'));
rearWheelPivot.add(rearWheelSpin);
bike.add(rearWheelPivot);

const frontWheelPivot = new THREE.Group();
frontWheelPivot.name = 'frontWheelPivot';
frontWheelPivot.position.copy(frontHub);
const frontWheelSpin = new THREE.Group();
frontWheelSpin.name = 'frontWheelSpin';
frontWheelSpin.add(createWheel('frontWheel'));
frontWheelPivot.add(frontWheelSpin);
bike.add(frontWheelPivot);

const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 1.6), trim);
chassis.position.set(0, 0.86, 0.02);
chassis.castShadow = true;
bike.add(chassis);

const tank = new THREE.Group();
const tankCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.44, 6, 14), paint);
tankCore.rotation.x = Math.PI / 2;
tankCore.scale.set(1.2, 1, 1.08);
tankCore.castShadow = true;
tank.add(tankCore);
const tankLower = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.18, 0.62), trim);
tankLower.position.set(0, -0.08, 0.04);
tankLower.castShadow = true;
tank.add(tankLower);
const tankKneePadL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.4), dark);
tankKneePadL.position.set(-0.28, -0.02, 0.08);
tankKneePadL.rotation.z = -0.2;
tankKneePadL.castShadow = true;
tank.add(tankKneePadL);
const tankKneePadR = tankKneePadL.clone();
tankKneePadR.position.x *= -1;
tankKneePadR.rotation.z *= -1;
tank.add(tankKneePadR);
tank.position.set(0, 1.02, 0.28);
bike.add(tank);

const tankCap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), silver);
tankCap.position.set(0, 1.22, 0.44);
tankCap.castShadow = true;
bike.add(tankCap);

const seat = new THREE.Group();
const riderSeat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.72), dark);
riderSeat.position.set(0, 0.02, -0.18);
riderSeat.rotation.x = -0.1;
riderSeat.castShadow = true;
seat.add(riderSeat);
const passengerSeat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.34), dark);
passengerSeat.position.set(0, 0.08, -0.64);
passengerSeat.rotation.x = 0.08;
passengerSeat.castShadow = true;
seat.add(passengerSeat);
seat.position.set(0, 1.1, 0);
bike.add(seat);

const tail = new THREE.Group();
const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.62), paint);
tailCowl.position.set(0, 0, -0.92);
tailCowl.rotation.x = 0.12;
tailCowl.castShadow = true;
tail.add(tailCowl);
const tailLight = new THREE.Mesh(
  new THREE.BoxGeometry(0.24, 0.08, 0.1),
  new THREE.MeshStandardMaterial({ color: 0xff5537, emissive: 0x992717, emissiveIntensity: 0.65, roughness: 0.3 })
);
tailLight.position.set(0, -0.01, -1.22);
tail.add(tailLight);
tail.position.set(0, 1.02, 0);
bike.add(tail);

const frontFairing = new THREE.Group();
const fairingShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.24, 6, 14), paint);
fairingShell.rotation.x = Math.PI / 2;
fairingShell.scale.set(1.25, 1.15, 0.9);
fairingShell.castShadow = true;
frontFairing.add(fairingShell);
const noseTrim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.2), trim);
noseTrim.position.set(0, -0.04, 0.18);
noseTrim.castShadow = true;
frontFairing.add(noseTrim);
frontFairing.position.set(0, 1.18, 0.98);
bike.add(frontFairing);

const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.05), glass);
windshield.position.set(0, 1.42, 1.02);
windshield.rotation.x = 0.46;
windshield.castShadow = true;
bike.add(windshield);

const engine = new THREE.Group();
const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.52), silver);
engineBlock.position.set(0, 0.7, -0.04);
engineBlock.castShadow = true;
engine.add(engineBlock);
const crankCase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 18), chrome);
crankCase.rotation.z = Math.PI / 2;
crankCase.position.set(0.1, 0.62, -0.06);
crankCase.castShadow = true;
engine.add(crankCase);
for (const side of [-1, 1]) {
  const cylinderHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.26), trim);
  cylinderHead.position.set(side * 0.18, 0.82, 0.02);
  cylinderHead.castShadow = true;
  engine.add(cylinderHead);
}
bike.add(engine);

const exhaustPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.76, 12), chrome);
exhaustPipe.position.set(-0.24, 0.64, -0.28);
exhaustPipe.rotation.z = Math.PI / 2;
exhaustPipe.rotation.y = 0.08;
exhaustPipe.rotation.x = -0.22;
exhaustPipe.castShadow = true;
bike.add(exhaustPipe);

const exhaustMuffler = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.36, 6, 12), silver);
exhaustMuffler.rotation.z = Math.PI / 2;
exhaustMuffler.rotation.x = -0.22;
exhaustMuffler.position.set(-0.32, 0.74, -0.86);
exhaustMuffler.castShadow = true;
bike.add(exhaustMuffler);

const handlebar = new THREE.Group();
handlebar.name = 'handlebar';
handlebar.position.set(0, 1.28, 0.98);
const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 10), chrome);
bar.rotation.z = Math.PI / 2;
bar.castShadow = true;
handlebar.add(bar);
const gripLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.14, 10), dark);
gripLeft.position.set(-0.34, -0.02, 0.02);
gripLeft.rotation.z = Math.PI / 2;
gripLeft.rotation.x = -0.16;
gripLeft.castShadow = true;
handlebar.add(gripLeft);
const gripRight = gripLeft.clone();
gripRight.position.x = 0.34;
handlebar.add(gripRight);
bike.add(handlebar);

const topClamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), silver);
topClamp.position.set(0, 1.18, 0.94);
topClamp.castShadow = true;
bike.add(topClamp);

for (const side of [-1, 1]) {
  const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 8), chrome);
  mirrorStem.position.set(side * 0.22, 0.12, -0.06);
  mirrorStem.rotation.z = side * -0.16;
  mirrorStem.rotation.x = 0.3;
  handlebar.add(mirrorStem);

  const mirror = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 10, 10),
    trim
  );
  mirror.position.set(side * 0.24, 0.2, -0.1);
  handlebar.add(mirror);
}

for (const side of [-1, 1]) {
  const pegMount = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.09, 8), trim);
  pegMount.position.set(side * 0.15, 0.6, 0.16);
  pegMount.rotation.z = Math.PI / 2;
  pegMount.castShadow = true;
  bike.add(pegMount);

  const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 10), dark);
  peg.position.set(side * 0.19, 0.56, 0.16);
  peg.rotation.z = Math.PI / 2;
  peg.castShadow = true;
  bike.add(peg);
}

const frontFender = new THREE.Mesh(
  new THREE.CylinderGeometry(0.5, 0.5, 0.1, 24, 1, false, Math.PI * 0.12, Math.PI * 0.76),
  paint
);
frontFender.rotation.z = Math.PI / 2;
frontFender.position.set(0, 0.74, 1.44);
frontFender.castShadow = true;
bike.add(frontFender);

const rearFender = new THREE.Mesh(
  new THREE.CylinderGeometry(0.48, 0.48, 0.14, 24, 1, false, Math.PI * 1.14, Math.PI * 0.7),
  trim
);
rearFender.rotation.z = Math.PI / 2;
rearFender.position.set(0, 0.68, -1.28);
rearFender.castShadow = true;
bike.add(rearFender);

const headlight = new THREE.Mesh(
  new THREE.SphereGeometry(0.16, 12, 12),
  new THREE.MeshStandardMaterial({ color: 0xffedb6, emissive: 0xffd866, emissiveIntensity: 0.7, roughness: 0.18 })
);
headlight.position.set(0, 1.17, 1.18);
headlight.castShadow = true;
bike.add(headlight);

for (const side of [-1, 1]) {
  const indicator = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xffa63d, emissive: 0x9b5a10, emissiveIntensity: 0.35 })
  );
  indicator.position.set(side * 0.24, 1.12, 1.12);
  bike.add(indicator);
}

const rider = createRider();
bike.add(rider);

const exporter = new GLTFExporter();

try {
  const result = await exporter.parseAsync(bike, { binary: false, trs: false, onlyVisible: true });
  fs.writeFileSync(outputFile, JSON.stringify(result, null, 2));
  console.log(`Generated ${outputFile}`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
