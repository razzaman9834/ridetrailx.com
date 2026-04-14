import * as THREE from 'three';

const SKY_TOP_DAY = new THREE.Color(0x4ca2ff);
const SKY_TOP_NIGHT = new THREE.Color(0x16203c);
const SKY_TOP_RAIN = new THREE.Color(0x66768a);
const SKY_TOP_SNOW = new THREE.Color(0xc0d7ea);
const SKY_BOTTOM_DAY = new THREE.Color(0xd8efbd);
const SKY_BOTTOM_NIGHT = new THREE.Color(0x2d3342);
const SKY_BOTTOM_RAIN = new THREE.Color(0x70809a);
const SKY_BOTTOM_SNOW = new THREE.Color(0xe6eef7);
const SUN_DAY = new THREE.Color(0xffefc4);
const SUN_DUSK = new THREE.Color(0xffb07a);

export class SceneManager {
  constructor({ container, quality }) {
    this.container = container;
    this.quality = quality;
    this.timeOfDay = 9.5;
    this.cameraJitter = 0;
    this.cameraLook = new THREE.Vector3(0, 1, 0);
    this.cameraPosition = new THREE.Vector3(0, 3, -8);
    this.cameraTargetPosition = new THREE.Vector3();
    this.cameraShakeOffset = new THREE.Vector3();
    this.topDayColor = new THREE.Color();
    this.topWeatherColor = new THREE.Color();
    this.topFinalColor = new THREE.Color();
    this.bottomDayColor = new THREE.Color();
    this.bottomWeatherColor = new THREE.Color();
    this.bottomFinalColor = new THREE.Color();
    this.fogColor = new THREE.Color();
    this.daylight = 1;
    this.frameCount = 0;
    this.shadowFrameInterval = quality === 'high' ? 1 : 6;
    this.smoothedFrameMs = 16;
    this.dynamicResolutionScale = 1;
    this.pixelRatio = 1;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8ec5f4);
    this.scene.fog = new THREE.FogExp2(0x8fc0ea, 0.0022); // Increased base fog to hide edges better


    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 1500);

    this.renderer = new THREE.WebGLRenderer({
      antialias: quality === 'high',
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
      logarithmicDepthBuffer: true
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15; // Increased exposure for more vibrance
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = quality === 'high';
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.setQuality(quality);
    container.appendChild(this.renderer.domElement);

    this.world = new THREE.Group();
    this.scene.add(this.world);

    this.sunLight = new THREE.DirectionalLight(0xfff0cf, 1.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 300;
    this.sunLight.shadow.camera.left = -120;
    this.sunLight.shadow.camera.right = 120;
    this.sunLight.shadow.camera.top = 120;
    this.sunLight.shadow.camera.bottom = -120;
    this.sunLight.shadow.bias = -0.0002;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0xdcf0ff, 0x5a6d50, 1.25);
    this.scene.add(this.hemiLight);

    this.fillLight = new THREE.AmbientLight(0x7aa4b8, 0.45);
    this.scene.add(this.fillLight);

    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x5ba8ff) },
      bottomColor: { value: new THREE.Color(0xdbecc2) },
      sunColor: { value: new THREE.Color(0xffefc4) },
      sunDirection: { value: new THREE.Vector3(0.2, 0.9, 0.2) },
      horizonGlow: { value: 0.2 },
      offset: { value: 80 },
      exponent: { value: 0.95 },
      time: { value: 0 }
    };

    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1300, 32, 24),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: `
          varying vec3 vWorldPosition;
          void main() {
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPosition = worldPosition.xyz;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 bottomColor;
          uniform vec3 sunColor;
          uniform vec3 sunDirection;
          uniform float horizonGlow;
          uniform float offset;
          uniform float exponent;
          uniform float time;
          varying vec3 vWorldPosition;
          
          float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f*f*(3.0-2.0*f);
            return mix(mix(hash(i + vec2(0.0,0.0)), hash(i + vec2(1.0,0.0)), u.x),
                       mix(hash(i + vec2(0.0,1.0)), hash(i + vec2(1.0,1.0)), u.x), u.y);
          }
          float fbm(vec2 p) {
             float f = 0.0;
             f += 0.5000 * noise(p); p = p * 2.02;
             f += 0.2500 * noise(p); p = p * 2.03;
             f += 0.1250 * noise(p); p = p * 2.01;
             f += 0.0625 * noise(p);
             return f / 0.9375;
          }

          void main() {
            vec3 dir = normalize(vWorldPosition + vec3(0.0, offset, 0.0));
            float h = dir.y;
            float factor = max(pow(max(h, 0.0), exponent), 0.0);
            float sunAmount = max(dot(dir, normalize(sunDirection)), 0.0);
            float sunDisc = pow(sunAmount, 320.0);
            float sunHalo = pow(sunAmount, 12.0) * 0.45;
            float horizon = pow(1.0 - max(h, 0.0), 2.2) * horizonGlow;
            
            vec3 sky = mix(bottomColor, topColor, factor);
            sky += sunColor * (sunDisc + sunHalo);
            sky = mix(sky, bottomColor * 1.08, horizon);
            
            if (dir.y > 0.05) {
               vec2 cloudUV = dir.xz / (dir.y + 0.15) * 4.0;
               cloudUV.x += time * 0.012;
               cloudUV.y += time * 0.008;
               float cloudNoise = fbm(cloudUV);
               float cloudAmount = smoothstep(0.45, 0.85, cloudNoise);
               cloudAmount *= smoothstep(0.05, 0.2, dir.y);
               vec3 cloudColor = mix(vec3(1.0, 1.0, 1.0), sunColor, sunHalo * 0.6 + 0.1);
               sky = mix(sky, cloudColor, cloudAmount * 0.85);
            }
            
            gl_FragColor = vec4(sky, 1.0);
          }
        `,
        side: THREE.BackSide,
        depthWrite: false
      })
    );
    this.scene.add(this.sky);

    window.addEventListener('resize', () => this.onResize());
  }

  setQuality(quality) {
    this.quality = quality;
    this.basePixelRatio = Math.min(window.devicePixelRatio, quality === 'high' ? 1.4 : 1);
    this.minPixelRatio = quality === 'high' ? 0.85 : 0.72;
    this.dynamicResolutionScale = 1;
    this.applyPixelRatio(this.basePixelRatio);
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.shadowMap.type = quality === 'high' ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap;
    this.renderer.shadowMap.autoUpdate = quality === 'high';
    this.shadowFrameInterval = quality === 'high' ? 1 : 6;
    if (this.sunLight) {
      this.sunLight.castShadow = quality === 'high';
      this.sunLight.shadow.mapSize.set(quality === 'high' ? 1536 : 768, quality === 'high' ? 1536 : 768);
      this.sunLight.shadow.bias = quality === 'high' ? -0.0002 : -0.0001;
      this.sunLight.shadow.normalBias = quality === 'high' ? 0.02 : 0.01;
    }
  }

  add(object) {
    this.world.add(object);
  }

  applyPixelRatio(nextPixelRatio) {
    this.pixelRatio = nextPixelRatio;
    this.renderer.setPixelRatio(nextPixelRatio);
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.setQuality(this.quality);
  }

  update(dt, bike, weatherState) {
    this.skyUniforms.time.value += dt;
    this.timeOfDay = (this.timeOfDay + dt * 0.045) % 24;
    const timeAngle = (this.timeOfDay / 24) * Math.PI * 2;
    const sunHeight = Math.sin(timeAngle - Math.PI / 2);
    const daylight = THREE.MathUtils.clamp(sunHeight * 1.15 + 0.18, 0.05, 1);
    this.daylight = daylight;
    const duskFactor = 1 - Math.abs(sunHeight);

    const playerPos = bike.position;
    const sunX = Math.cos(timeAngle);
    const sunZ = Math.sin(timeAngle);
    this.sunLight.position.set(
      playerPos.x + sunX * 160,
      70 + daylight * 90,
      playerPos.z + sunZ * 160
    );
    this.sunLight.target.position.set(playerPos.x, 0, playerPos.z + 15);
    this.sunLight.intensity = 0.35 + daylight * 1.45;
    this.hemiLight.intensity = 0.38 + daylight * 1.05;
    this.fillLight.intensity = 0.25 + daylight * 0.35;

    const rainTint = weatherState.rain * 0.3 + weatherState.fog * 0.15;
    const snowTint = weatherState.snow * 0.42;
    const fogDensity = 0.0022 + weatherState.fog * 0.0025 + weatherState.snow * 0.0012;

    this.topDayColor.copy(SKY_TOP_DAY).lerp(SKY_TOP_NIGHT, 1 - daylight);
    this.topWeatherColor.copy(this.topDayColor).lerp(SKY_TOP_RAIN, rainTint);
    this.topFinalColor.copy(this.topWeatherColor).lerp(SKY_TOP_SNOW, snowTint);
    this.bottomDayColor
      .copy(SKY_BOTTOM_DAY)
      .lerp(SKY_BOTTOM_NIGHT, duskFactor * 0.65 + (1 - daylight) * 0.35);
    this.bottomWeatherColor.copy(this.bottomDayColor).lerp(SKY_BOTTOM_RAIN, rainTint);
    this.bottomFinalColor.copy(this.bottomWeatherColor).lerp(SKY_BOTTOM_SNOW, snowTint);

    this.skyUniforms.topColor.value.copy(this.topFinalColor);
    this.skyUniforms.bottomColor.value.copy(this.bottomFinalColor);
    this.skyUniforms.sunColor.value.copy(SUN_DAY).lerp(SUN_DUSK, duskFactor * 0.55 + weatherState.rain * 0.18);
    this.skyUniforms.sunDirection.value.set(sunX, THREE.MathUtils.clamp(sunHeight, -0.2, 1), sunZ).normalize();
    this.skyUniforms.horizonGlow.value = 0.16 + duskFactor * 0.24 + weatherState.fog * 0.08;
    this.fogColor.copy(this.bottomFinalColor).lerp(this.topFinalColor, 0.45);
    this.scene.fog.color.copy(this.fogColor);
    this.scene.fog.density = fogDensity;
    this.scene.background.copy(this.topFinalColor);

    const cameraState = bike.getCameraState();
    const shakeStrength = bike.getCameraShake();
    const jitterTime = performance.now() * 0.005;
    this.cameraShakeOffset.set(
      Math.sin(jitterTime * 1.7) * shakeStrength,
      Math.sin(jitterTime * 2.3) * shakeStrength * 0.8,
      Math.cos(jitterTime * 1.3) * shakeStrength * 0.6
    );

    this.cameraTargetPosition.copy(cameraState.position).add(this.cameraShakeOffset);
    this.cameraPosition.lerp(this.cameraTargetPosition, 1 - Math.exp(-dt * cameraState.followStrength));
    this.cameraLook.lerp(cameraState.lookAt, 1 - Math.exp(-dt * cameraState.lookStrength));
    this.camera.position.copy(this.cameraPosition);
    this.camera.lookAt(this.cameraLook);

    const frameMs = Math.max(dt * 1000, 1);
    this.smoothedFrameMs = THREE.MathUtils.lerp(this.smoothedFrameMs, frameMs, 0.08);
    this.frameCount += 1;
    if (this.frameCount % 18 === 0) {
      let nextScale = this.dynamicResolutionScale;
      if (this.smoothedFrameMs > 20) {
        nextScale = Math.max(this.minPixelRatio / this.basePixelRatio, this.dynamicResolutionScale - 0.08);
      } else if (this.smoothedFrameMs < 15.5) {
        nextScale = Math.min(1, this.dynamicResolutionScale + 0.04);
      }

      if (Math.abs(nextScale - this.dynamicResolutionScale) > 0.01) {
        this.dynamicResolutionScale = nextScale;
        this.applyPixelRatio(this.basePixelRatio * this.dynamicResolutionScale);
      }
    }
    if (this.renderer.shadowMap.enabled && !this.renderer.shadowMap.autoUpdate && this.frameCount % this.shadowFrameInterval === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
