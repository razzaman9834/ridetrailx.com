import * as THREE from 'three';

function randomFromSeed(seed) {
  const value = Math.sin(seed * 91.77) * 43758.5453123;
  return value - Math.floor(value);
}

function composeRoadQuaternion(tangent, normal) {
  const up = normal.clone().normalize();
  const forward = tangent.clone().projectOnPlane(up).normalize();
  const side = new THREE.Vector3().crossVectors(up, forward).normalize();
  const correctedForward = new THREE.Vector3().crossVectors(side, up).normalize();
  const matrix = new THREE.Matrix4().makeBasis(side, up, correctedForward);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}

export class TrafficSystem {
  constructor(sceneManager, density = 'medium') {
    this.sceneManager = sceneManager;
    this.group = new THREE.Group();
    this.group.name = 'traffic';
    this.sceneManager.add(this.group);
    this.vehicles = [];
    this.initialized = false;
    this.setDensity(density);
  }

  setDensity(density) {
    this.density = density;
    const densityMap = { off: 0, low: 5, medium: 10, high: 16 };
    this.maxVehicles = densityMap[density] ?? 10;
    this.reset();
  }

  reset() {
    this.vehicles.forEach((vehicle) => this.group.remove(vehicle.group));
    this.vehicles = [];
    this.initialized = false;
  }

  shiftOrigin(zOffset) {
    this.vehicles.forEach((vehicle) => {
      vehicle.z -= zOffset;
      vehicle.group.position.z -= zOffset;
    });
  }

  initialize() {
    if (this.initialized || this.maxVehicles === 0) {
      return;
    }

    for (let i = 0; i < this.maxVehicles; i += 1) {
      const car = this.createVehicle(i);
      this.vehicles.push(car);
      this.group.add(car.group);
    }
    this.initialized = true;
  }

  createVehicle(seed) {
    const group = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color().setHSL(randomFromSeed(seed) * 0.18 + 0.02, 0.6, 0.48),
      roughness: 0.48,
      metalness: 0.24
    });
    const glassMaterial = new THREE.MeshStandardMaterial({ color: 0xa8b6ca, roughness: 0.32, metalness: 0.2 });
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 3.8), bodyMaterial);
    body.position.y = 0.7;
    body.castShadow = true;
    group.add(body);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.62, 1.7), glassMaterial);
    cabin.position.set(0, 1.18, -0.1);
    cabin.castShadow = true;
    group.add(cabin);

    for (const wheelOffsetX of [-0.8, 0.8]) {
      for (const wheelOffsetZ of [-1.2, 1.2]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12), wheelMaterial);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wheelOffsetX, 0.34, wheelOffsetZ);
        wheel.castShadow = true;
        group.add(wheel);
      }
    }

    return {
      group,
      laneOffset: randomFromSeed(seed + 1) > 0.5 ? -3.2 : 3.2,
      z: 0,
      speed: 10 + randomFromSeed(seed + 5) * 8,
      direction: randomFromSeed(seed + 7) > 0.62 ? -1 : 1
    };
  }

  respawnVehicle(vehicle, bikePosition, terrain, offsetSeed) {
    const ahead = vehicle.direction > 0;
    vehicle.z = bikePosition.z + (ahead ? 140 : -120) + vehicle.direction * (randomFromSeed(offsetSeed + 2) * 260);
    vehicle.speed = 10 + randomFromSeed(offsetSeed + 3) * 10;
    vehicle.laneOffset = randomFromSeed(offsetSeed + 4) > 0.5 ? -3.4 : 3.4;
    this.placeVehicle(vehicle, terrain);
  }

  placeVehicle(vehicle, terrain) {
    const road = terrain.getRoadInfo(vehicle.z);
    const laneOffset = vehicle.direction > 0 ? vehicle.laneOffset : -vehicle.laneOffset;
    const x = road.center + laneOffset;
    const sample = terrain.getSurfaceSample(x, vehicle.z);
    vehicle.group.position.set(x, sample.height + 0.03, vehicle.z);
    const tangent = road.tangent.clone().multiplyScalar(vehicle.direction);
    vehicle.group.quaternion.copy(composeRoadQuaternion(tangent, sample.normal));
  }

  update(dt, bikePosition, terrain) {
    this.initialize();
    if (this.maxVehicles === 0) {
      return;
    }

    this.vehicles.forEach((vehicle, index) => {
      if (vehicle.group.position.lengthSq() === 0) {
        this.respawnVehicle(vehicle, bikePosition, terrain, index * 18.7);
      }

      vehicle.z += vehicle.speed * dt * vehicle.direction;
      this.placeVehicle(vehicle, terrain);

      const dz = vehicle.z - bikePosition.z;
      if (dz > 440 || dz < -220) {
        this.respawnVehicle(vehicle, bikePosition, terrain, index * 41.2 + performance.now() * 0.0001);
      }
    });
  }
}
