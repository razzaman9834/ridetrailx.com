import './styles.css';
import { SceneManager } from './scene.js';
import { BikeSystem } from './bike.js';
import { TerrainManager } from './terrain.js';
import { WeatherSystem } from './weather.js';
import { Controls } from './controls.js';
import { UIManager } from './ui.js';
import { TrafficSystem } from './traffic.js';
import { AmbientAudioSystem } from './audio.js';
import { PickupSystem } from './pickups.js';
import {
  loadSettings,
  saveSettings,
  loadRecords,
  commitRunToRecords
} from './storage.js';
import { GamificationManager } from './gamification.js';

class GameApp {
  constructor(root) {
    this.root = root;
    this.root.className = 'game-root';
    this.settings = loadSettings();
    this.records = loadRecords();
    this.paused = true;
    this.menuVisible = true;
    this.hasActiveRun = false;
    this.runStats = { time: 0, distance: 0 };
    this.lastUiUpdateTime = 0;
    this.latestFrameState = null;

    this.sceneManager = new SceneManager({
      container: root,
      quality: this.settings.quality
    });

    this.controls = new Controls(this.sceneManager.renderer.domElement);
    this.terrain = new TerrainManager(this.sceneManager, this.settings.quality, this.settings.routeProfile);
    this.weather = new WeatherSystem(this.sceneManager, this.settings.weatherMode);
    this.bike = new BikeSystem(this.sceneManager, this.settings.cameraMode);
    this.traffic = new TrafficSystem(this.sceneManager, this.settings.trafficDensity);
    this.audio = new AmbientAudioSystem();
    this.pickups = new PickupSystem(this.sceneManager, this.audio);
    this.ui = new UIManager({
      container: root,
      controls: this.controls,
      onCamera: () => this.toggleCamera(),
      onWeather: () => this.toggleWeather(),
      onQuality: () => this.toggleQuality(),
      onGyro: () => this.toggleGyro(),
      onPause: () => this.togglePause(),
      onMute: () => this.toggleMute(),
      onHeadlight: () => this.toggleHeadlight(),
      onAutopilot: () => this.toggleAutopilot(),
      onHudToggle: () => this.toggleHud(),
      onRefuel: () => this.refuel(),
      onReturnRoad: () => this.returnToRoad(),
      onRestart: () => this.startRide(this.ui.readPresetValues(), true),
      onMenu: () => this.toggleMenu(),
      onStartRide: (preset) => this.startRide(preset, true),
      onContinueRide: () => this.continueRide()
    });

    this.lastTime = performance.now();
    this.boundAnimate = (time) => this.animate(time);

    const startAudio = () => {
      this.audio.start();
      window.removeEventListener('pointerdown', startAudio);
      window.removeEventListener('touchstart', startAudio);
      window.removeEventListener('click', startAudio);
      window.removeEventListener('keydown', startAudio);
    };
    window.addEventListener('pointerdown', startAudio);
    window.addEventListener('touchstart', startAudio, { passive: true });
    window.addEventListener('click', startAudio);
    window.addEventListener('keydown', startAudio);
  }

  async init() {
    await this.bike.load();
    this.applySettings(this.settings);
    this.bike.reset(this.terrain, 0);
    this.terrain.update(this.bike.position);
    this.weather.update(0, this.bike.position, this.terrain);
    this.ui.syncMenu({
      settings: this.settings,
      records: this.records,
      hasActiveRun: this.hasActiveRun
    });
    this.ui.setWelcomeVisible(true);
    this.updateUI(true);

    // Gamification layer init
    this.gamification = new GamificationManager(this);
    this.gamification.init();

    requestAnimationFrame(this.boundAnimate);
  }

  applySettings(nextSettings) {
    this.settings = { ...this.settings, ...nextSettings };
    this.sceneManager.setQuality(this.settings.quality);
    this.terrain.setQuality(this.settings.quality);
    this.weather.setQuality(this.settings.quality);
    this.terrain.setRouteProfile(this.settings.routeProfile);
    this.weather.setMode(this.settings.weatherMode);
    this.traffic.setDensity(this.settings.trafficDensity);
    this.bike.setCameraMode(this.settings.cameraMode);
    this.bike.setHeadlightMode(this.settings.headlightMode);
    this.controls.setGyroEnabled(Boolean(this.settings.gyroSteer));
    this.audio.setMuted(Boolean(this.settings.muted));
    this.ui.setHudVisible(Boolean(this.settings.showHud));
    saveSettings(this.settings);
  }

  persistSettings() {
    this.settings.cameraMode = this.bike.cameraMode;
    this.settings.quality = this.sceneManager.quality;
    this.settings.weatherMode = this.weather.weatherMode;
    this.settings.routeProfile = this.terrain.routeProfile;
    this.settings.trafficDensity = this.traffic.density;
    this.settings.headlightMode = this.bike.headlightMode;
    this.settings.gameMode = this.settings.gameMode || 'free-run';
    this.settings.autopilot = Boolean(this.settings.autopilot);
    this.settings.gyroSteer = Boolean(this.settings.gyroSteer);
    this.settings.showHud = Boolean(this.settings.showHud);
    this.settings.paused = this.paused;
    this.settings.muted = this.audio.muted;
    saveSettings(this.settings);
  }

  startRide(preset, restartRun = true) {
    this.applySettings({
      routeProfile: preset.routeProfile,
      weatherMode: preset.weatherMode,
      quality: preset.quality,
      trafficDensity: preset.trafficDensity,
      gameMode: preset.gameMode,
      autopilot: preset.autopilot,
      gyroSteer: preset.gyroSteer
    });

    if (restartRun && this.hasActiveRun && (this.runStats.time > 0 || this.runStats.distance > 0)) {
      this.records = commitRunToRecords(this.records, this.runStats);
      if (this.gamification) {
        this.gamification.onGameOver(this.runStats, this.records);
      }
    }

    if (restartRun || !this.hasActiveRun) {
      this.runStats = { time: 0, distance: 0 };
      this.bike.reset(this.terrain, 0);
      this.traffic.reset();
      this.pickups.resetForMode(this.settings.gameMode);
      this.hasActiveRun = true;

      // Safety: Force autopilot off for challenge mode
      if (this.settings.gameMode === 'challenge') {
        this.settings.autopilot = false;
      }

      if (this.gamification) {
        this.gamification.onGameStart();
      }
    }

    this.menuVisible = false;
    this.paused = false;
    this.audio.start();
    this.ui.setWelcomeVisible(false);
    this.ui.syncMenu({
      settings: this.settings,
      records: this.records,
      hasActiveRun: this.hasActiveRun
    });
    this.persistSettings();
  }

  continueRide() {
    this.menuVisible = false;
    this.paused = false;
    this.audio.start();
    this.ui.setWelcomeVisible(false);
    this.persistSettings();
  }

  toggleMenu() {
    this.menuVisible = !this.menuVisible;
    this.paused = this.menuVisible ? true : !this.hasActiveRun ? true : false;
    this.ui.syncMenu({
      settings: this.settings,
      records: this.records,
      hasActiveRun: this.hasActiveRun
    });
    this.ui.setWelcomeVisible(this.menuVisible);
    this.persistSettings();
  }

  toggleCamera() {
    this.bike.cycleCamera();
    this.persistSettings();
  }

  toggleWeather() {
    const cycle = ['auto', 'sunny', 'rain', 'fog', 'snow'];
    const index = cycle.indexOf(this.weather.weatherMode);
    const next = cycle[(index + 1) % cycle.length];
    this.weather.setMode(next);
    this.persistSettings();
  }

  toggleQuality() {
    const next = this.sceneManager.quality === 'high' ? 'low' : 'high';
    this.applySettings({ quality: next });
    this.persistSettings();
  }

  async toggleGyro() {
    const next = !this.settings.gyroSteer;
    if (next) {
      const granted = await this.controls.requestGyroPermission();
      if (!granted) {
        return;
      }
    }
    this.settings.gyroSteer = next;
    this.controls.setGyroEnabled(next);
    this.persistSettings();
  }

  togglePause() {
    if (this.menuVisible) {
      this.menuVisible = false;
      this.ui.setWelcomeVisible(false);
    }
    this.paused = !this.paused;
    this.persistSettings();
  }

  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    this.persistSettings();
  }

  toggleHeadlight() {
    this.bike.cycleHeadlightMode();
    this.persistSettings();
  }

  toggleAutopilot() {
    if (this.settings.gameMode === 'challenge') {
      this.settings.autopilot = false;
      console.warn("Autopilot is disabled in Challenge Mode.");
      return;
    }
    this.settings.autopilot = !this.settings.autopilot;
    this.persistSettings();
  }

  toggleHud() {
    this.settings.showHud = !this.settings.showHud;
    this.ui.setHudVisible(this.settings.showHud);
    this.persistSettings();
  }

  returnToRoad() {
    this.bike.returnToRoad(this.terrain);
  }

  updateRunStats(dt) {
    this.runStats.time += dt;
    this.runStats.distance += (this.bike.getSpeedKmh() * dt) / 3600;
    this.records.bestTime = Math.max(this.records.bestTime, this.runStats.time);
    this.records.bestDistance = Math.max(this.records.bestDistance, this.runStats.distance);

    if (this.gamification) {
      this.gamification.onScoreUpdate(this.runStats.distance);
    }
  }

  animate(now) {
    requestAnimationFrame(this.boundAnimate);
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    this.controls.update(dt);
    if (this.controls.consumeAction('camera')) this.toggleCamera();
    if (this.controls.consumeAction('weather')) this.toggleWeather();
    if (this.controls.consumeAction('quality')) this.toggleQuality();
    if (this.controls.consumeAction('pause')) this.togglePause();
    if (this.controls.consumeAction('returnRoad')) this.returnToRoad();
    if (this.controls.consumeAction('restart')) this.startRide(this.ui.readPresetValues(), true);
    if (this.controls.consumeAction('autopilot')) this.toggleAutopilot();
    if (this.controls.consumeAction('hud')) this.toggleHud();
    if (this.controls.consumeAction('menu')) this.toggleMenu();

    this.checkFloatingOrigin();

    let weatherState = this.weather.getState();
    this.terrain.updateTime(dt);

    if (!this.paused && !this.menuVisible) {
      const rawInput = this.controls.getState();
      let input = this.settings.autopilot ? this.getAutopilotInput(rawInput) : rawInput;

      if (this.settings.gameMode === 'challenge') {
        this.pickups.update(dt, this.bike, this.terrain, input);
        if (this.pickups.fuelOut) {
          input = {
            ...input,
            throttle: Math.min(input.throttle, 0.22),
            nitro: false,
            drift: false
          };
          if (this.bike.speed > 16) {
            input.brake = Math.max(input.brake, 0.08);
          }
        }
      }
      this.terrain.update(this.bike.position);
      this.weather.update(dt, this.bike.position, this.terrain);
      weatherState = this.weather.getState();
      this.bike.update(dt, input, this.terrain, weatherState, this.sceneManager.daylight ?? 1);
      this.traffic.update(dt, this.bike.position, this.terrain);

      // Real-World Collision Check
      for (const vehicle of this.traffic.vehicles) {
        const dx = vehicle.group.position.x - this.bike.position.x;
        const dz = vehicle.group.position.z - this.bike.position.z;
        const distSq = (dx * dx) + (dz * dz);

        if (distSq < 4.5) { // Hit
          // Physical bounce response: Push bike away from the car
          const dist = Math.sqrt(distSq) || 1;
          this.bike.position.x -= (dx / dist) * 1.8;
          this.bike.position.z -= (dz / dist) * 1.8;
          this.bike.speed = Math.min(this.bike.speed, 8); // drastically drop speed
          this.bike.shake = 4; // reduced camera shake

          // If in Challenge mode, it's Game Over
          if (this.settings.gameMode !== 'free-run') {
            this.bike.speed = 0;
            this.paused = true;
            this.menuVisible = true;
            this.ui.setWelcomeVisible(true);
            this.hasActiveRun = false;

            if (this.gamification) {
              this.gamification.onGameOver(this.runStats, this.records);
            }

            this.ui.syncMenu({
              settings: this.settings,
              records: this.records,
              hasActiveRun: false
            });
            this.persistSettings();
          }
          break;
        }
      }

      this.sceneManager.update(dt, this.bike, weatherState);
      this.audio.update({
        speed: this.bike.speed,
        throttle: input.throttle,
        rain: weatherState.rain
      });
      this.updateRunStats(dt);
    } else {
      this.sceneManager.update(0, this.bike, weatherState);
    }

    this.sceneManager.render();
    this.latestFrameState = weatherState;
    this.updateUI();
  }

  checkFloatingOrigin() {
    const threshold = 5000;
    if (Math.abs(this.bike.position.z) > threshold) {
      const offset = this.bike.position.z;
      this.bike.shiftOrigin(offset);
      this.traffic.shiftOrigin(offset);
      this.terrain.shiftOrigin(offset);
      this.pickups.shiftOrigin(offset);

      // Shift camera state internals
      this.sceneManager.cameraPosition.z -= offset;
      this.sceneManager.cameraTargetPosition.z -= offset;
      this.sceneManager.cameraLook.z -= offset;

      console.log(`Floating origin shift: ${offset.toFixed(2)}`);
    }
  }

  updateUI(force = false) {
    const now = performance.now();
    if (!force && now - this.lastUiUpdateTime < 80) {
      return;
    }
    this.lastUiUpdateTime = now;
    const weatherState = this.latestFrameState || this.weather.getState();
    const routePreset = this.terrain.getRoutePreset(this.bike.position.z);
    this.ui.update({
      speedKmh: this.bike.getSpeedKmh(),
      biome: this.terrain.getDominantBiome(this.bike.position.x, this.bike.position.z),
      routePreset,
      weather: this.weather.weatherMode === 'auto' ? `${weatherState.name} (auto)` : weatherState.name,
      cameraMode: this.bike.cameraMode,
      quality: this.sceneManager.quality,
      paused: this.paused,
      headlightMode: this.bike.headlightMode,
      nitro: this.bike.nitro,
      rpm: this.bike.getRpm(),
      rpmNormalized: this.bike.getRpmNormalized(),
      muted: this.audio.muted,
      autopilot: this.settings.autopilot,
      gyroSteer: this.settings.gyroSteer,
      gameMode: this.settings.gameMode,
      showHud: this.settings.showHud,
      currentTime: this.runStats.time,
      currentDistance: this.runStats.distance,
      bestTime: this.records.bestTime,
      bestDistance: this.records.bestDistance,
      trafficDensity: this.traffic.density,
      onRoadAssist: this.bike.onRoadAssist,
      fuel: this.pickups.fuel,
      money: this.pickups.money,
      fuelOut: this.pickups.fuelOut
    });
  }

  refuel() {
    if (this.settings.gameMode !== 'challenge') {
      return;
    }
    this.pickups.tryRefuelWithMoney();
    this.persistSettings();
  }

  getAutopilotInput(rawInput) {
    const road = this.terrain.getRoadInfo(this.bike.position.z + 10);
    const roadError = road.center - this.bike.position.x;
    const headingTarget = Math.atan2(road.tangent.x, road.tangent.z);
    const headingError = Math.atan2(
      Math.sin(headingTarget - this.bike.heading),
      Math.cos(headingTarget - this.bike.heading)
    );
    const steer = Math.max(-1, Math.min(1, roadError * 0.04 + headingError * 1.8));

    return {
      ...rawInput,
      steer,
      throttle: Math.max(rawInput.throttle, this.bike.speed < 22 ? 0.7 : 0.42),
      brake: roadError > 22 ? 0.25 : 0,
      nitro: false,
      drift: false
    };
  }
}

const root = document.querySelector('#app');
const game = new GameApp(root);
game.init();
