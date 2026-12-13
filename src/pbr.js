export const PBR_DEFAULTS = Object.freeze({
  baseDelaySeconds: 10,
  safetyBufferSeconds: 3.5,
  maxReserveSeconds: 2,
  minPlaybackRate: 0.90,
  releaseRate: 0.1
});

// Equal-weight isotonic regression by pooling adjacent out-of-order blocks.
function projectIncreasing(values) {
  const blocks = [];
  for (const value of values) {
    blocks.push({ sum: value, count: 1 });
    while (blocks.length > 1) {
      const right = blocks.at(-1);
      const left = blocks.at(-2);
      if (left.sum / left.count <= right.sum / right.count) break;
      left.sum += right.sum;
      left.count += right.count;
      blocks.pop();
    }
  }

  const projected = [];
  for (const { sum, count } of blocks) {
    const mean = sum / count;
    for (let index = 0; index < count; index += 1) {
      projected.push(mean);
    }
  }
  return projected;
}

/**
 * Create a PBR update function for one playback session.
 * Forecast keys are horizon lengths in seconds. Values are calibrated
 * fractions of service missing at the top representation bitrate.
 */
export function createPbr(options = {}) {
  const {
    baseDelaySeconds,
    safetyBufferSeconds,
    maxReserveSeconds,
    minPlaybackRate,
    releaseRate
  } = { ...PBR_DEFAULTS, ...options };

  for (const [name, value] of Object.entries({
    baseDelaySeconds,
    safetyBufferSeconds,
    maxReserveSeconds,
    releaseRate
  })) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(name + " must be a finite, nonnegative number");
    }
  }
  if (!(minPlaybackRate > 0 && minPlaybackRate <= 1 && Number.isFinite(minPlaybackRate))) {
    throw new RangeError("minPlaybackRate must be in (0, 1]");
  }

  let reserveSeconds = 0;
  return function updatePbr({
    forecasts,
    bufferSeconds,
    bitrate,
    topBitrate,
    elapsedSeconds = 1
  }) {
    if (!Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) {
      throw new RangeError("elapsedSeconds must be a finite, nonnegative number");
    }

    const available = Object.entries(forecasts ?? {})
      .map(([horizon, fraction]) => [Number(horizon), fraction])
      .filter(([horizon, fraction]) =>
        Number.isFinite(horizon) && horizon > 0 && Number.isFinite(fraction))
      .sort(([left], [right]) => left - right);

    const hasBitrates = Number.isFinite(bitrate) && bitrate > 0 &&
      Number.isFinite(topBitrate) && topBitrate >= bitrate;

    // Hold the existing request while forecasts or video bitrates are unavailable.
    if (available.length > 0 && hasBitrates) {
      const cumulativeLoss = available.map(([horizon, fraction]) => horizon * fraction);
      const projected = projectIncreasing(cumulativeLoss);
      const buffer = Number.isFinite(bufferSeconds) ? bufferSeconds : 0;

      const horizonReserves = available.map(([horizon], index) => {
        const serviceLoss = Math.max(0, Math.min(projected[index], horizon));
        const deliveredFraction = 1 - serviceLoss / horizon;
        const shortfall = horizon * Math.max(0, 1 - (topBitrate / bitrate) * deliveredFraction);
        const gap = Math.max(0, safetyBufferSeconds + shortfall - buffer);
        return Math.min(gap, (1 - minPlaybackRate) * horizon);
      });

      const desiredReserve = Math.min(maxReserveSeconds, Math.max(...horizonReserves));
      reserveSeconds = Math.max(desiredReserve, reserveSeconds - releaseRate * elapsedSeconds);
    }

    return {
      reserveSeconds,
      liveDelayTargetSeconds: baseDelaySeconds + reserveSeconds
    };
  };
}
