export function showGameOverOverlay(score, bestScore, onShare) {
  const overlay = document.createElement('div');
  overlay.className = 'game-over-overlay';
  overlay.innerHTML = `
    <div class="game-over-card">
      <h2>Run Over!</h2>
      <div class="scores">
        <p>Distance: <strong id="overlay-score-val">${score} km</strong></p>
        <p>Best: <strong id="overlay-best-val">${bestScore} km</strong></p>
      </div>
      <div class="actions">
        <button id="btnShare" class="btn-viral">Challenge Friends</button>
        <button id="btnLeaderboard" class="btn-secondary">Submit / View Leaderboard</button>
        <button id="btnCloseOverlay" class="btn-close">Continue</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  document.getElementById('btnShare').onclick = onShare;
  
  document.getElementById('btnLeaderboard').onclick = () => {
    showSubmitScoreModal(score);
  };

  document.getElementById('btnCloseOverlay').onclick = () => overlay.remove();
}

export function showLeaderboardOverlay(scores) {
  const overlay = document.createElement('div');
  overlay.className = 'game-over-overlay leaderboard-overlay';
  
  let rows = scores.map((s, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${s.username}</td>
      <td>${s.distance.toFixed(2)} km</td>
    </tr>
  `).join('');

  if (scores.length === 0) {
    rows = `<tr><td colspan="3">No scores yet. Be the first!</td></tr>`;
  }

  overlay.innerHTML = `
    <div class="game-over-card leaderboard-card">
      <h2>Top Riders</h2>
      <div class="leaderboard-table-container">
        <table class="leaderboard-table">
          <thead>
            <tr><th>Rank</th><th>Rider</th><th>Distance</th></tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
      <div class="actions" style="margin-top: 15px;">
        <button id="btnCloseLeaderboard" class="btn-close">Close</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  document.getElementById('btnCloseLeaderboard').onclick = () => overlay.remove();
}

export function showSubmitScoreModal(distance) {
  const overlay = document.createElement('div');
  overlay.className = 'game-over-overlay';
  
  const savedName = localStorage.getItem('ridetrailx_username') || '';
  const savedEmail = localStorage.getItem('ridetrailx_email') || '';

  overlay.innerHTML = `
    <div class="submit-score-card">
      <h2>Submit Score</h2>
      <div class="form-group">
        <label>Rider Name</label>
        <input type="text" id="inputUsername" placeholder="e.g. Ghost Rider" value="${savedName}" maxlength="20">
      </div>
      <div class="form-group">
        <label>Email Address</label>
        <input type="email" id="inputEmail" placeholder="e.g. rider@example.com" value="${savedEmail}">
      </div>
      <div class="actions">
        <button id="btnConfirmSubmit" class="btn-submit">Register My Score</button>
        <button id="btnViewOnly" class="btn-premium-secondary">Skip to Top Scores</button>
        <button id="btnCancelSubmit" class="btn-cancel">Return to Menu</button>
      </div>
      <p class="hint">One record per email. Submitting will update your personal best.</p>
    </div>
  `;
  document.body.appendChild(overlay);

  document.getElementById('btnConfirmSubmit').onclick = async () => {
    const name = document.getElementById('inputUsername').value.trim();
    const email = document.getElementById('inputEmail').value.trim();
    
    if (!name || !email) {
      alert("Please enter both name and email.");
      return;
    }

    const { submitScore, fetchLeaderboard } = await import('./leaderboard.js');
    document.getElementById('btnConfirmSubmit').innerText = 'Submitting...';
    
    await submitScore(name, email, distance);
    const scores = await fetchLeaderboard();
    overlay.remove();
    showLeaderboardOverlay(scores);
  };

  document.getElementById('btnViewOnly').onclick = async () => {
    const btn = document.getElementById('btnViewOnly');
    const oldText = btn.innerText;
    btn.innerText = 'Fetching...';
    
    try {
      const { fetchLeaderboard } = await import('./leaderboard.js');
      const scores = await fetchLeaderboard();
      overlay.remove();
      showLeaderboardOverlay(scores);
    } catch (e) {
      btn.innerText = oldText;
      console.error(e);
    }
  };

  document.getElementById('btnCancelSubmit').onclick = () => overlay.remove();
}

export function updateOverlayScore(distance) {
  // Hook for real-time overlay updates if needed
}
