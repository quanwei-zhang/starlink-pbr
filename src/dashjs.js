import { createPbr, PBR_DEFAULTS } from "./pbr.js";

/**
 * Connect PBR to an initialized dash.js 4.7.4 live player.
 * The player should already be using the configured base live-delay target.
 */
export function createDashJsPbr(player, options = {}) {
  const step = createPbr(options);
  let appliedLiveDelayTargetSeconds = options.baseDelaySeconds ?? PBR_DEFAULTS.baseDelaySeconds;

  return function updateFromForecasts(forecasts, elapsedSeconds = 1) {
    const representations = player.getBitrateInfoListFor("video") ?? [];
    const bitrates = representations.map(({ bitrate }) => bitrate);
    const quality = Math.max(0, Math.min(bitrates.length - 1, player.getQualityFor("video")));
    const decision = step({
      forecasts,
      bufferSeconds: player.getBufferLength("video"),
      bitrate: bitrates[quality],
      topBitrate: Math.max(...bitrates),
      elapsedSeconds
    });

    const { liveDelayTargetSeconds } = decision;
    if (Math.abs(liveDelayTargetSeconds - appliedLiveDelayTargetSeconds) >= 0.01) {
      player.updateSettings({ streaming: { delay: { liveDelay: liveDelayTargetSeconds } } });
      appliedLiveDelayTargetSeconds = liveDelayTargetSeconds;
    }

    return { ...decision, appliedLiveDelayTargetSeconds };
  };
}
