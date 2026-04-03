const TAU = Math.PI * 2;

function hash(seed, x, y = 0, z = 0) {
  const value = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 13.37) * 43758.5453123;
  return value - Math.floor(value);
}

function fade(t) {
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class NoiseGenerator {
  constructor(seed = 12345) {
    this.seed = seed;
  }

  value1D(x) {
    const x0 = Math.floor(x);
    const x1 = x0 + 1;
    const t = fade(x - x0);
    const a = hash(this.seed, x0) * 2 - 1;
    const b = hash(this.seed, x1) * 2 - 1;
    return lerp(a, b, t);
  }

  value2D(x, y) {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = x0 + 1;
    const y1 = y0 + 1;
    const tx = fade(x - x0);
    const ty = fade(y - y0);

    const a = hash(this.seed, x0, y0) * 2 - 1;
    const b = hash(this.seed, x1, y0) * 2 - 1;
    const c = hash(this.seed, x0, y1) * 2 - 1;
    const d = hash(this.seed, x1, y1) * 2 - 1;

    return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
  }

  fractal1D(x, octaves = 4, persistence = 0.5, lacunarity = 2) {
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

  fractal2D(x, y, octaves = 4, persistence = 0.5, lacunarity = 2) {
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

  ribbon(z, scaleA, scaleB, magnitude) {
    return (
      this.fractal1D(z * scaleA + 24.13, 4, 0.58, 2.02) * magnitude +
      this.fractal1D(z * scaleB - 51.7, 3, 0.62, 2.33) * (magnitude * 0.45)
    );
  }
}

export function polarNoise(angle, radius, seed = 11) {
  return hash(seed, Math.cos(angle) * radius, Math.sin(angle) * radius) * TAU;
}
