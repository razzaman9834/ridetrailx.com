import * as THREE from 'three';
import { NoiseGenerator } from './noise.js';

const BIOME_NAMES = ['grasslands', 'desert', 'snow', 'mountains', 'highway'];
const ROUTE_PROFILES = ['random', 'hill-road', 'river-run', 'town-run', 'open-highway', 'mountain-pass', 'coastal-road'];
const BIOME_COLORS = {
  grasslands: new THREE.Color(0x73b561),
  desert: new THREE.Color(0xd8bf74),
  snow: new THREE.Color(0xe4eff8),
  mountains: new THREE.Color(0x72706a),
  highway: new THREE.Color(0x556067)
};
const BIOME_COLOR_LIST = BIOME_NAMES.map((name) => BIOME_COLORS[name]);
const ROAD_TINT = new THREE.Color(0x3a3c42); // deep rich highway asphalt
const RIVER_TINT = new THREE.Color(0x4b7ca5);
const TOWN_TINT = new THREE.Color(0x8c8d8b);
const SNOW_TINT = new THREE.Color(0xf4f7fb);

function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function normalizeWeights(weights) {
  const total = weights.reduce((sum, value) => sum + value, 0);
  return weights.map((value) => value / total);
}

function seededRandom(seed) {
  const value = Math.sin(seed * 127.1) * 43758.5453123;
  return value - Math.floor(value);
}

function createRoadQuaternion(tangent, normal) {
  const up = normal.clone().normalize();
  const forward = tangent.clone().projectOnPlane(up).normalize();
  const side = new THREE.Vector3().crossVectors(up, forward).normalize();
  const correctedForward = new THREE.Vector3().crossVectors(side, up).normalize();
  const matrix = new THREE.Matrix4().makeBasis(side, up, correctedForward);
  return new THREE.Quaternion().setFromRotationMatrix(matrix);
}

function orientAlongNormal(object, normal) {
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal.clone().normalize());
}

function setUprightOrientation(object, yaw = 0) {
  object.rotation.set(0, yaw, 0);
}

export class TerrainManager {
  constructor(sceneManager, quality = 'high', routeProfile = 'random') {
    this.sceneManager = sceneManager;
    this.group = new THREE.Group();
    this.group.name = 'terrainWorld';
    this.sceneManager.add(this.group);

    this.noise = new NoiseGenerator(17);
    this.chunkSize = 120;
    this.originZ = 0; // Floating origin offset
    this.routeProfile = routeProfile;
    this.activeChunks = new Map();
    this.chunkPool = [];
    this.chunkQueue = [];
    this.pendingChunkKeys = new Set();
    this.currentChunkBuild = null;
    this.currentNeededKeys = new Set();
    this.surfaceState = { wetness: 0, snow: 0 };
    this.propGeo = this.createPropGeometryCache();
    this.propMaterials = new Map();
    this.roadPreviews = new Map();
    this.roadPreviewGroup = new THREE.Group();
    this.roadPreviewGroup.name = 'roadPreviews';
    this.group.add(this.roadPreviewGroup);

    this.previewRoadMaterial = new THREE.MeshStandardMaterial({
      color: 0x2f3137,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    this.oceanTime = 0;
    this.oceanMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(0x0b3a57) },
        uShallow: { value: new THREE.Color(0x1b6f95) }
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float t = uTime;
          float waveA = sin(pos.x * 0.06 + t * 1.4) * 0.22;
          float waveB = sin(pos.z * 0.05 + t * 1.1) * 0.18;
          float waveC = sin((pos.x + pos.z) * 0.035 + t * 0.9) * 0.14;
          float shoreFade = smoothstep(0.02, 0.28, vUv.x);
          vWave = (waveA + waveB + waveC) * shoreFade;
          pos.y += vWave;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        varying vec2 vUv;
        varying float vWave;
        void main() {
          float depth = smoothstep(0.0, 1.0, vUv.x);
          vec3 col = mix(uShallow, uDeep, depth);
          float foam = smoothstep(0.14, 0.02, vUv.x) * (0.55 + vWave * 2.2);
          col = mix(col, vec3(0.78, 0.9, 1.0), foam * 0.65);
          float alpha = 0.82;
          gl_FragColor = vec4(col, alpha);
        }
      `
    });
    this.waterMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x2e6f9a,
      emissive: 0x092e42,
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.85,
      roughness: 0.02,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.waterLineMaterial = new THREE.MeshStandardMaterial({
      color: 0x7bc2ef,
      emissive: 0x204865,
      roughness: 0.4,
      metalness: 0.1
    });
    this.roadLineMaterial = new THREE.MeshStandardMaterial({
      color: 0xeeeeee,
      roughness: 0.9,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      side: THREE.DoubleSide
    });
    this.setQuality(quality);
  }

  getAvailableRouteProfiles() {
    return [...ROUTE_PROFILES];
  }

  setRouteProfile(routeProfile) {
    this.routeProfile = ROUTE_PROFILES.includes(routeProfile) ? routeProfile : 'random';
    this.clearChunks();
  }

  setQuality(quality) {
    this.quality = quality;
    this.enablePropShadows = quality === 'high';
    // Forward-biased streaming reduces road pop-in while keeping total chunks lower.
    this.config = quality === 'high'
      ? { resolution: 34, radiusX: 4, radiusBack: 3, radiusFront: 7, propDensity: 0.92 }
      : { resolution: 18, radiusX: 2, radiusBack: 2, radiusFront: 4, propDensity: 0.42 };
    this.chunkBuildVertexBudget = quality === 'high' ? 140 : 220;
    this.chunkBuildFrameBudgetMs = quality === 'high' ? 5.0 : 7.0;
    this.clearChunks();
  }

  clearChunks() {
    for (const [, chunk] of this.activeChunks) {
      this.recycleChunk(chunk);
    }
    this.activeChunks.clear();
    this.chunkQueue = [];
    this.pendingChunkKeys.clear();
    this.currentChunkBuild = null;
    for (const [, preview] of this.roadPreviews) {
      this.roadPreviewGroup.remove(preview);
      preview.geometry.dispose();
    }
    this.roadPreviews.clear();
  }

  shiftOrigin(zOffset) {
    const chunkShiftZ = Math.round(zOffset / this.chunkSize);
    const actualShift = chunkShiftZ * this.chunkSize;
    this.originZ += actualShift;

    const nextChunks = new Map();
    for (const [key, chunk] of this.activeChunks) {
      const [cx, cz] = key.split(',').map(Number);
      const nextKey = `${cx},${cz - chunkShiftZ}`;
      
      if (chunk.mesh) chunk.mesh.position.z -= actualShift;
      if (chunk.water) chunk.water.position.z -= actualShift;
      if (chunk.ocean) chunk.ocean.position.z -= actualShift;
      if (chunk.markings) chunk.markings.position.z -= actualShift;
      
      for (const prop of chunk.props) {
        prop.position.z -= actualShift;
      }
      
      nextChunks.set(nextKey, chunk);
    }
    this.activeChunks = nextChunks;

    for (const [, preview] of this.roadPreviews) {
      preview.position.z -= actualShift;
    }

    // Shift builder if active
    if (this.currentChunkBuild) {
      this.currentChunkBuild.chunkZ -= chunkShiftZ;
      this.currentChunkBuild.key = `${this.currentChunkBuild.chunkX},${this.currentChunkBuild.chunkZ}`;
    }

    // Clear queue as it's easier than remapping
    this.chunkQueue = [];
    this.pendingChunkKeys.clear();
  }

  getRoutePreset(z) {
    if (this.routeProfile !== 'random') {
      return this.routeProfile;
    }

    const oz = z + this.originZ;
    const macro = this.noise.fractal1D(oz * 0.00021 + 51.7, 4, 0.57, 2.05);
    if (macro < -0.55) return 'mountain-pass';
    if (macro < -0.22) return 'hill-road';
    if (macro < 0.05) return 'river-run';
    if (macro < 0.36) return 'town-run';
    if (macro < 0.62) return 'open-highway';
    return 'coastal-road';
  }

  getPassInfo(z) {
    const oz = z + this.originZ;
    const mountainSide = this.noise.fractal1D(oz * 0.00042 + 92.1, 3, 0.6, 2.1) > 0 ? 1 : -1;
    const altitude = this.noise.fractal1D(oz * 0.0011 + 7.3, 4, 0.58, 2.1) * 18 + 26;
    return { mountainSide, altitude };
  }

  getCoastalInfo(z) {
    const oz = z + this.originZ;
    const oceanSide = this.noise.fractal1D(oz * 0.00044 - 12.8, 3, 0.6, 2.2) > 0 ? 1 : -1;
    const seaLevel = this.noise.fractal1D(oz * 0.0012 + 1.7, 4, 0.56, 2.1) * 1.2 - 3.2;
    return { oceanSide, seaLevel };
  }

  getRoadInfo(z) {
    const preset = this.getRoutePreset(z);
    const oz = z + this.originZ;
    const baseCenter = this.noise.ribbon(oz, 0.0042, 0.0013, 42);
    const curveStrength =
      preset === 'mountain-pass' ? 36 :
      preset === 'hill-road' ? 28 :
      preset === 'coastal-road' ? 18 :
      14;
    const routeWave = this.noise.ribbon(oz + 120, 0.0023, 0.0007, curveStrength);
    const center = baseCenter + routeWave * (preset === 'town-run' ? 0.45 : preset === 'mountain-pass' ? 0.3 : 0.25);
    const derivative = (
      this.noise.ribbon(oz + 2, 0.0042, 0.0013, 42) -
      this.noise.ribbon(oz - 2, 0.0042, 0.0013, 42)
    ) / 4;
    const curveDerivative = (
      this.noise.ribbon(oz + 122, 0.0023, 0.0007, curveStrength) -
      this.noise.ribbon(oz + 118, 0.0023, 0.0007, curveStrength)
    ) / 4;
    const tangent = new THREE.Vector3(derivative + curveDerivative * 0.35, 0, 1).normalize();
    const townFactor = this.getTownFactor(z);
    const widthMap = {
      'hill-road': 7.8,
      'river-run': 9.2,
      'town-run': 10.6 + townFactor * 2.4,
      'open-highway': 12.6,
      'mountain-pass': 7.2,
      'coastal-road': 9.6
    };
    const width = widthMap[preset] || 9.5;
    return {
      center,
      tangent,
      width,
      preset,
      townFactor
    };
  }

  getRiverInfo(z) {
    const preset = this.getRoutePreset(z);
    const road = this.getRoadInfo(z);
    if (preset === 'coastal-road') {
      return { active: false, center: road.center, width: 0, waterLevel: 0, side: 1 };
    }
    const riverActivity =
      preset === 'river-run' ? 1 :
      preset === 'hill-road' ? 0.58 :
      preset === 'town-run' ? 0.4 :
      preset === 'open-highway' ? 0.22 :
      0.45;
    const oz = z + this.originZ;
    const local = THREE.MathUtils.clamp(this.noise.fractal1D(oz * 0.00055 - 8.7, 4, 0.58, 2.1) * 0.7 + 0.6, 0, 1);
    const active = riverActivity * local > 0.28;
    const side = this.noise.fractal1D(oz * 0.00037 + 22.4, 3, 0.6, 2.2) > 0 ? 1 : -1;
    const offset = road.width + 12 + riverActivity * 10 + Math.abs(this.noise.ribbon(oz - 90, 0.0021, 0.0009, 9));
    const center = road.center + side * offset;
    const width = 8 + riverActivity * 6 + Math.abs(this.noise.fractal1D(oz * 0.0018 + 73, 3, 0.5, 2.1)) * 3;
    const waterLevel = this.noise.fractal1D(oz * 0.0014 + 9.1, 4, 0.55, 2.15) * 2.8 - 2.4;
    return { active, center, width, waterLevel, side };
  }

  getTownFactor(z) {
    const oz = z + this.originZ;
    const preset = this.getRoutePreset(z);
    const districtWave = this.noise.fractal1D(oz * 0.00065 + 200, 4, 0.58, 2.05) * 0.5 + 0.5;
    if (preset === 'town-run') {
      return smoothstep(0.22, 0.72, districtWave);
    }
    if (preset === 'open-highway') {
      return smoothstep(0.7, 0.94, districtWave) * 0.72;
    }
    return smoothstep(0.82, 0.98, districtWave) * 0.5;
  }

  getBiomeWeights(x, z) {
    const preset = this.getRoutePreset(z);
    const oz = z + this.originZ;
    // Multi-layer climate estimation
    const climateBase = this.noise.fractal2D(x * 0.0004, oz * 0.0004, 3, 0.5, 2.0);
    const climateDetail = this.noise.fractal2D(x * 0.0012, oz * 0.0012, 2, 0.4, 2.1);
    const climate = climateBase * 0.8 + climateDetail * 0.2;

    const moistureBase = this.noise.fractal2D(x * 0.0006 + 24, oz * 0.0006 - 11, 3, 0.5, 2.0);
    const moisture = moistureBase;

    const rugged = Math.abs(this.noise.fractal2D(x * 0.001 - 37, oz * 0.001 + 79, 3, 0.45, 2.2));

    // Smoothstep the noise outputs to prevent harsh lines between biomes
    const sClimate = smoothstep(-1, 1, climate) * 2 - 1;
    const sMoisture = smoothstep(-1, 1, moisture) * 2 - 1;

    const grass = Math.max(0.05, 1.0 - Math.abs(sClimate) - Math.max(0, -sMoisture * 0.5));
    const desert = Math.max(0.05, sClimate * 0.8 - sMoisture * 0.6 + 0.3);
    const snow = Math.max(0.05, -sClimate * 0.8 + sMoisture * 0.3 + 0.3);
    const mountains = Math.max(0.08, rugged * 1.5 + Math.max(0, -sClimate) * 0.2);
    const highway = Math.max(0.05, this.noise.fractal1D(oz * 0.00042 - 12, 3, 0.5, 2.1) * 0.6 + 0.4);

    const biases = {
      'hill-road': [0.9, 0.1, 0.1, 1.8, 0.2],
      'river-run': [1.3, 0.2, 0.1, 0.8, 0.3],
      'town-run': [0.9, 0.1, 0.1, 0.4, 1.6],
      'open-highway': [0.8, 0.2, 0.05, 0.3, 1.9],
      'mountain-pass': [0.4, 0.1, 0.5, 2.5, 0.2],
      'coastal-road': [1.0, 0.4, 0.0, 0.5, 0.4]
    };
    const bias = biases[preset] || [1, 1, 1, 1, 1];

    // Smooth out exact zero values to ensure a continuous blend
    return normalizeWeights([
      grass * bias[0] + 0.01,
      desert * bias[1] + 0.01,
      snow * bias[2] + 0.01,
      mountains * bias[3] + 0.01,
      highway * bias[4] + 0.01
    ]);
  }

  getDominantBiome(x, z) {
    const weights = this.getBiomeWeights(x, z);
    let best = 0;
    for (let i = 1; i < weights.length; i += 1) {
      if (weights[i] > weights[best]) {
        best = i;
      }
    }
    return BIOME_NAMES[best];
  }

  getHeight(x, z) {
    const preset = this.getRoutePreset(z);
    const weights = this.getBiomeWeights(x, z);
    const road = this.getRoadInfo(z);
    const river = this.getRiverInfo(z);
    const townFactor = this.getTownFactor(z);
    const oz = z + this.originZ;
    const roadDistance = Math.abs(x - road.center);

    // Realistic Multi-Layer Noise
    // Low frequency for macro elevation changes
    const macro = this.noise.fractal2D(x * 0.001, oz * 0.001, 2, 0.5, 2.0);
    // Mid frequency for hills
    const gentle = this.noise.fractal2D(x * 0.0025, oz * 0.0025, 3, 0.45, 2.1);
    // Low-amplitude details
    const detail = this.noise.fractal2D(x * 0.008, oz * 0.008, 2, 0.4, 2.2);
    
    // Biome Specifics
    const desertDunes = Math.abs(this.noise.fractal2D(x * 0.005 + 120, oz * 0.005 - 30, 2, 0.6, 2.0));
    const snowRoll = this.noise.fractal2D(x * 0.003 - 10, oz * 0.003 + 70, 3, 0.5, 2.1);
    
    // Smooth erosion-like mountains
    let rawMountain = Math.abs(this.noise.fractal2D(x * 0.004, oz * 0.004, 4, 0.45, 2.1));
    rawMountain = 1.0 - rawMountain; // Ridged multifractal style
    const mountainRidge = Math.pow(rawMountain, 2.2) * 2.0 - 0.5;

    const hillRise = Math.abs(this.noise.fractal1D(oz * 0.0008 + 18, 3, 0.5, 2.0)) * (
      preset === 'mountain-pass' ? 35 :
      preset === 'hill-road' ? 22 :
      8
    );

    const heights = [
      gentle * 8 + macro * 12 + detail * 1.5, // Grasslands: rolling hills
      desertDunes * 7 + gentle * 4 + macro * 5, // Desert: dunes, smoother
      snowRoll * 9 + gentle * 6 + macro * 15 + 4, // Snow: elevated, thick banks
      THREE.MathUtils.clamp(mountainRidge * 45 + macro * 25 + hillRise, -10, 85), // Mountains: clamped scale with erosion profile
      gentle * 2.5 + detail * 0.8 // Highway: flat
    ];

    let baseHeight = 0;
    for (let i = 0; i < heights.length; i += 1) {
      baseHeight += heights[i] * weights[i];
    }

    // Mountain pass cliff processing
    if (preset === 'mountain-pass') {
      const pass = this.getPassInfo(z);
      const signed = (x - road.center) * pass.mountainSide;
      const shoulder = road.width * 1.25;
      const dist = Math.max(0, Math.abs(signed) - shoulder);
      
      // Softer cliff gradient
      const cliff = smoothstep(0, 75, dist);
      const wall = 60 * cliff;
      const valley = 50 * cliff;
      baseHeight += signed > 0 ? wall : -valley;
      
      // Clamp extreme peaks/valleys on pass
      baseHeight = THREE.MathUtils.clamp(baseHeight, pass.altitude - 60, pass.altitude + 70);

      // Smooth interpolation into pass altitude near the road
      const roadInfluence = 1 - smoothstep(shoulder * 0.8, shoulder * 3.5, roadDistance);
      baseHeight = THREE.MathUtils.lerp(baseHeight, pass.altitude, roadInfluence);
    }

    if (preset === 'coastal-road') {
      const coast = this.getCoastalInfo(z);
      const signed = (x - road.center) * coast.oceanSide;
      const shoreStart = road.width * 1.1;
      const shoreDist = Math.max(0, signed - shoreStart);
      const oceanBlend = smoothstep(1.5, 55, shoreDist);
      const seabed = coast.seaLevel - 1.2 - shoreDist * 0.02;
      baseHeight = THREE.MathUtils.lerp(baseHeight, seabed, oceanBlend);

      const landSigned = -(x - road.center) * coast.oceanSide;
      const landDist = Math.max(0, landSigned - shoreStart);
      const landBlend = smoothstep(0, 35, landDist);
      baseHeight = THREE.MathUtils.lerp(
        baseHeight,
        baseHeight * (1 - landBlend) + (coast.seaLevel + 3.2 + gentle * 2.5) * landBlend,
        0.55
      );
    }

    if (townFactor > 0.35) {
      const townDistance = smoothstep(road.width * 1.2, road.width * 8.0, roadDistance);
      baseHeight = THREE.MathUtils.lerp(baseHeight, gentle * 2 + 1.0, townFactor * 0.45 * townDistance);
    }

    if (river.active) {
      const riverDistance = Math.abs(x - river.center);
      const riverInfluence = 1 - smoothstep(river.width * 0.35, river.width * 1.6, riverDistance);
      const riverBed = river.waterLevel - 1.8 + detail * 0.2;
      baseHeight = THREE.MathUtils.lerp(baseHeight, riverBed, riverInfluence);
    }

    // Road leveling
    const hillRoadElevation = preset === 'hill-road' || preset === 'mountain-pass'
      ? this.noise.fractal1D(oz * 0.001 + 2.2, 3, 0.5, 2.0) * 12 + (preset === 'mountain-pass' ? 22 : 8)
      : this.noise.fractal1D(oz * 0.002 + 2.2, 3, 0.5, 2.0) * 3.0;
      
    const roadBase = hillRoadElevation;
    // Widened smoothing zone for roads so they don't look like they are carving harsh trenches
    const roadInfluence = 1 - smoothstep(road.width * 0.85, road.width * 3.4, roadDistance);
    const roadCrown = THREE.MathUtils.clamp(1 - roadDistance / Math.max(road.width, 1), -1, 1) * 0.15;
    
    // Critical: Apply 100% interpolation when roadInfluence is 1.0 to prevent macro terrain noise from making the road bumpy.
    return THREE.MathUtils.lerp(baseHeight, roadBase + roadCrown, roadInfluence);
  }

  getSurfaceSample(x, z) {
    const height = this.getHeight(x, z);
    // Increased delta step to generate smoother, less faceted normals
    const step = 2.5; 
    const dx = this.getHeight(x + step, z) - this.getHeight(x - step, z);
    const dz = this.getHeight(x, z + step) - this.getHeight(x, z - step);
    const normal = new THREE.Vector3(-dx, step * 2.0, -dz).normalize();
    const road = this.getRoadInfo(z);
    const river = this.getRiverInfo(z);
    const biome = this.getDominantBiome(x, z);
    const routePreset = this.getRoutePreset(z);
    const townFactor = this.getTownFactor(z);
    const roadDistance = Math.abs(x - road.center);
    return {
      height,
      normal,
      biome,
      road,
      river,
      routePreset,
      townFactor,
      roadDistance,
      isOnRoad: roadDistance <= road.width * 1.1
    };
  }

  getRoadSnap(z, laneOffset = 0) {
    const road = this.getRoadInfo(z);
    const x = road.center + laneOffset;
    const sample = this.getSurfaceSample(x, z);
    return {
      x,
      z,
      height: sample.height,
      normal: sample.normal,
      tangent: road.tangent,
      preset: road.preset
    };
  }

  update(playerPosition) {
    const centerChunkX = Math.floor(playerPosition.x / this.chunkSize);
    const centerChunkZ = Math.floor(playerPosition.z / this.chunkSize);
    const needed = new Set();

    const radiusX = this.config.radiusX ?? this.config.radius ?? 3;
    const radiusBack = this.config.radiusBack ?? this.config.radius ?? 3;
    const radiusFront = this.config.radiusFront ?? this.config.radius ?? 3;

    for (let z = centerChunkZ - radiusBack; z <= centerChunkZ + radiusFront; z += 1) {
      for (let x = centerChunkX - radiusX; x <= centerChunkX + radiusX; x += 1) {
        const key = `${x},${z}`;
        needed.add(key);
        if (!this.activeChunks.has(key) && !this.pendingChunkKeys.has(key)) {
          this.pendingChunkKeys.add(key);
          const dz = z - centerChunkZ;
          const dx = Math.abs(x - centerChunkX);
          const priority = (dz >= 0 ? dz * 1.0 : 40 + (-dz) * 4.0) + dx * 0.7;
          this.chunkQueue.push({
            key,
            x,
            z,
            priority
          });
        }
      }
    }

    this.chunkQueue = this.chunkQueue
      .filter((entry) => needed.has(entry.key))
      .sort((a, b) => a.priority - b.priority);
    this.pendingChunkKeys = new Set(this.chunkQueue.map((entry) => entry.key));
    this.currentNeededKeys = needed;

    for (const [key, chunk] of this.activeChunks) {
      if (!needed.has(key)) {
        this.removeRoadPreview(key);
        this.recycleChunk(chunk);
        this.activeChunks.delete(key);
      }
    }

    const initialBudget = this.activeChunks.size === 0 ? 8 : 0;
    if (initialBudget > 0) {
      this.processInitialChunkQueue(initialBudget);
    } else {
      this.processChunkQueueIncremental();
    }
    this.processSurfaceUpdates(this.quality === 'high' ? 2 : 3);
  }

  processInitialChunkQueue(limit) {
    for (let i = 0; i < limit && this.chunkQueue.length > 0; i += 1) {
      const next = this.chunkQueue.shift();
      this.pendingChunkKeys.delete(next.key);
      if (this.activeChunks.has(next.key)) {
        continue;
      }

      const chunk = this.obtainChunk();
      this.populateChunk(chunk, next.x, next.z);
      this.activeChunks.set(next.key, chunk);
    }
  }

  processChunkQueueIncremental() {
    const startedAt = performance.now();

    while (performance.now() - startedAt < this.chunkBuildFrameBudgetMs) {
      if (this.currentChunkBuild && !this.currentNeededKeys.has(this.currentChunkBuild.key)) {
        this.removeRoadPreview(this.currentChunkBuild.key);
        this.recycleChunk(this.currentChunkBuild.chunk);
        this.activeChunks.delete(this.currentChunkBuild.key);
        this.currentChunkBuild = null;
      }

      if (!this.currentChunkBuild) {
        const next = this.chunkQueue.shift();
        if (!next) {
          break;
        }
        this.pendingChunkKeys.delete(next.key);
        if (this.activeChunks.has(next.key)) {
          continue;
        }

        const chunk = this.obtainChunk();
        chunk.group.visible = false;
        this.activeChunks.set(next.key, chunk);
        this.ensureRoadPreview(next.key, next.x, next.z);
        this.currentChunkBuild = this.createChunkBuildJob(chunk, next.x, next.z, next.key);
      }

      const finished = this.stepChunkBuild(this.currentChunkBuild);
      if (!finished) {
        break;
      }
      this.currentChunkBuild = null;
    }
  }

  createChunkBuildJob(chunk, chunkX, chunkZ, key) {
    const resolution = this.config.resolution;
    const geometry = new THREE.PlaneGeometry(this.chunkSize, this.chunkSize, resolution, resolution);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;

    return {
      chunk,
      key,
      chunkX,
      chunkZ,
      keySeed: chunkX * 92821 + chunkZ * 68917,
      geometry,
      position,
      colorArray: new Float32Array(position.count * 3),
      baseColors: new Float32Array(position.count * 3),
      color: new THREE.Color(),
      vertexIndex: 0,
      phase: 'terrain'
    };
  }

  stepChunkBuild(job) {
    if (job.phase === 'terrain') {
      const limit = Math.min(job.position.count, job.vertexIndex + this.chunkBuildVertexBudget);
      for (let i = job.vertexIndex; i < limit; i += 1) {
        const localX = job.position.getX(i);
        const localZ = job.position.getZ(i);
        const worldX = localX + job.chunkX * this.chunkSize;
        const worldZ = localZ + job.chunkZ * this.chunkSize;
        const sample = this.getSurfaceSample(worldX, worldZ);
        job.position.setY(i, sample.height);

        const weights = this.getBiomeWeights(worldX, worldZ);
        job.color.setRGB(0, 0, 0);
        for (let index = 0; index < BIOME_COLOR_LIST.length; index += 1) {
          const biomeColor = BIOME_COLOR_LIST[index];
          job.color.r += biomeColor.r * weights[index];
          job.color.g += biomeColor.g * weights[index];
          job.color.b += biomeColor.b * weights[index];
        }

        const roadBlend = 1 - smoothstep(sample.road.width * 0.92, sample.road.width * 1.02, sample.roadDistance);
        if (roadBlend > 0) {
          job.color.lerp(ROAD_TINT, roadBlend); // Full lerp to 1.0 to ensure no grass bleeds through
        }

        if (sample.river.active) {
          const riverDistance = Math.abs(worldX - sample.river.center);
          const riverBlend = 1 - smoothstep(sample.river.width * 0.4, sample.river.width * 1.25, riverDistance);
          if (riverBlend > 0) {
            job.color.lerp(RIVER_TINT, riverBlend * 0.72);
          }
        }

        if (sample.townFactor > 0.4 && sample.roadDistance > sample.road.width * 1.3) {
          job.color.lerp(TOWN_TINT, sample.townFactor * 0.12);
        }

        const vegetation = this.noise.fractal2D(worldX * 0.016, worldZ * 0.016, 2, 0.5, 2);
        job.color.offsetHSL(0, 0, vegetation * 0.03);

        job.baseColors[i * 3] = job.color.r;
        job.baseColors[i * 3 + 1] = job.color.g;
        job.baseColors[i * 3 + 2] = job.color.b;
      }

      job.vertexIndex = limit;
      if (job.vertexIndex < job.position.count) {
        return false;
      }

      job.geometry.computeVertexNormals();
      job.geometry.setAttribute('color', new THREE.BufferAttribute(job.colorArray, 3));

      const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.96,
        metalness: 0.03,
        dithering: true
      });
      const mesh = new THREE.Mesh(job.geometry, material);
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      mesh.position.set(job.chunkX * this.chunkSize, 0, job.chunkZ * this.chunkSize);
      mesh.userData.baseColors = job.baseColors;
      this.applySurfaceToMesh(mesh, this.surfaceState);

      if (job.chunk.mesh) {
        job.chunk.group.remove(job.chunk.mesh);
        job.chunk.mesh.geometry.dispose();
        job.chunk.mesh.material.dispose();
      }
      job.chunk.mesh = mesh;
      job.chunk.group.add(mesh);
      job.chunk.needsSurfaceUpdate = false;
      job.phase = 'water';
      return false;
    }

    if (job.phase === 'water') {
      if (job.chunk.water) {
        job.chunk.group.remove(job.chunk.water);
        job.chunk.water.geometry.dispose();
      }
      job.chunk.water = this.createRiverMesh(job.chunkX, job.chunkZ);
      if (job.chunk.water) {
        job.chunk.group.add(job.chunk.water);
      }

      if (job.chunk.ocean) {
        job.chunk.group.remove(job.chunk.ocean);
        job.chunk.ocean.geometry.dispose();
      }
      job.chunk.ocean = this.createOceanMesh(job.chunkX, job.chunkZ);
      if (job.chunk.ocean) {
        job.chunk.group.add(job.chunk.ocean);
      }
      
      if (job.chunk.markings) {
        job.chunk.group.remove(job.chunk.markings);
        job.chunk.markings.geometry.dispose();
      }
      job.chunk.markings = this.createRoadMarkings(job.chunkX, job.chunkZ);
      if (job.chunk.markings) {
        job.chunk.group.add(job.chunk.markings);
      }

      job.phase = 'props';
      return false;
    }

    for (const prop of job.chunk.props) {
      job.chunk.group.remove(prop);
    }
    job.chunk.props = this.createChunkProps(job.chunkX, job.chunkZ, job.keySeed);
    job.chunk.props.forEach((prop) => job.chunk.group.add(prop));
    job.chunk.group.visible = true;
    this.removeRoadPreview(job.key);
    return true;
  }

  updateTime(dt) {
    this.oceanTime += dt;
    this.oceanMaterial.uniforms.uTime.value = this.oceanTime;
  }

  ensureRoadPreview(key, chunkX, chunkZ) {
    if (this.roadPreviews.has(key)) {
      return;
    }
    const preview = this.createRoadPreviewMesh(chunkX, chunkZ);
    if (!preview) {
      return;
    }
    this.roadPreviews.set(key, preview);
    this.roadPreviewGroup.add(preview);
  }

  removeRoadPreview(key) {
    const preview = this.roadPreviews.get(key);
    if (!preview) {
      return;
    }
    this.roadPreviewGroup.remove(preview);
    preview.geometry.dispose();
    this.roadPreviews.delete(key);
  }

  createRoadPreviewMesh(chunkX, chunkZ) {
    const startZ = chunkZ * this.chunkSize - this.chunkSize * 0.5;
    const endZ = startZ + this.chunkSize;
    const segments = this.quality === 'high' ? 22 : 12;
    const positions = [];
    const indices = [];
    let activeRows = 0;

    for (let i = 0; i <= segments; i += 1) {
      const z = THREE.MathUtils.lerp(startZ, endZ, i / segments);
      const road = this.getRoadInfo(z);
      const half = road.width * 1.02;
      const y = this.getHeight(road.center, z) + 0.07;
      const left = road.center - half;
      const right = road.center + half;
      positions.push(left, y, z, right, y, z);
      if (activeRows > 0) {
        const row = activeRows - 1;
        const a = row * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
      activeRows += 1;
    }

    if (activeRows < 2) {
      return null;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    const normals = new Float32Array(positions.length);
    for (let j = 0; j < normals.length; j += 3) {
      normals[j] = 0; normals[j + 1] = 1; normals[j + 2] = 0;
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));

    const mesh = new THREE.Mesh(geometry, this.previewRoadMaterial);
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    return mesh;
  }

  createOceanMesh(chunkX, chunkZ) {
    const startZ = chunkZ * this.chunkSize - this.chunkSize * 0.5;
    const endZ = startZ + this.chunkSize;
    const midZ = startZ + this.chunkSize * 0.5;
    const preset = this.getRoutePreset(midZ);
    if (preset !== 'coastal-road') {
      return null;
    }

    const segments = this.quality === 'high' ? 22 : 12;
    const positions = [];
    const uvs = [];
    const indices = [];
    let activeRows = 0;

    for (let i = 0; i <= segments; i += 1) {
      const z = THREE.MathUtils.lerp(startZ, endZ, i / segments);
      const coast = this.getCoastalInfo(z);
      const road = this.getRoadInfo(z);
      const shoreX = road.center + coast.oceanSide * (road.width * 1.02 + 6.5);
      const farX = coast.oceanSide > 0
        ? chunkX * this.chunkSize + this.chunkSize * 0.5 + 90
        : chunkX * this.chunkSize - this.chunkSize * 0.5 - 90;

      if ((farX - shoreX) * coast.oceanSide <= 12) {
        continue;
      }

      const y = coast.seaLevel + 0.14;
      positions.push(shoreX, y, z, farX, y, z);
      uvs.push(0, i / segments, 1, i / segments);

      if (activeRows > 0) {
        const row = activeRows - 1;
        const a = row * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
      activeRows += 1;
    }

    if (activeRows < 2) {
      return null;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    const normals = new Float32Array(positions.length);
    for (let j = 0; j < normals.length; j += 3) {
      normals[j] = 0; normals[j + 1] = 1; normals[j + 2] = 0;
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));

    const ocean = new THREE.Mesh(geometry, this.oceanMaterial);
    ocean.frustumCulled = true;
    ocean.receiveShadow = false;
    return ocean;
  }

  processSurfaceUpdates(limit) {
    if (limit <= 0) {
      return;
    }

    let processed = 0;
    for (const [, chunk] of this.activeChunks) {
      if (!chunk.needsSurfaceUpdate || !chunk.mesh) {
        continue;
      }
      this.applySurfaceToMesh(chunk.mesh, this.surfaceState);
      chunk.needsSurfaceUpdate = false;
      processed += 1;
      if (processed >= limit) {
        break;
      }
    }
  }

  obtainChunk() {
    if (this.chunkPool.length > 0) {
      const chunk = this.chunkPool.pop();
      chunk.group.visible = true;
      return chunk;
    }

    const group = new THREE.Group();
    group.frustumCulled = true;
    this.group.add(group);
    return { group, mesh: null, water: null, ocean: null, markings: null, props: [], needsSurfaceUpdate: false };
  }

  recycleChunk(chunk) {
    if (chunk.mesh) {
      chunk.group.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh.material.dispose();
    }
    if (chunk.water) {
      chunk.group.remove(chunk.water);
      chunk.water.geometry.dispose();
    }
    if (chunk.ocean) {
      chunk.group.remove(chunk.ocean);
      chunk.ocean.geometry.dispose();
    }
    if (chunk.markings) {
      chunk.group.remove(chunk.markings);
      chunk.markings.geometry.dispose();
    }
    chunk.mesh = null;
    chunk.water = null;
    chunk.ocean = null;
    chunk.markings = null;
    chunk.needsSurfaceUpdate = false;
    for (const prop of chunk.props) {
      chunk.group.remove(prop);
    }
    chunk.props = [];
    chunk.group.visible = false;
    this.chunkPool.push(chunk);
  }

  populateChunk(chunk, chunkX, chunkZ) {
    const keySeed = chunkX * 92821 + chunkZ * 68917;
    const resolution = this.config.resolution;
    const geometry = new THREE.PlaneGeometry(this.chunkSize, this.chunkSize, resolution, resolution);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const colorArray = new Float32Array(position.count * 3);
    const baseColors = new Float32Array(position.count * 3);
    const color = new THREE.Color();

    for (let i = 0; i < position.count; i += 1) {
      const localX = position.getX(i);
      const localZ = position.getZ(i);
      const worldX = localX + chunkX * this.chunkSize;
      const worldZ = localZ + chunkZ * this.chunkSize;
      const sample = this.getSurfaceSample(worldX, worldZ);
      position.setY(i, sample.height);

      const weights = this.getBiomeWeights(worldX, worldZ);
      color.setRGB(0, 0, 0);
      for (let index = 0; index < BIOME_COLOR_LIST.length; index += 1) {
        const biomeColor = BIOME_COLOR_LIST[index];
        color.r += biomeColor.r * weights[index];
        color.g += biomeColor.g * weights[index];
        color.b += biomeColor.b * weights[index];
      }

      const roadBlend = 1 - smoothstep(sample.road.width * 0.92, sample.road.width * 1.02, sample.roadDistance);
      if (roadBlend > 0) {
        color.lerp(ROAD_TINT, roadBlend);
      }

      if (sample.river.active) {
        const riverDistance = Math.abs(worldX - sample.river.center);
        const riverBlend = 1 - smoothstep(sample.river.width * 0.4, sample.river.width * 1.25, riverDistance);
        if (riverBlend > 0) {
          color.lerp(RIVER_TINT, riverBlend * 0.72);
        }
      }

      if (sample.townFactor > 0.4 && sample.roadDistance > sample.road.width * 1.3) {
        color.lerp(TOWN_TINT, sample.townFactor * 0.12);
      }

      const vegetation = this.noise.fractal2D(worldX * 0.016, worldZ * 0.016, 2, 0.5, 2);
      color.offsetHSL(0, 0, vegetation * 0.03);

      baseColors[i * 3] = color.r;
      baseColors[i * 3 + 1] = color.g;
      baseColors[i * 3 + 2] = color.b;
    }

    geometry.computeVertexNormals();
    geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.03
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.position.set(chunkX * this.chunkSize, 0, chunkZ * this.chunkSize);
    mesh.userData.baseColors = baseColors;
    this.applySurfaceToMesh(mesh, this.surfaceState);

    if (chunk.mesh) {
      chunk.group.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh.material.dispose();
    }
    chunk.mesh = mesh;
    chunk.group.add(mesh);
    chunk.needsSurfaceUpdate = false;

    if (chunk.water) {
      chunk.group.remove(chunk.water);
      chunk.water.geometry.dispose();
    }
    chunk.water = this.createRiverMesh(chunkX, chunkZ);
    if (chunk.water) {
      chunk.group.add(chunk.water);
    }

    if (chunk.ocean) {
      chunk.group.remove(chunk.ocean);
      chunk.ocean.geometry.dispose();
    }
    chunk.ocean = this.createOceanMesh(chunkX, chunkZ);
    if (chunk.ocean) {
      chunk.group.add(chunk.ocean);
    }

    if (chunk.markings) {
      chunk.group.remove(chunk.markings);
      chunk.markings.geometry.dispose();
    }
    chunk.markings = this.createRoadMarkings(chunkX, chunkZ);
    if (chunk.markings) {
      chunk.group.add(chunk.markings);
    }

    for (const prop of chunk.props) {
      chunk.group.remove(prop);
    }
    chunk.props = this.createChunkProps(chunkX, chunkZ, keySeed);
    chunk.props.forEach((prop) => chunk.group.add(prop));
  }

  createRiverMesh(chunkX, chunkZ) {
    const startZ = chunkZ * this.chunkSize - this.chunkSize * 0.5;
    const endZ = startZ + this.chunkSize;
    const testRiver = this.getRiverInfo(startZ + this.chunkSize * 0.5);
    if (!testRiver.active) {
      return null;
    }

    const segments = this.quality === 'high' ? 18 : 10;
    const positions = [];
    const indices = [];
    let activeRows = 0;

    for (let i = 0; i <= segments; i += 1) {
      const z = THREE.MathUtils.lerp(startZ, endZ, i / segments);
      const river = this.getRiverInfo(z);
      if (!river.active) {
        continue;
      }
      const left = river.center - river.width * 0.45;
      const right = river.center + river.width * 0.45;
      const waterY = river.waterLevel + 0.16;
      positions.push(left, waterY, z, right, waterY, z);
      if (activeRows > 0) {
        const row = activeRows - 1;
        const a = row * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
      activeRows += 1;
    }

    if (activeRows < 2) {
      return null;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    
    // Explicitly set normals pointing exactly up to fix lighting seams on chunk boundaries ("river divides")
    const normals = new Float32Array(positions.length);
    for (let j = 0; j < normals.length; j += 3) {
      normals[j] = 0; normals[j + 1] = 1; normals[j + 2] = 0;
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));

    const river = new THREE.Mesh(geometry, this.waterMaterial);
    river.receiveShadow = true;

    // Removed the blue centerline water mesh to prevent "divided" look
    return river;
  }

  createRoadMarkings(chunkX, chunkZ) {
    const startZ = chunkZ * this.chunkSize - this.chunkSize * 0.5;
    const endZ = startZ + this.chunkSize;
    const positions = [];
    const normals = [];
    const addQuad = (x, y, z, tangent, normal, width, length) => {
      const right = new THREE.Vector3().crossVectors(tangent, normal).normalize();
      const wVec = right.multiplyScalar(width);
      const lVec = tangent.clone().multiplyScalar(length);

      const p1 = new THREE.Vector3(x, y, z).add(wVec).sub(lVec);
      const p2 = new THREE.Vector3(x, y, z).sub(wVec).sub(lVec);
      const p3 = new THREE.Vector3(x, y, z).add(wVec).add(lVec);
      const p4 = new THREE.Vector3(x, y, z).sub(wVec).add(lVec);

      // Corrected CCW winding order to face upwards
      positions.push(
        p1.x, p1.y, p1.z, p3.x, p3.y, p3.z, p2.x, p2.y, p2.z,
        p2.x, p2.y, p2.z, p3.x, p3.y, p3.z, p4.x, p4.y, p4.z
      );
      for (let i = 0; i < 6; i++) {
        normals.push(normal.x, normal.y, normal.z);
      }
    };

    for (let z = startZ - 4; z <= endZ + 4; z += 2) {
      const road = this.getRoadInfo(z);
      if (road.townFactor > 0.72) continue; // no markings inside heavy town intersections

      const x = road.center;
      const sample = this.getSurfaceSample(x, z);
      const y = sample.height + 0.07;

      // Center Dash (render strips based on z position modulus)
      // Math.abs(z % 10) < 5 creates 5 unit dashes and 5 unit gaps
      if (Math.abs(z % 10) < 5) {
        addQuad(x, y, z, road.tangent, sample.normal, 0.12, 1.05);
      }

      // Edge solids
      const edgeDist = road.width * 0.95;
      const rSnap = this.getSurfaceSample(x + edgeDist, z);
      const lSnap = this.getSurfaceSample(x - edgeDist, z);
      
      addQuad(x + edgeDist, rSnap.height + 0.07, z, road.tangent, rSnap.normal, 0.08, 1.05);
      addQuad(x - edgeDist, lSnap.height + 0.07, z, road.tangent, lSnap.normal, 0.08, 1.05);
    }

    if (positions.length === 0) return null;

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));

    const mesh = new THREE.Mesh(geom, this.roadLineMaterial);
    mesh.receiveShadow = true;
    return mesh;
  }

  applySurfaceToMesh(mesh, surfaceState) {
    const baseColors = mesh.userData.baseColors;
    const colors = mesh.geometry.attributes.color.array;
    const wetMultiplier = 1 - surfaceState.wetness * 0.18;
    const snowBlend = surfaceState.snow * 0.45;
    const snowKeep = 1 - snowBlend;
    for (let i = 0; i < baseColors.length; i += 3) {
      const baseR = baseColors[i] * wetMultiplier;
      const baseG = baseColors[i + 1] * wetMultiplier;
      const baseB = baseColors[i + 2] * wetMultiplier;
      colors[i] = baseR * snowKeep + SNOW_TINT.r * snowBlend;
      colors[i + 1] = baseG * snowKeep + SNOW_TINT.g * snowBlend;
      colors[i + 2] = baseB * snowKeep + SNOW_TINT.b * snowBlend;
    }

    mesh.geometry.attributes.color.needsUpdate = true;
    mesh.material.roughness = 0.96 - surfaceState.wetness * 0.28;
    mesh.material.metalness = 0.03 + surfaceState.wetness * 0.08;
  }

  applySurfaceState(surfaceState) {
    this.surfaceState = { ...surfaceState };
    for (const [, chunk] of this.activeChunks) {
      chunk.needsSurfaceUpdate = true;
    }
  }

  createChunkProps(chunkX, chunkZ, seedBase) {
    const props = [];
    const chunkCenterZ = chunkZ * this.chunkSize;
    const townBoost = this.getTownFactor(chunkCenterZ);
    // Massive increase parameter for dense lush forests
    const propCount = Math.floor((120 + seededRandom(seedBase) * 80) * this.config.propDensity * (1 + townBoost * 1.4));

    for (let i = 0; i < propCount; i += 1) {
      const seed = seedBase * 97 + i * 13.7;
      const localX = (seededRandom(seed) - 0.5) * this.chunkSize;
      const localZ = (seededRandom(seed + 2) - 0.5) * this.chunkSize;
      const worldX = localX + chunkX * this.chunkSize;
      const worldZ = localZ + chunkZ * this.chunkSize;
      const sample = this.getSurfaceSample(worldX, worldZ);

      if (sample.roadDistance < sample.road.width * 1.6) {
        continue;
      }
      if (sample.river.active && Math.abs(worldX - sample.river.center) < sample.river.width * 1.25) {
        continue;
      }

      const roll = seededRandom(seed + 4);
      let prop;

      if (sample.townFactor > 0.55 && sample.roadDistance < sample.road.width * 5.5) {
        prop = roll > 0.15 ? this.createBuildingProp(seed) : this.createPoleProp(seed, 0x6d7278);
      } else if (sample.biome === 'grasslands') {
        prop = roll > 0.15 ? this.createTreeProp(seed, 0x4d7f34, 0x82694e) : this.createRockProp(seed);
      } else if (sample.biome === 'desert') {
        prop = roll > 0.6 ? this.createPoleProp(seed, 0x98855e) : this.createRockProp(seed, 0xb9945f);
      } else if (sample.biome === 'snow') {
        prop = roll > 0.15 ? this.createTreeProp(seed, 0x6f89a5, 0x7f7565, true) : this.createRockProp(seed, 0xb9c4cf);
      } else if (sample.biome === 'mountains') {
        prop = roll > 0.25 ? this.createTreeProp(seed, 0x486946, 0x66594a) : this.createRockProp(seed, 0x6f6b66);
      } else {
        prop = roll > 0.70 ? this.createBuildingProp(seed) : this.createPoleProp(seed);
      }

      prop.position.set(worldX, sample.height + (prop.userData.groundOffset || 0), worldZ);
      const yaw = seededRandom(seed + 8) * Math.PI * 2;
      if (sample.townFactor > 0.55 && sample.roadDistance < sample.road.width * 5.5 && prop.userData.keepUpright) {
        setUprightOrientation(prop, yaw);
      } else {
        orientAlongNormal(prop, sample.normal);
        prop.rotateY(yaw);
      }
      this.applyPropShadowState(prop);
      props.push(prop);
    }

    for (const laneSide of [-1, 1]) {
      const start = Math.floor(((chunkZ * this.chunkSize) - 30) / 24) * 24;
      for (let roadZ = start; roadZ < chunkZ * this.chunkSize + this.chunkSize / 2 + 30; roadZ += 24) {
        const seed = seedBase * 113 + roadZ * 0.43 + laneSide * 2.7;
        if (seededRandom(seed) < 0.42) {
          continue;
        }
        const road = this.getRoadInfo(roadZ);
        const x = road.center + laneSide * (road.width + 3.8);
        const sample = this.getSurfaceSample(x, roadZ);
        const pole = road.townFactor > 0.48 ? this.createStreetLight(seed) : this.createPoleProp(seed, 0x686d72);
        pole.position.set(x, sample.height + (pole.userData.groundOffset || 0), roadZ);
        if (pole.userData.keepUpright) {
          setUprightOrientation(pole, 0);
        } else {
          orientAlongNormal(pole, sample.normal);
        }
        this.applyPropShadowState(pole);
        props.push(pole);
      }
    }

    const preset = this.getRoutePreset(chunkCenterZ);
    if (preset === 'coastal-road') {
      this.addCoastalRows(props, chunkX, chunkZ, seedBase);
    }
    if (preset === 'mountain-pass') {
      this.addMountainPassRows(props, chunkX, chunkZ, seedBase);
    }

    if (townBoost > 0.38) {
      this.addTownRows(props, chunkX, chunkZ, seedBase, townBoost);
    }

    return props;
  }

  addTownRows(props, chunkX, chunkZ, seedBase, townBoost) {
    const start = Math.floor((chunkZ * this.chunkSize - this.chunkSize * 0.5) / 18) * 18;
    const end = chunkZ * this.chunkSize + this.chunkSize * 0.5 + 18;
    for (let roadZ = start; roadZ < end; roadZ += 18) {
      const road = this.getRoadInfo(roadZ);
      if (road.townFactor < 0.45) {
        continue;
      }
      for (const side of [-1, 1]) {
        const seed = seedBase * 173 + roadZ * 0.91 + side * 19.7;
        const frontageOffset = road.width + 7.5 + seededRandom(seed) * 4.8;
        const x = road.center + side * frontageOffset;
        const sample = this.getSurfaceSample(x, roadZ);
        if (sample.river.active && Math.abs(x - sample.river.center) < sample.river.width * 1.5) {
          continue;
        }

        const building = this.createBuildingProp(seed, road.townFactor);
        building.position.set(x, sample.height, roadZ);
        setUprightOrientation(
          building,
          (side < 0 ? Math.PI / 2 : -Math.PI / 2) + (seededRandom(seed + 2) - 0.5) * 0.18
        );
        this.applyPropShadowState(building);
        props.push(building);

        if (seededRandom(seed + 4) > 0.32) {
          const light = this.createStreetLight(seed + 5);
          const lightX = road.center + side * (road.width + 3.9);
          const lightSample = this.getSurfaceSample(lightX, roadZ + 6);
          light.position.set(lightX, lightSample.height, roadZ + 6);
          setUprightOrientation(light, 0);
          this.applyPropShadowState(light);
          props.push(light);
        }

        if (seededRandom(seed + 7) > 0.52) {
          const extraX = road.center + side * (frontageOffset + 3.2);
          const extraSample = this.getSurfaceSample(extraX, roadZ + 5);
          const extraBuilding = this.createBuildingProp(seed + 8, townBoost * 0.9);
          extraBuilding.position.set(extraX, extraSample.height, roadZ + 5);
          setUprightOrientation(
            extraBuilding,
            (side < 0 ? Math.PI / 2 : -Math.PI / 2) + (seededRandom(seed + 9) - 0.5) * 0.15
          );
          this.applyPropShadowState(extraBuilding);
          props.push(extraBuilding);
        }
      }
    }
  }

  addCoastalRows(props, chunkX, chunkZ, seedBase) {
    const start = Math.floor((chunkZ * this.chunkSize - this.chunkSize * 0.5) / 26) * 26;
    const end = chunkZ * this.chunkSize + this.chunkSize * 0.5 + 26;
    for (let roadZ = start; roadZ < end; roadZ += 26) {
      const coast = this.getCoastalInfo(roadZ);
      const road = this.getRoadInfo(roadZ);
      const landSide = -coast.oceanSide;
      const seed = seedBase * 227 + roadZ * 0.77 + landSide * 31.1;
      if (seededRandom(seed) < 0.48) {
        continue;
      }

      const frontageOffset = road.width + 10.5 + seededRandom(seed + 2) * 6.5;
      const x = road.center + landSide * frontageOffset;
      const sample = this.getSurfaceSample(x, roadZ);
      if (sample.river.active && Math.abs(x - sample.river.center) < sample.river.width * 1.6) {
        continue;
      }
      if (!sample.isOnRoad && sample.roadDistance < road.width * 1.15) {
        continue;
      }

      const house = this.createCoastalHouseProp(seed);
      house.position.set(x, sample.height, roadZ);
      setUprightOrientation(
        house,
        (landSide < 0 ? Math.PI / 2 : -Math.PI / 2) + (seededRandom(seed + 4) - 0.5) * 0.16
      );
      this.applyPropShadowState(house);
      props.push(house);

      if (seededRandom(seed + 9) > 0.6) {
        const palm = this.createTreeProp(seed + 11, 0x2f6b3d, 0x6e563c);
        const palmX = road.center + landSide * (frontageOffset + 3.5 + seededRandom(seed + 12) * 4.2);
        const palmSample = this.getSurfaceSample(palmX, roadZ + 6);
        palm.position.set(palmX, palmSample.height, roadZ + 6);
        setUprightOrientation(palm, seededRandom(seed + 13) * Math.PI * 2);
        this.applyPropShadowState(palm);
        props.push(palm);
      }
    }
  }

  addMountainPassRows(props, chunkX, chunkZ, seedBase) {
    const start = Math.floor((chunkZ * this.chunkSize - this.chunkSize * 0.5) / 18) * 18;
    const end = chunkZ * this.chunkSize + this.chunkSize * 0.5 + 18;
    for (let roadZ = start; roadZ < end; roadZ += 18) {
      const pass = this.getPassInfo(roadZ);
      const road = this.getRoadInfo(roadZ);
      const valleySide = -pass.mountainSide;
      const seed = seedBase * 191 + roadZ * 0.63 + valleySide * 17.9;

      if (seededRandom(seed) > 0.2) {
        const rail = this.createGuardRailProp(seed);
        const x = road.center + valleySide * (road.width + 2.7);
        const sample = this.getSurfaceSample(x, roadZ);
        rail.position.set(x, sample.height, roadZ);
        setUprightOrientation(rail, 0);
        this.applyPropShadowState(rail);
        props.push(rail);
      }

      if (seededRandom(seed + 4) > 0.62) {
        const wallX = road.center + pass.mountainSide * (road.width + 3.4 + seededRandom(seed + 5) * 2.2);
        const wallSample = this.getSurfaceSample(wallX, roadZ + 3);
        const rock = this.createRockProp(seed + 6, 0x676560);
        rock.scale.multiplyScalar(1.25 + seededRandom(seed + 7) * 0.35);
        rock.position.set(wallX, wallSample.height, roadZ + 3);
        orientAlongNormal(rock, wallSample.normal);
        rock.rotateY(seededRandom(seed + 8) * Math.PI * 2);
        this.applyPropShadowState(rock);
        props.push(rock);
      }
    }
  }

  createCoastalHouseProp(seed) {
    const wallMaterial = this.getPropMaterial('coastalHouseWall', () => (
      new THREE.MeshStandardMaterial({ color: 0xd6d1c6, roughness: 0.9 })
    ));
    const roofMaterial = this.getPropMaterial('coastalHouseRoof', () => (
      new THREE.MeshStandardMaterial({ color: 0x7a5b45, roughness: 0.92 })
    ));

    const near = new THREE.Group();
    const base = new THREE.Mesh(this.propGeo.building, wallMaterial);
    const width = 0.55 + seededRandom(seed + 1) * 0.35;
    const height = 0.32 + seededRandom(seed + 2) * 0.28;
    const depth = 0.55 + seededRandom(seed + 3) * 0.35;
    base.scale.set(width, height, depth);
    base.position.y = height * 2.1;
    base.castShadow = true;
    near.add(base);

    const roof = new THREE.Mesh(this.propGeo.roof, roofMaterial);
    roof.scale.set(width * 1.06, 1, depth * 1.06);
    roof.position.y = base.position.y + 2.15 * height;
    roof.castShadow = true;
    near.add(roof);

    const far = new THREE.Mesh(this.propGeo.farBuilding, wallMaterial);
    far.scale.set(width * 1.05, Math.max(0.65, height * 1.2), depth * 1.05);
    far.position.y = 1.6 * far.scale.y;
    far.castShadow = true;

    const lod = this.createLOD(near, far);
    lod.userData.groundOffset = 0;
    lod.userData.keepUpright = true;
    return lod;
  }

  createGuardRailProp(seed) {
    const material = this.getPropMaterial('guardRail', () => (
      new THREE.MeshStandardMaterial({ color: 0x4b4f56, roughness: 0.82, metalness: 0.25 })
    ));
    const near = new THREE.Group();
    const postA = new THREE.Mesh(this.propGeo.pole, material);
    postA.scale.set(0.75, 0.75, 0.75);
    postA.position.set(-0.55, 1.05, 0);
    postA.castShadow = true;
    near.add(postA);
    const postB = new THREE.Mesh(this.propGeo.pole, material);
    postB.scale.set(0.75, 0.75, 0.75);
    postB.position.set(0.55, 1.05, 0);
    postB.castShadow = true;
    near.add(postB);
    const rail = new THREE.Mesh(this.propGeo.poleArm, material);
    rail.scale.set(1.2, 2.2, 1.6);
    rail.position.set(0, 1.55, 0);
    rail.castShadow = true;
    near.add(rail);

    const far = new THREE.Mesh(this.propGeo.farPole, material);
    far.position.y = 1.55;
    far.castShadow = true;
    const lod = this.createLOD(near, far);
    lod.userData.groundOffset = 0;
    lod.userData.keepUpright = true;
    return lod;
  }

  createPropGeometryCache() {
    return {
      trunk: new THREE.CylinderGeometry(0.12, 0.18, 1.6, 8),
      cone: new THREE.ConeGeometry(0.85, 1.9, 10),
      rock: new THREE.DodecahedronGeometry(0.55, 0),
      pole: new THREE.CylinderGeometry(0.06, 0.08, 3.2, 8),
      building: new THREE.BoxGeometry(2.2, 4.6, 2.2),
      snowCap: new THREE.SphereGeometry(0.55, 8, 8),
      farRock: new THREE.BoxGeometry(0.9, 0.6, 0.8),
      poleArm: new THREE.BoxGeometry(0.9, 0.08, 0.08),
      farPole: new THREE.CylinderGeometry(0.05, 0.07, 3.1, 6),
      lamp: new THREE.SphereGeometry(0.14, 8, 8),
      roof: new THREE.BoxGeometry(2.35, 0.22, 2.35),
      awning: new THREE.BoxGeometry(1.8, 0.12, 0.55),
      farBuilding: new THREE.BoxGeometry(2, 3.2, 2)
    };
  }

  getPropMaterial(key, factory) {
    if (!this.propMaterials.has(key)) {
      this.propMaterials.set(key, factory());
    }
    return this.propMaterials.get(key);
  }

  applyPropShadowState(object) {
    object.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = this.enablePropShadows;
        child.receiveShadow = this.enablePropShadows;
      }
    });
  }

  createLOD(nearObject, farObject) {
    const lod = new THREE.LOD();
    lod.addLevel(nearObject, 0);
    lod.addLevel(farObject, 60);
    lod.frustumCulled = true;
    return lod;
  }

  createTreeProp(seed, foliageColor, trunkColor, snowy = false) {
    const heightScale = 0.8 + seededRandom(seed + 0.3) * 1.1;
    const trunkMaterial = this.getPropMaterial(`trunk:${trunkColor}`, () => (
      new THREE.MeshStandardMaterial({ color: trunkColor, roughness: 0.95 })
    ));
    const leafMaterial = this.getPropMaterial(`leaf:${foliageColor}:${snowy ? 'snow' : 'plain'}`, () => (
      new THREE.MeshStandardMaterial({
        color: foliageColor,
        roughness: snowy ? 0.8 : 0.96,
        metalness: snowy ? 0.03 : 0
      })
    ));

    const near = new THREE.Group();
    const trunk = new THREE.Mesh(this.propGeo.trunk, trunkMaterial);
    trunk.scale.setScalar(heightScale);
    trunk.position.y = 0.85 * heightScale;
    trunk.castShadow = true;
    near.add(trunk);

    const cone = new THREE.Mesh(this.propGeo.cone, leafMaterial);
    cone.scale.set(1.1 * heightScale, 1.35 * heightScale, 1.1 * heightScale);
    cone.position.y = 2.15 * heightScale;
    cone.castShadow = true;
    near.add(cone);

    if (snowy) {
      const cap = new THREE.Mesh(
        this.propGeo.snowCap,
        this.getPropMaterial('snowCap', () => new THREE.MeshStandardMaterial({ color: 0xf6f7fc, roughness: 0.8 }))
      );
      cap.position.y = 2.9 * heightScale;
      near.add(cap);
    }

    const far = new THREE.Mesh(
      new THREE.ConeGeometry(0.9 * heightScale, 2.8 * heightScale, 6),
      leafMaterial
    );
    far.position.y = 1.4 * heightScale;
    far.castShadow = true;

    const lod = this.createLOD(near, far);
    lod.userData.groundOffset = 0;
    lod.userData.keepUpright = true;
    return lod;
  }

  createRockProp(seed, color = 0x7b756b) {
    const material = this.getPropMaterial(`rock:${color}`, () => (
      new THREE.MeshStandardMaterial({ color, roughness: 0.96 })
    ));
    const near = new THREE.Mesh(this.propGeo.rock, material);
    near.scale.set(
      1 + seededRandom(seed) * 0.8,
      0.7 + seededRandom(seed + 2) * 0.4,
      0.9 + seededRandom(seed + 3) * 0.5
    );
    near.position.y = 0.52 * near.scale.y;
    near.castShadow = true;
    const far = new THREE.Mesh(this.propGeo.farRock, material);
    far.position.y = 0.3;
    far.castShadow = true;
    const lod = this.createLOD(near, far);
    lod.userData.groundOffset = 0;
    return lod;
  }

  createPoleProp(seed, color = 0x7b7f84) {
    const material = this.getPropMaterial(`pole:${color}`, () => (
      new THREE.MeshStandardMaterial({ color, roughness: 0.84, metalness: 0.2 })
    ));
    const near = new THREE.Group();
    const post = new THREE.Mesh(this.propGeo.pole, material);
    post.position.y = 1.6;
    post.castShadow = true;
    near.add(post);
    const arm = new THREE.Mesh(this.propGeo.poleArm, material);
    arm.position.set(0.3, 3.05, 0);
    arm.castShadow = true;
    near.add(arm);
    const far = new THREE.Mesh(this.propGeo.farPole, material);
    far.position.y = 1.55;
    far.castShadow = true;
    const lod = this.createLOD(near, far);
    lod.userData.groundOffset = 0;
    lod.userData.keepUpright = true;
    return lod;
  }

  createStreetLight(seed) {
    const lod = this.createPoleProp(seed, 0x7f837f);
    const lamp = new THREE.Mesh(
      this.propGeo.lamp,
      this.getPropMaterial('streetLamp', () => (
        new THREE.MeshStandardMaterial({ color: 0xffe8a0, emissive: 0xffcf65, emissiveIntensity: 0.8 })
      ))
    );
    lamp.position.set(0.68, 3.04, 0);
    lod.children[0].add(lamp);
    return lod;
  }

  createBuildingProp(seed, density = 0.6) {
    const material = this.getPropMaterial('buildingBase', () => (
      new THREE.MeshStandardMaterial({ color: 0xb7afa4, roughness: 0.88 })
    ));
    const near = new THREE.Group();
    const base = new THREE.Mesh(this.propGeo.building, material);
    const width = 0.8 + seededRandom(seed) * (1.2 + density * 1.3);
    const height = 0.9 + seededRandom(seed + 2) * (1.4 + density * 1.8);
    const depth = 0.8 + seededRandom(seed + 3) * (1.0 + density * 0.9);
    base.scale.set(width, height, depth);
    base.position.y = height * 2.3;
    base.castShadow = true;
    near.add(base);

    const roof = new THREE.Mesh(
      this.propGeo.roof,
      this.getPropMaterial('buildingRoof', () => new THREE.MeshStandardMaterial({ color: 0x59554f, roughness: 0.94 }))
    );
    roof.scale.set(width * 1.02, 1, depth * 1.02);
    roof.position.y = base.position.y + 2.35 * height;
    roof.castShadow = true;
    near.add(roof);

    if (seededRandom(seed + 4) > 0.38) {
      const awning = new THREE.Mesh(
        this.propGeo.awning,
        this.getPropMaterial('buildingAwning', () => new THREE.MeshStandardMaterial({ color: 0x9f4e33, roughness: 0.82 }))
      );
      awning.scale.x = width * 0.85;
      awning.position.set(0, base.position.y - 0.6 * height, depth * 1.18);
      awning.castShadow = true;
      near.add(awning);
    }

    const far = new THREE.Mesh(this.propGeo.farBuilding, material);
    far.scale.set(width, Math.max(0.9, height * 1.1), depth);
    far.position.y = 1.6 * far.scale.y;
    far.castShadow = true;
    const lod = this.createLOD(near, far);
    lod.userData.groundOffset = 0;
    return lod;
  }

  getRoadQuaternion(z, normal = null) {
    const road = this.getRoadInfo(z);
    const up = normal || this.getSurfaceSample(road.center, z).normal;
    return createRoadQuaternion(road.tangent, up);
  }
}
