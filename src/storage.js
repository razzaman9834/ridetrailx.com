const SETTINGS_KEY = 'endless-bike-world-settings';
const RECORDS_KEY = 'endless-bike-world-records';

export const defaultSettings = {
  quality: 'high',
  cameraMode: 'third-person',
  weatherMode: 'auto',
  routeProfile: 'random',
  trafficDensity: 'medium',
  gameMode: 'free-run',
  autopilot: false,
  gyroSteer: false,
  headlightMode: 'auto',
  showHud: true,
  paused: true,
  muted: false
};

export const defaultRecords = {
  bestTime: 0,
  bestDistance: 0,
  lastTime: 0,
  lastDistance: 0
};

export function loadSettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return { ...defaultSettings, ...parsed };
  } catch (error) {
    return { ...defaultSettings };
  }
}

export function saveSettings(nextSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(nextSettings));
}

export function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}');
    return { ...defaultRecords, ...parsed };
  } catch (error) {
    return { ...defaultRecords };
  }
}

export function saveRecords(nextRecords) {
  localStorage.setItem(RECORDS_KEY, JSON.stringify(nextRecords));
}

export function commitRunToRecords(records, runStats) {
  const nextRecords = {
    bestTime: Math.max(records.bestTime, runStats.time),
    bestDistance: Math.max(records.bestDistance, runStats.distance),
    lastTime: runStats.time,
    lastDistance: runStats.distance
  };
  saveRecords(nextRecords);
  return nextRecords;
}
