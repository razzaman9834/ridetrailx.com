import { showGameOverOverlay, updateOverlayScore } from './ui-overlays.js';
import { shareScore } from './share.js';
import { submitScore } from './leaderboard.js';
import { checkUnlocks } from './unlocks.js';

export class GamificationManager {
  constructor(gameApp) {
    this.game = gameApp;
    this.lastDistanceScore = 0;
    this.replayBuffer = []; // lightweight buffer to record ghost runs
    this.isRecording = false;
  }

  init() {
    console.log("Gamification Layer Initialized");
  }

  onGameStart() {
    if (this.game.settings.gameMode === 'free-run') return;

    // Setup challenges
    this.checkDailyChallenge();

    // Start replay buffer tracking
    this.replayBuffer = [];
    this.isRecording = true;
    this.recordReplayWorker();
  }

  onScoreUpdate(distance) {
    if (this.game.settings.gameMode === 'free-run') return;

    // Throttle UI updates or checks to save performance
    if (distance - this.lastDistanceScore > 0.1) { 
      // Example of dynamic challenge update
      if (this.lastDistanceScore < 5 && distance >= 5) {
        this.notifyChallengeProgress("Halfway to 10km Pro Unlock! Keep riding! 🔥");
      }
      this.lastDistanceScore = distance;
      updateOverlayScore(distance);
    }
  }

  onGameOver(runStats, records) {
    this.isRecording = false;

    if (this.game.settings.gameMode === 'free-run') return;

    const finalScore = runStats.distance.toFixed(2);
    const bestScore = records.bestDistance.toFixed(2);
    
    // Analytics hook (if gtag is available globally)
    if (window.gtag) gtag('event', 'game_over', { score: finalScore });

    // Save Replay Buffer to local storage if it's a new personal best
    if (runStats.distance >= records.bestDistance && this.replayBuffer.length > 0) {
      this.saveGhostRun();
    }

    // Show HTML overlay
    showGameOverOverlay(finalScore, bestScore, async (event) => {
      const btn = event.currentTarget;
      const originalText = btn.innerText;
      btn.innerText = 'Preparing... 🏍️';
      try {
        await shareScore(finalScore);
      } finally {
        btn.innerText = originalText;
      }
    });

    // Check unlocks
    checkUnlocks(finalScore);

    // Submit to leaderboard asynchronously
    submitScore(finalScore).catch(console.error);
  }

  // ---- Gamification Extras ---- //

  checkDailyChallenge() {
    const today = new Date().toDateString();
    const lastChallengeDate = localStorage.getItem('ridetrailx_last_challenge_date');
    if (lastChallengeDate !== today) {
      // New daily challenge
      this.notifyChallengeProgress("⭐ Daily Challenge: Reach 8km in one run!");
      localStorage.setItem('ridetrailx_last_challenge_date', today);
    }
  }

  notifyChallengeProgress(msg) {
    const notif = document.createElement('div');
    notif.style.position = 'absolute';
    notif.style.top = '70px';
    notif.style.right = '20px';
    notif.style.background = 'rgba(249, 115, 22, 0.9)';
    notif.style.color = '#fff';
    notif.style.padding = '10px 15px';
    notif.style.borderRadius = '8px';
    notif.style.fontWeight = 'bold';
    notif.style.zIndex = '99999';
    notif.style.animation = 'popIn 0.3s ease-out';
    notif.innerText = msg;
    document.body.appendChild(notif);
    setTimeout(() => notif.remove(), 4000);
  }

  // Safe replay buffer tracker that doesn't impact FPS
  recordReplayWorker() {
    if (!this.isRecording) return;
    if (window.requestIdleCallback) {
      window.requestIdleCallback(() => this.captureSnapshot());
    } else {
      setTimeout(() => this.captureSnapshot(), 500); // 500ms fallback
    }
  }

  captureSnapshot() {
    try {
      // Capture minimal data to recreate a ghost (timestamp, speed, position, heading)
      if (this.game && this.game.bike) {
        this.replayBuffer.push({
          time: this.game.runStats.time,
          pos: { 
            x: this.game.bike.position.x, 
            y: this.game.bike.position.y, 
            z: this.game.bike.position.z 
          },
          heading: this.game.bike.heading,
          speed: this.game.bike.speed
        });
        
        // keep buffer size small to avoid memory bloat on endless runs (store last 60 seconds)
        if (this.replayBuffer.length > 120) {
          this.replayBuffer.shift();
        }
      }
    } catch (e) {
      // ignore silently to prevent loop crashes
    }
    
    // schedule next snapshot in 500ms
    if (this.isRecording) {
      setTimeout(() => this.recordReplayWorker(), 500);
    }
  }

  saveGhostRun() {
    try {
      const serialized = JSON.stringify(this.replayBuffer);
      localStorage.setItem('ridetrailx_ghost_run', serialized);
      console.log('Saved ghost run data');
    } catch (e) {
      console.warn('Failed to save ghost run', e);
    }
  }
}
