function createButton(label, className) {
  const button = document.createElement('button');
  button.className = className;
  button.type = 'button';
  button.textContent = label;
  return button;
}

function createPadButton(label, hint, className) {
  const button = document.createElement('button');
  button.className = className;
  button.type = 'button';
  button.innerHTML = `
    <span class="touch-button__hint">${hint}</span>
    <span class="touch-button__label">${label}</span>
  `;
  return button;
}

function setPadButtonText(button, label, hint) {
  const labelNode = button.querySelector('.touch-button__label');
  const hintNode = button.querySelector('.touch-button__hint');
  if (labelNode) labelNode.textContent = label;
  if (hintNode) hintNode.textContent = hint;
}

function createIconButton(label, className, iconMarkup, visibleText = '') {
  const button = document.createElement('button');
  button.className = className;
  button.type = 'button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.dataset.tooltip = label;
  button.innerHTML = `
    <span class="icon-button__glyph" aria-hidden="true">${iconMarkup}</span>
    ${visibleText ? `<span class="icon-button__text" aria-hidden="true">${visibleText}</span>` : ''}
    <span class="sr-only">${label}</span>
  `;
  return button;
}

function createSelect(options) {
  const select = document.createElement('select');
  select.className = 'menu-select';
  options.forEach((option) => {
    const element = document.createElement('option');
    element.value = option.value;
    element.textContent = option.label;
    select.appendChild(element);
  });
  return select;
}

function createField(label, select) {
  const field = document.createElement('label');
  field.className = 'menu-field';
  const name = document.createElement('span');
  name.textContent = label;
  field.append(name, select);
  return field;
}

function createInfoRow(label) {
  const row = document.createElement('div');
  const labelNode = document.createElement('span');
  labelNode.textContent = label;
  const valueNode = document.createElement('strong');
  row.append(labelNode, valueNode);
  return { row, valueNode };
}

function bindPress(button, onPress, onRelease) {
  const press = (event) => {
    event.preventDefault();
    onPress();
  };
  const release = (event) => {
    event.preventDefault();
    onRelease();
  };

  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointerleave', release);
  button.addEventListener('pointercancel', release);
}

function formatTime(seconds) {
  const total = Math.floor(seconds);
  const minutes = String(Math.floor(total / 60)).padStart(2, '0');
  const remain = String(total % 60).padStart(2, '0');
  return `${minutes}:${remain}`;
}

const ICONS = {
  cam: '<svg viewBox="0 0 24 24"><path d="M5 7h3l1.2-2h5.6L16 7h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Zm7 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/></svg>',
  sky: '<svg viewBox="0 0 24 24"><path d="M6 16a4 4 0 1 1 1.4-7.75A5 5 0 0 1 17.8 10H18a3 3 0 1 1 0 6H6Zm6-12 1 2.2L15.2 7 13 8l-1 2.2L11 8 8.8 7 11 6.2 12 4Z"/></svg>',
  fx: '<svg viewBox="0 0 24 24"><path d="M4 6h16v2H4V6Zm2 5h12v2H6v-2Zm3 5h6v2H9v-2Z"/></svg>',
  auto: '<svg viewBox="0 0 24 24"><path d="M12 3 4 7v5c0 5 3.4 8.6 8 9 4.6-.4 8-4 8-9V7l-8-4Zm3.8 6.8-4.5 5-3.1-2.8 1.3-1.4 1.6 1.4 3.2-3.6 1.5 1.4Z"/></svg>',
  gyro: '<svg viewBox="0 0 24 24"><path d="M11 2h2v3h-2V2Zm7.8 3.2 1.4 1.4-2.1 2.1-1.4-1.4 2.1-2.1ZM5.2 5.2 7.3 7.3 5.9 8.7 3.8 6.6l1.4-1.4ZM12 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12Zm0 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm-9 9h3v2H3v-2Zm15 0h3v2h-3v-2Z"/></svg>',
  fuel: '<svg viewBox="0 0 24 24"><path d="M6 3h10v8H6V3Zm2 2v4h6V5H8Zm10 2h2l2 2v9a3 3 0 0 1-3 3h-1v-2h1a1 1 0 0 0 1-1v-3h-2v-2h2V10.8L19.2 9H18V7ZM6 13h10v8H6v-8Zm2 2v4h6v-4H8Z"/></svg>',
  lamp: '<svg viewBox="0 0 24 24"><path d="M12 4c3.9 0 7 2.8 7 6.3 0 2.2-1.2 4.1-3.1 5.2V18a2 2 0 0 1-2 2h-3.8a2 2 0 0 1-2-2v-2.5C6.2 14.4 5 12.5 5 10.3 5 6.8 8.1 4 12 4Zm-1.8 16h3.6v1h-3.6v-1Z"/></svg>',
  hud: '<svg viewBox="0 0 24 24"><path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4H4V6Zm0 8h7v6H6a2 2 0 0 1-2-2v-4Zm9 0h7v4a2 2 0 0 1-2 2h-5v-6Z"/></svg>',
  road: '<svg viewBox="0 0 24 24"><path d="M10 3h4l2 18h-3l-.5-4h-1L10 21H7l3-18Zm1.3 10h1.4l-.7-6-.7 6Z"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M12 5a7 7 0 1 1-6.6 9.2h2.2A5 5 0 1 0 8 8.8L10.5 11H4V4.5L6.6 7A8.9 8.9 0 0 1 12 5Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7V5Zm6 0h4v14h-4V5Z"/></svg>',
  menu: '<svg viewBox="0 0 24 24"><path d="M5 7h14v2H5V7Zm0 5h14v2H5v-2Zm0 5h14v2H5v-2Z"/></svg>',
  audio: '<svg viewBox="0 0 24 24"><path d="M5 10h4l5-4v12l-5-4H5v-4Zm11.5 2a4.5 4.5 0 0 0-2-3.7v7.4a4.5 4.5 0 0 0 2-3.7Z"/></svg>'
};

export class UIManager {
  constructor({
    container,
    controls,
    onCamera,
    onWeather,
    onQuality,
    onGyro,
    onPause,
    onMute,
    onHeadlight,
    onAutopilot,
    onHudToggle,
    onRefuel,
    onReturnRoad,
    onRestart,
    onMenu,
    onStartRide,
    onContinueRide
  }) {
    this.controls = controls;
    this.compactQuery = window.matchMedia('(max-width: 900px), (pointer: coarse)');

    this.root = document.createElement('div');
    this.root.className = 'hud';
    container.appendChild(this.root);

    this.topBar = document.createElement('div');
    this.topBar.className = 'top-bar';
    this.root.appendChild(this.topBar);

    this.controlsBar = document.createElement('div');
    this.controlsBar.className = 'action-bar';
    this.topBar.appendChild(this.controlsBar);

    this.statsPanel = document.createElement('div');
    this.statsPanel.className = 'stats-panel';
    this.topBar.appendChild(this.statsPanel);

    this.telemetry = document.createElement('div');
    this.telemetry.className = 'telemetry-card';
    this.statsPanel.appendChild(this.telemetry);

    this.speed = document.createElement('div');
    this.speed.className = 'speed-card speed-card-circle';
    this.topBar.appendChild(this.speed);

    this.gaugeRing = document.createElement('div');
    this.gaugeRing.className = 'gauge-ring';
    this.gaugeCenter = document.createElement('div');
    this.gaugeCenter.className = 'gauge-center';
    this.speedEyebrow = document.createElement('span');
    this.speedEyebrow.className = 'eyebrow';
    this.speedEyebrow.textContent = 'Speed';
    this.speedValue = document.createElement('strong');
    this.speedUnit = document.createElement('span');
    this.speedUnit.className = 'gauge-unit';
    this.speedUnit.textContent = 'km/h';
    this.speedRpm = document.createElement('span');
    this.speedRpm.className = 'gauge-rpm';
    this.gaugeCenter.append(this.speedEyebrow, this.speedValue, this.speedUnit, this.speedRpm);
    this.gaugeScale = document.createElement('div');
    this.gaugeScale.className = 'gauge-scale';
    ['0', '120', '240'].forEach((label) => {
      const mark = document.createElement('span');
      mark.textContent = label;
      this.gaugeScale.appendChild(mark);
    });
    this.gaugeRing.append(this.gaugeCenter, this.gaugeScale);
    this.clusterReadout = document.createElement('div');
    this.clusterReadout.className = 'cluster-readout';
    this.rpmPill = document.createElement('span');
    this.rpmPill.className = 'readout-pill';
    this.boostPill = document.createElement('span');
    this.boostPill.className = 'readout-pill readout-pill-accent';
    this.moneyPill = document.createElement('span');
    this.moneyPill.className = 'readout-pill readout-pill-money';
    this.clusterReadout.append(this.rpmPill, this.boostPill, this.moneyPill);
    this.nitroMeter = document.createElement('span');
    this.nitroMeter.className = 'nitro-meter';
    this.nitroMeterBar = document.createElement('span');
    this.nitroMeter.appendChild(this.nitroMeterBar);
    this.fuelMeter = document.createElement('span');
    this.fuelMeter.className = 'fuel-meter';
    this.fuelMeterBar = document.createElement('span');
    this.fuelMeter.appendChild(this.fuelMeterBar);
    this.speed.append(this.gaugeRing, this.clusterReadout, this.nitroMeter, this.fuelMeter);
    this.lastMoney = 0;
    this.lastFuel = 1;

    this.status = document.createElement('div');
    this.status.className = 'status-row';
    this.root.appendChild(this.status);

    this.cameraButton = createIconButton('Camera', 'hud-button hud-icon-button', ICONS.cam);
    this.weatherButton = createIconButton('Weather', 'hud-button hud-icon-button', ICONS.sky);
    this.qualityButton = createIconButton('Graphics Detail', 'hud-button hud-icon-button', ICONS.fx);
    this.gyroButton = createIconButton('Gyro Steering', 'hud-button hud-icon-button hud-toggle-button', ICONS.gyro, 'Gyro');
    this.refuelButton = createIconButton('Refuel (Spend money)', 'hud-button hud-icon-button hud-toggle-button', ICONS.fuel, 'Fuel');
    this.headlightButton = createIconButton('Headlight Auto', 'hud-button hud-icon-button', ICONS.lamp);
    this.autopilotButton = createIconButton('Autopilot', 'hud-button hud-icon-button hud-toggle-button hud-button-accent', ICONS.auto, 'Auto');
    this.hudButton = createIconButton('Toggle HUD', 'hud-button hud-icon-button', ICONS.hud);
    this.returnButton = createIconButton('Return To Road', 'hud-button hud-icon-button', ICONS.road);
    this.restartButton = createIconButton('Restart Ride', 'hud-button hud-icon-button', ICONS.reset);
    this.pauseButton = createIconButton('Pause Ride', 'hud-button hud-icon-button', ICONS.pause);
    this.menuButton = createIconButton('Menu', 'hud-button hud-icon-button', ICONS.menu);
    this.muteButton = createIconButton('Audio', 'hud-button hud-icon-button', ICONS.audio);
    this.controlsBar.append(
      this.cameraButton,
      this.weatherButton,
      this.qualityButton,
      this.gyroButton,
      this.refuelButton,
      this.headlightButton,
      this.autopilotButton,
      this.hudButton,
      this.returnButton,
      this.restartButton,
      this.pauseButton,
      this.menuButton,
      this.muteButton
    );

    this.cameraButton.addEventListener('click', onCamera);
    this.weatherButton.addEventListener('click', onWeather);
    this.qualityButton.addEventListener('click', onQuality);
    this.gyroButton.addEventListener('click', onGyro);
    this.refuelButton.addEventListener('click', onRefuel);
    this.headlightButton.addEventListener('click', onHeadlight);
    this.autopilotButton.addEventListener('click', onAutopilot);
    this.hudButton.addEventListener('click', onHudToggle);
    this.returnButton.addEventListener('click', onReturnRoad);
    this.restartButton.addEventListener('click', onRestart);
    this.pauseButton.addEventListener('click', onPause);
    this.menuButton.addEventListener('click', onMenu);
    this.muteButton.addEventListener('click', onMute);

    const rideTimeRow = createInfoRow('Ride Time');
    const distanceRow = createInfoRow('Distance');
    const bestRow = createInfoRow('Best');
    this.rideTimeValue = rideTimeRow.valueNode;
    this.distanceValue = distanceRow.valueNode;
    this.bestValue = bestRow.valueNode;
    this.telemetry.append(rideTimeRow.row, distanceRow.row, bestRow.row);

    this.touchControls = document.createElement('div');
    this.touchControls.className = 'touch-controls';
    container.appendChild(this.touchControls);

    this.touchSteer = document.createElement('div');
    this.touchSteer.className = 'touch-cluster touch-steer';
    this.touchDrive = document.createElement('div');
    this.touchDrive.className = 'touch-cluster touch-drive';
    this.touchControls.append(this.touchSteer, this.touchDrive);

    this.leftButton = createPadButton('Left', 'Steer', 'touch-button touch-button-steer');
    this.rightButton = createPadButton('Right', 'Steer', 'touch-button touch-button-steer');
    this.touchSteer.append(this.leftButton, this.rightButton);

    this.accelButton = createPadButton('Accel', 'Go', 'touch-button touch-button-drive accent');
    this.brakeButton = createPadButton('Brake', 'Slow', 'touch-button touch-button-drive');
    this.nitroButton = createPadButton('Nitro', 'Boost', 'touch-button touch-button-drive accent-secondary');
    this.returnTouchButton = createPadButton('Road', 'Reset', 'touch-button touch-button-utility');
    this.autopilotTouchButton = createPadButton('Auto', 'Pilot', 'touch-button touch-button-utility hud-button-accent');
    this.hudTouchButton = createPadButton('HUD', 'View', 'touch-button touch-button-utility');
    this.refuelTouchButton = createPadButton('Fuel', 'Refill', 'touch-button touch-button-utility');
    this.touchDrive.append(this.brakeButton, this.accelButton, this.nitroButton, this.returnTouchButton, this.autopilotTouchButton, this.hudTouchButton, this.refuelTouchButton);

    bindPress(this.leftButton, () => controls.setTouchButton('left', true), () => controls.setTouchButton('left', false));
    bindPress(this.rightButton, () => controls.setTouchButton('right', true), () => controls.setTouchButton('right', false));
    bindPress(this.accelButton, () => controls.setTouchButton('accelerate', true), () => controls.setTouchButton('accelerate', false));
    bindPress(this.brakeButton, () => controls.setTouchButton('brake', true), () => controls.setTouchButton('brake', false));
    bindPress(this.nitroButton, () => controls.setTouchButton('nitro', true), () => controls.setTouchButton('nitro', false));
    this.returnTouchButton.addEventListener('click', onReturnRoad);
    this.autopilotTouchButton.addEventListener('click', onAutopilot);
    this.hudTouchButton.addEventListener('click', onHudToggle);
    this.refuelTouchButton.addEventListener('click', onRefuel);

    this.welcome = document.createElement('div');
    this.welcome.className = 'welcome-screen';
    container.appendChild(this.welcome);

    const card = document.createElement('div');
    card.className = 'welcome-card';
    this.welcome.appendChild(card);

    const title = document.createElement('h1');
    title.textContent = 'Endless Moto Roads';
    const subtitle = document.createElement('p');
    subtitle.className = 'welcome-copy';
    subtitle.textContent = 'Choose your road style, weather, traffic, and graphics before heading into hills, riverside roads, and drifting town highways.';
    card.append(title, subtitle);

    this.recordBox = document.createElement('div');
    this.recordBox.className = 'record-box';
    card.appendChild(this.recordBox);

    this.routeSelect = createSelect([
      { value: 'random', label: 'Random Adventure' },
      { value: 'hill-road', label: 'Hill Road' },
      { value: 'river-run', label: 'River Run' },
      { value: 'town-run', label: 'Town Cruise' },
      { value: 'open-highway', label: 'Open Highway' },
      { value: 'mountain-pass', label: 'Mountain Pass' },
      { value: 'coastal-road', label: 'Coastal Road' }
    ]);
    this.weatherSelect = createSelect([
      { value: 'auto', label: 'Auto Weather' },
      { value: 'sunny', label: 'Sunny' },
      { value: 'rain', label: 'Rain' },
      { value: 'fog', label: 'Fog' },
      { value: 'snow', label: 'Snow' }
    ]);
    this.qualitySelect = createSelect([
      { value: 'high', label: 'High Graphics' },
      { value: 'low', label: 'Mobile / Low' }
    ]);
    this.autopilotSelect = createSelect([
      { value: 'off', label: 'Autopilot Off' },
      { value: 'on', label: 'Autopilot On' }
    ]);
    this.gyroSelect = createSelect([
      { value: 'off', label: 'Gyro Off' },
      { value: 'on', label: 'Gyro On' }
    ]);
    this.trafficSelect = createSelect([
      { value: 'off', label: 'No Traffic' },
      { value: 'low', label: 'Low Traffic' },
      { value: 'medium', label: 'Medium Traffic' },
      { value: 'high', label: 'Heavy Traffic' }
    ]);
    this.gameModeSelect = createSelect([
      { value: 'free-run', label: 'Free Run Mode' },
      { value: 'challenge', label: 'Challenge Mode' }
    ]);

    const fields = document.createElement('div');
    fields.className = 'menu-grid';
    fields.append(
      createField('Route Type', this.routeSelect),
      createField('Weather', this.weatherSelect),
      createField('Graphics', this.qualitySelect),
      createField('Autopilot', this.autopilotSelect),
      createField('Gyro Steering', this.gyroSelect),
      createField('Traffic', this.trafficSelect),
      createField('Game Mode', this.gameModeSelect)
    );
    card.appendChild(fields);

    this.menuTips = document.createElement('div');
    this.menuTips.className = 'menu-tips';
    this.menuTips.innerHTML = `
      <span>T: return to road</span>
      <span>U: autopilot</span>
      <span>Y: restart ride</span>
      <span>C: camera switch</span>
      <span>Shift: nitro boost</span>
    `;
    card.appendChild(this.menuTips);

    const actions = document.createElement('div');
    actions.className = 'welcome-actions';
    card.appendChild(actions);

    this.startButton = createButton('Start New Ride', 'primary-button');
    this.continueButton = createButton('Continue Ride', 'secondary-button');
    actions.append(this.startButton, this.continueButton);

    this.startButton.addEventListener('click', () => onStartRide(this.readPresetValues()));
    this.continueButton.addEventListener('click', onContinueRide);
  }

  readPresetValues() {
    return {
      routeProfile: this.routeSelect.value,
      weatherMode: this.weatherSelect.value,
      quality: this.qualitySelect.value,
      trafficDensity: this.trafficSelect.value,
      gameMode: this.gameModeSelect.value,
      autopilot: this.autopilotSelect.value === 'on',
      gyroSteer: this.gyroSelect.value === 'on'
    };
  }

  syncMenu({ settings, records, hasActiveRun }) {
    this.routeSelect.value = settings.routeProfile;
    this.weatherSelect.value = settings.weatherMode;
    this.qualitySelect.value = settings.quality;
    this.autopilotSelect.value = settings.autopilot ? 'on' : 'off';
    this.gyroSelect.value = settings.gyroSteer ? 'on' : 'off';
    this.trafficSelect.value = settings.trafficDensity;
    this.gameModeSelect.value = settings.gameMode || 'free-run';
    this.continueButton.style.display = hasActiveRun ? 'inline-flex' : 'none';
    this.recordBox.innerHTML = `
      <div><span>Best Time</span><strong>${formatTime(records.bestTime)}</strong></div>
      <div><span>Best Distance</span><strong>${records.bestDistance.toFixed(2)} km</strong></div>
      <div><span>Last Ride</span><strong>${formatTime(records.lastTime)} / ${records.lastDistance.toFixed(2)} km</strong></div>
    `;
  }

  setWelcomeVisible(visible) {
    this.welcome.classList.toggle('hidden', !visible);
  }

  setHudVisible(visible) {
    this.root.classList.toggle('hud-collapsed', !visible);
  }

  update({
    speedKmh,
    biome,
    routePreset,
    weather,
    cameraMode,
    quality,
    paused,
    headlightMode,
    nitro,
    rpm,
    rpmNormalized,
    muted,
    autopilot,
    gyroSteer,
    gameMode,
    showHud,
    currentTime,
    currentDistance,
    bestTime,
    bestDistance,
    trafficDensity,
    onRoadAssist,
    fuel,
    money,
    fuelOut
  }) {
    const gaugeAngle = `${(rpmNormalized * 270).toFixed(1)}deg`;
    this.gaugeRing.style.setProperty('--gauge', gaugeAngle);
    this.speedValue.textContent = String(Math.round(speedKmh));
    this.speedRpm.textContent = `${Math.round(rpm)} rpm`;
    this.rpmPill.textContent = `RPM ${Math.round(rpm)}`;
    this.boostPill.textContent = `Boost ${Math.round(nitro * 100)}%`;
    this.moneyPill.textContent = `$${Math.round(money || 0)}`;
    this.nitroMeterBar.style.width = `${Math.round(nitro * 100)}%`;
    this.fuelMeterBar.style.width = `${Math.round((fuel ?? 1) * 100)}%`;
    this.fuelMeter.classList.toggle('is-empty', Boolean(fuelOut));

    if (gameMode === 'challenge') {
      const nextMoney = Math.round(money || 0);
      if (nextMoney !== this.lastMoney) {
        this.moneyPill.classList.remove('is-pulse');
        // restart animation
        void this.moneyPill.offsetWidth;
        this.moneyPill.classList.add('is-pulse');
        this.lastMoney = nextMoney;
      }
      const nextFuel = fuel ?? 1;
      if (nextFuel > this.lastFuel + 0.02) {
        this.fuelMeter.classList.remove('is-pulse');
        void this.fuelMeter.offsetWidth;
        this.fuelMeter.classList.add('is-pulse');
      }
      this.lastFuel = nextFuel;
    }

    this.rideTimeValue.textContent = formatTime(currentTime);
    this.distanceValue.textContent = `${currentDistance.toFixed(2)} km`;
    this.bestValue.textContent = `${formatTime(bestTime)} / ${bestDistance.toFixed(2)} km`;

    this.status.replaceChildren();
    this.pauseButton.setAttribute('aria-label', paused ? 'Resume Ride' : 'Pause Ride');
    this.pauseButton.title = paused ? 'Resume Ride' : 'Pause Ride';
    this.pauseButton.dataset.tooltip = paused ? 'Resume Ride' : 'Pause Ride';
    const headlightLabel = headlightMode === 'on' ? 'Headlight On' : headlightMode === 'off' ? 'Headlight Off' : 'Headlight Auto';
    this.headlightButton.setAttribute('aria-label', headlightLabel);
    this.headlightButton.title = headlightLabel;
    this.headlightButton.dataset.tooltip = headlightLabel;
    this.headlightButton.classList.toggle('is-active', headlightMode !== 'off');

    const gyroAvailable = this.compactQuery.matches && typeof window.DeviceOrientationEvent !== 'undefined';
    this.gyroButton.style.display = gyroAvailable ? 'flex' : 'none';
    this.gyroButton.setAttribute('aria-label', gyroSteer ? 'Gyro Steering On' : 'Gyro Steering Off');
    this.gyroButton.title = gyroSteer ? 'Gyro Steering On' : 'Gyro Steering Off';
    this.gyroButton.dataset.tooltip = gyroSteer ? 'Gyro Steering On' : 'Gyro Steering Off';
    this.gyroButton.classList.toggle('is-active', gyroSteer);
    const gyroText = this.gyroButton.querySelector('.icon-button__text');
    if (gyroText) {
      gyroText.textContent = gyroSteer ? 'Gyro On' : 'Gyro';
    }

    const challengeUi = gameMode === 'challenge';
    this.moneyPill.style.display = challengeUi ? 'inline-flex' : 'none';
    this.fuelMeter.style.display = challengeUi ? 'inline-flex' : 'none';
    this.refuelButton.style.display = challengeUi ? 'flex' : 'none';
    this.refuelTouchButton.style.display = challengeUi ? 'flex' : 'none';
    const canRefuel = challengeUi && (money || 0) >= 35 && (fuel ?? 1) < 0.98;
    this.refuelButton.classList.toggle('is-active', canRefuel);
    this.refuelButton.setAttribute('aria-label', canRefuel ? 'Refuel (Spend $35)' : 'Refuel (Need $35)');
    this.refuelButton.title = canRefuel ? 'Refuel (Spend $35)' : 'Refuel (Need $35)';
    this.refuelButton.dataset.tooltip = canRefuel ? 'Refuel (Spend $35)' : 'Refuel (Need $35)';

    this.autopilotButton.style.display = gameMode === 'challenge' ? 'none' : 'flex';
    this.autopilotTouchButton.style.display = gameMode === 'challenge' ? 'none' : 'flex';

    this.autopilotButton.setAttribute('aria-label', autopilot ? 'Autopilot On' : 'Autopilot Off');
    this.autopilotButton.title = autopilot ? 'Autopilot On' : 'Autopilot Off';
    this.autopilotButton.dataset.tooltip = autopilot ? 'Autopilot On' : 'Autopilot Off';
    this.autopilotButton.classList.toggle('is-active', autopilot);
    const autopilotText = this.autopilotButton.querySelector('.icon-button__text');
    if (autopilotText) {
      autopilotText.textContent = autopilot ? 'Auto On' : 'Auto';
    }
    this.muteButton.setAttribute('aria-label', muted ? 'Audio Off' : 'Audio On');
    this.muteButton.title = muted ? 'Audio Off' : 'Audio On';
    this.muteButton.dataset.tooltip = muted ? 'Audio Off' : 'Audio On';
    this.hudButton.setAttribute('aria-label', showHud ? 'Hide HUD' : 'Show HUD');
    this.hudButton.title = showHud ? 'Hide HUD' : 'Show HUD';
    this.hudButton.dataset.tooltip = showHud ? 'Hide HUD' : 'Show HUD';
    setPadButtonText(this.autopilotTouchButton, autopilot ? 'Auto On' : 'Auto', 'Pilot');
    setPadButtonText(this.hudTouchButton, showHud ? 'Hide HUD' : 'Show HUD', 'View');
  }
}
