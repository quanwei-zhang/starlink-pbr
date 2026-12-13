import { createPbr } from "../src/pbr.js";

const update = createPbr();
const clear = { 5: 0, 10: 0, 20: 0, 30: 0 };
const timeline = [
  { event: "Degradation forecast", bufferSeconds: 2.3, forecasts: { 5: 0.4, 10: 0.35, 20: 0.3, 30: 0.3 } },
  { event: "Forecast clears", bufferSeconds: 5, forecasts: clear },
  { event: "Forecast unavailable", bufferSeconds: 5, forecasts: {} },
  { event: "Forecast resumes", bufferSeconds: 5, forecasts: clear }
];

console.table(timeline.map(({ event, bufferSeconds, forecasts }, second) => {
  const { reserveSeconds, liveDelayTargetSeconds } = update({
    forecasts,
    bufferSeconds,
    bitrate: 2_000_000,
    topBitrate: 2_000_000
  });
  return {
    second,
    event,
    "reserve (s)": reserveSeconds.toFixed(2),
    "live-delay target (s)": liveDelayTargetSeconds.toFixed(2)
  };
}));
