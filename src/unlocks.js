// Simple mock configuration for unlocking systems based on score.

export function checkUnlocks(score) {
  // If score is greater than 10km, unlock something
  if (score >= 10.0) {
    if (!localStorage.getItem('ridetrailx_unlock_pro')) {
      localStorage.setItem('ridetrailx_unlock_pro', 'true');
      showUnlockNotification('Achievement Unlocked: Pro Rider! (10km)');
    }
  }

  // If score is greater than 50km
  if (score >= 50.0) {
    if (!localStorage.getItem('ridetrailx_unlock_master')) {
      localStorage.setItem('ridetrailx_unlock_master', 'true');
      showUnlockNotification('Achievement Unlocked: Master Rider! (50km)');
    }
  }

  if (score >= 100.0) {
    if (!localStorage.getItem('ridetrailx_unlock_legend')) {
      localStorage.setItem('ridetrailx_unlock_legend', 'true');
      showUnlockNotification('Achievement Unlocked: Legend Rider! (100km)');
    }
  }
}

function showUnlockNotification(message) {
  const notif = document.createElement('div');
  notif.style.position = 'absolute';
  notif.style.top = '20px';
  notif.style.left = '50%';
  notif.style.transform = 'translateX(-50%)';
  notif.style.background = '#f97316';
  notif.style.color = '#fff';
  notif.style.padding = '12px 24px';
  notif.style.borderRadius = '8px';
  notif.style.fontWeight = 'bold';
  notif.style.zIndex = '99999';
  notif.style.boxShadow = '0 5px 15px rgba(0,0,0,0.5)';
  notif.innerText = message;

  document.body.appendChild(notif);

  setTimeout(() => {
    notif.remove();
  }, 4000);
}
