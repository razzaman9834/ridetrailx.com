const TAU = Math.PI * 2;

function hash(seed, x, y = 0, z = 0) {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 13.37) * 43758.5453123;
  return value - Math.floor(value);
}

// 1. IMPROVED FADE: Upgraded to Ken Perlin's "Quintic" curve for maximum smoothness.
function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Helper: Calculates random slopes (gradients) for 1D noise
function grad1D(seed, ix, x) {
  const h = hash(seed, ix) * 2 - 1;
  return (x - ix) * h;
}

// Helper: Calculates random direction vectors (gradients) for 2D noise
function grad2D(seed, ix, iy, x, y) {
  const randomAngle = hash(seed, ix, iy) * TAU;
  const dx = x - ix;
  const dy = y - iy;
  return dx * Math.cos(randomAngle) + dy * Math.sin(randomAngle);
}

export class NoiseGenerator {
  constructor(seed = 12345) {
    this.seed = seed;
  }

  // Uses Gradient (Perlin) Noise instead of Value Noise
  value1D(x) {
    const x0 = Math.floor(x);
    const x1 = x0 + 1;
    const t = fade(x - x0);

    const a = grad1D(this.seed, x0, x);
    const b = grad1D(this.seed, x1, x);

    return lerp(a, b, t) * 2; // Scaled to keep output roughly between -1 and 1
  }

  // Uses Gradient (Perlin) Noise instead of Value Noise
  value2D(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = x0 + 1;
    const y1 = y0 + 1;

    const tx = fade(x - x0);
    const ty = fade(y - y0);

    const a = grad2D(this.seed, x0, y0, x, y);
    const b = grad2D(this.seed, x1, y0, x, y);
    const c = grad2D(this.seed, x0, y1, x, y);
    const d = grad2D(this.seed, x1, y1, x, y);

    return lerp(lerp(a, b, tx), lerp(c, d, tx), ty) * 1.4; // Scaled to roughly -1 to 1
  }

  // Set defaults to 1 octave for maximum smoothness (no jagged details)
  fractal1D(x, octaves = 1, persistence = 0.01, lacunarity = 2) {
    let amplitude = 1;
    let frequency = 1;
    let total = 0;
    let weight = 0;

    for (let i = 0; i < octaves; i += 1) {
      total += this.value1D(x * frequency) * amplitude;
      weight += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return total / weight;
  }

  // Set defaults to 1 octave for maximum smoothness
  fractal2D(x, y, octaves = 1, persistence = 0.01, lacunarity = 2) {
    let amplitude = 1;
    let frequency = 1;
    let total = 0;
    let weight = 0;

    for (let i = 0; i < octaves; i += 1) {
      total += this.value2D(x * frequency, y * frequency) * amplitude;
      weight += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }

    return total / weight;
  }

  // Heavily dampened output for a barely noticeable, ultra-smooth effect
  ribbon(z, scaleA, scaleB, magnitude) {
    return (
      // 1. Octaves forced to 1.
      // 2. Multipliers slashed to 0.1 (10%) and 0.05 (5%) to make it barely move.
      this.fractal1D(z * scaleA + 24.13, 1, 0.01, 2.0) * (magnitude * 0.1) +
      this.fractal1D(z * scaleB - 51.7, 1, 0.01, 2.0) * (magnitude * 0.05)
    );
  }
}

export function polarNoise(angle, radius, seed = 11) {
  return hash(seed, Math.cos(angle) * radius, Math.sin(angle) * radius) * TAU;
}