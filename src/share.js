export async function shareScore(score) {
  const username = localStorage.getItem('ridetrailx_username') || 'A Hero Rider';
  const nameLabel = username.length > 15 ? username.substring(0, 12) + '...' : username;
  const distanceStr = parseFloat(score).toFixed(2);
  
  const shareTitle = 'RideTrailX - My Record Run! 🏍️';
  const shareText = `🔥 LOOK AT THIS! ${nameLabel} just crushed ${distanceStr}km in RideTrailX! 🏁\n\nCan you beat this record? 🏍️💨\n\nPlay now: https://www.ridetrailx.com/\n#RideTrailX #Motorcycle #Speedrun`;
  
  const canvas = document.querySelector('canvas');
  if (!canvas) {
    fallbackShare(shareText);
    return;
  }

  try {
    const cardBlob = await generateSocialCard(canvas, distanceStr, nameLabel);
    if (!cardBlob || !navigator.share) {
      fallbackShare(shareText);
      return;
    }

    const file = new File([cardBlob], `RideTrailX_${distanceStr}km.png`, { type: 'image/png' });
    await navigator.share({
      title: shareTitle,
      text: shareText,
      files: [file]
    });
  } catch (err) {
    console.warn("Enhanced share failed, falling back", err);
    fallbackShare(shareText);
  }
}

async function generateSocialCard(glCanvas, score, username) {
  return new Promise((resolve) => {
    const width = glCanvas.width;
    const height = glCanvas.height;
    
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const ctx = offscreen.getContext('2d');

    // 1. Draw the game snapshot
    ctx.drawImage(glCanvas, 0, 0);

    // 2. Add a professional bottom gradient/overlay for readability
    const gradientHeight = height * 0.28;
    const gradient = ctx.createLinearGradient(0, height - gradientHeight, 0, height);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0)');
    gradient.addColorStop(0.4, 'rgba(0, 0, 0, 0.6)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0.85)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, height - gradientHeight, width, gradientHeight);

    // 3. Draw Branding "RideTrailX"
    const padding = width * 0.05;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 15;
    
    // Brand Logo Style
    ctx.fillStyle = '#f97316'; // Orange
    ctx.font = `bold ${Math.round(height * 0.07)}px system-ui, sans-serif`;
    ctx.fillText('RIDETRAILX', padding, height - padding * 2.8);
    
    // 4. Draw Stats "Distance: X.XX km"
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(height * 0.05)}px system-ui, sans-serif`;
    ctx.fillText(`${score} KM REACHED`, padding, height - padding * 1.5);

    // 5. User attribution
    ctx.font = `italic ${Math.round(height * 0.03)}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(`Pilot: ${username}`, padding, height - padding * 0.8);

    // 6. Signature accent line
    ctx.fillStyle = '#f97316';
    ctx.fillRect(padding, height - padding * 0.6, width * 0.15, height * 0.008);

    offscreen.toBlob(resolve, 'image/png');
  });
}

function fallbackShare(text) {
  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  window.open(whatsappUrl, '_blank');
}
