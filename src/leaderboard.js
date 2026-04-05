// The backend URL is assumed to be running on localhost for testing, 
// or replaced with your production URL when deployed.
const LEADERBOARD_API_URL = 'https://api.ridetrailx.com/api';

export async function submitScore(username, email, distance) {
  if (!username || !email) return;

  try {
    const response = await fetch(`${LEADERBOARD_API_URL}/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        email,
        distance: parseFloat(distance)
      })
    });
    if (!response.ok) {
      console.warn('Failed to submit score', response.status);
    } else {
      // Store in local storage for convenience
      localStorage.setItem('ridetrailx_username', username);
      localStorage.setItem('ridetrailx_email', email);
    }
  } catch (err) {
    console.error('Leaderboard submission error:', err);
  }
}

export async function fetchLeaderboard() {
  try {
    const response = await fetch(`${LEADERBOARD_API_URL}/leaderboard`);
    if (!response.ok) return [];
    return await response.json();
  } catch (err) {
    console.error('Leaderboard fetch error:', err);
    return [];
  }
}
