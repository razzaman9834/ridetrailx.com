import * as THREE from 'three';

function seededRandom(seed) {
  const value = Math.sin(seed * 127.1) * 43758.5453123;
  return value - Math.floor(value);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export class PickupSystem {
  constructor(sceneManager, audio) {
    this.sceneManager = sceneManager;
    this.audio = audio;

    this.group = new THREE.Group();
    this.group.name = 'pickups';
    this.sceneManager.add(this.group);

    this.enabled = false;
    this.money = 0;
    this.fuel = 1;
    this.fuelOut = false;

    this.spawnStep = 18;
    this.nextSpawnZ = 0;

    this.coinPool = [];
    this.fuelPool = [];
    this.activeCoins = [];
    this.activeFuel = [];

    this.coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.08, 18);
    this.fuelGeo = new THREE.BoxGeometry(0.42, 0.55, 0.26);

    this.coinMat = new THREE.MeshStandardMaterial({
      color: 0xf3c64a,
      emissive: 0x6b4d12,
      emissiveIntensity: 0.35,
      metalness: 0.55,
      roughness: 0.35
    });
    this.fuelMat = new THREE.MeshStandardMaterial({
      color: 0x42c0ff,
      emissive: 0x123e5d,
      emissiveIntensity: 0.35,
      metalness: 0.1,
      roughness: 0.42
    });
  }

  resetForMode(mode) {
    this.enabled = mode === 'challenge';
    this.money = 0;
    this.fuel = 1;
    this.fuelOut = false;
    this.nextSpawnZ = 0;

    for (const mesh of this.activeCoins) this.despawnCoin(mesh);
    for (const mesh of this.activeFuel) this.despawnFuel(mesh);
    this.activeCoins.length = 0;
    this.activeFuel.length = 0;

    this.group.visible = this.enabled;
  }

  shiftOrigin(zOffset) {
    if (!this.enabled) return;
    for (const coin of this.activeCoins) coin.position.z -= zOffset;
    for (const fuel of this.activeFuel) fuel.position.z -= zOffset;
    this.nextSpawnZ -= zOffset;
  }

  tryRefuelWithMoney() {
    if (!this.enabled) return false;
    const cost = 35;
    if (this.money < cost) return false;
    if (this.fuel >= 0.98) return false;
    this.money -= cost;
    this.fuel = clamp(this.fuel + 0.42, 0, 1);
    if (this.audio?.playSfx) this.audio.playSfx('refuel');
    return true;
  }

  update(dt, bike, terrain, input) {
    if (!this.enabled) return;

    const bikeZ = bike.position.z;
    const lookAhead = 360;
    const despawnBehind = 80;

    if (this.nextSpawnZ < bikeZ + 40) {
      this.nextSpawnZ = Math.floor((bikeZ + 40) / this.spawnStep) * this.spawnStep;
    }

    while (this.nextSpawnZ < bikeZ + lookAhead) {
      this.spawnAtZ(this.nextSpawnZ, terrain);
      this.nextSpawnZ += this.spawnStep;
    }

    // Consume fuel (challenge mode only)
    const speedKmh = bike.getSpeedKmh();
    const speedFactor = clamp(speedKmh / 220, 0, 1);
    const nitroFactor = input?.nitro ? 1 : 0;
    const throttleFactor = clamp(input?.throttle ?? 0, 0, 1);
    const burn = 0.0022 + speedFactor * 0.006 + throttleFactor * 0.004 + nitroFactor * 0.01;
    this.fuel = clamp(this.fuel - burn * dt, 0, 1);
    this.fuelOut = this.fuel <= 0.001;

    const time = performance.now() * 0.001;

    // Update + collect coins
    for (let i = this.activeCoins.length - 1; i >= 0; i -= 1) {
      const coin = this.activeCoins[i];
      if (coin.position.z < bikeZ - despawnBehind) {
        this.activeCoins.splice(i, 1);
        this.despawnCoin(coin);
        continue;
      }
      coin.rotation.y += dt * 2.4;
      coin.position.y = coin.userData.baseY + Math.sin(time * 3.2 + coin.userData.phase) * 0.08;
      const dx = coin.position.x - bike.position.x;
      const dz = coin.position.z - bikeZ;
      if (dx * dx + dz * dz < 1.25) {
        this.money += coin.userData.value;
        if (this.audio?.playSfx) this.audio.playSfx('coin');
        this.activeCoins.splice(i, 1);
        this.despawnCoin(coin);
      }
    }

    // Update + collect fuel
    for (let i = this.activeFuel.length - 1; i >= 0; i -= 1) {
      const can = this.activeFuel[i];
      if (can.position.z < bikeZ - despawnBehind) {
        this.activeFuel.splice(i, 1);
        this.despawnFuel(can);
        continue;
      }
      can.rotation.y += dt * 1.5;
      can.position.y = can.userData.baseY + Math.sin(time * 2.5 + can.userData.phase) * 0.06;
      const dx = can.position.x - bike.position.x;
      const dz = can.position.z - bikeZ;
      if (dx * dx + dz * dz < 1.55) {
        this.fuel = clamp(this.fuel + can.userData.amount, 0, 1);
        this.fuelOut = this.fuel <= 0.001;
        if (this.audio?.playSfx) this.audio.playSfx('fuel');
        this.activeFuel.splice(i, 1);
        this.despawnFuel(can);
      }
    }
  }

  spawnAtZ(z, terrain) {
    const road = terrain.getRoadInfo(z);
    const preset = terrain.getRoutePreset(z);
    const seed = Math.floor(z / this.spawnStep) * 991 + (preset.charCodeAt(0) || 0) * 17;
    const roll = seededRandom(seed);

    // Favor coins, occasional fuel.
    const wantsFuel = roll > 0.47 && roll < 0.52;
    const wantsCoins = roll > 0.35;

    if (wantsFuel) {
      const lane = seededRandom(seed + 3) * 2 - 1;
      const x = road.center + lane * road.width * 0.32;
      const y = terrain.getHeight(x, z) + 0.7;
      const mesh = this.obtainFuel();
      mesh.position.set(x, y, z);
      mesh.userData.baseY = y;
      mesh.userData.phase = seededRandom(seed + 5) * Math.PI * 2;
      mesh.userData.amount = 0.32 + seededRandom(seed + 6) * 0.28;
      this.activeFuel.push(mesh);
      return;
    }

    if (!wantsCoins) {
      return;
    }

    const count = seededRandom(seed + 8) > 0.75 ? 3 : seededRandom(seed + 9) > 0.55 ? 2 : 1;
    for (let i = 0; i < count; i += 1) {
      const lane = seededRandom(seed + 10 + i) * 2 - 1;
      const x = road.center + lane * road.width * 0.36;
      const y = terrain.getHeight(x, z) + 0.72;
      const mesh = this.obtainCoin();
      mesh.position.set(x, y, z + i * 2.2);
      mesh.userData.baseY = y;
      mesh.userData.phase = seededRandom(seed + 20 + i) * Math.PI * 2;
      mesh.userData.value = 1;
      this.activeCoins.push(mesh);
    }
  }

  obtainCoin() {
    const mesh = this.coinPool.pop() || new THREE.Mesh(this.coinGeo, this.coinMat);
    mesh.visible = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.rotation.set(0, 0, Math.PI / 2);
    if (!mesh.parent) this.group.add(mesh);
    return mesh;
  }

  obtainFuel() {
    const mesh = this.fuelPool.pop() || new THREE.Mesh(this.fuelGeo, this.fuelMat);
    mesh.visible = true;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (!mesh.parent) this.group.add(mesh);
    return mesh;
  }

  despawnCoin(mesh) {
    mesh.visible = false;
    this.coinPool.push(mesh);
  }

  despawnFuel(mesh) {
    mesh.visible = false;
    this.fuelPool.push(mesh);
  }
}

