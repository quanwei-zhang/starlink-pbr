import assert from "node:assert/strict";
import test from "node:test";
import { createDashJsPbr } from "../src/dashjs.js";
import { createPbr } from "../src/pbr.js";

const bitrate = 2_000_000;
const topRepresentation = { bitrate, topBitrate: bitrate };

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-12, "expected " + expected + ", got " + actual);
}

test("uses the isotonic cumulative loss before computing the reserve", () => {
  const update = createPbr();
  const result = update({
    ...topRepresentation,
    forecasts: { 10: 0.2, 5: 0.7 },
    bufferSeconds: 6
  });
  // The forecasts become 3.5 s and 2 s of loss, which pool to 2.75 s.
  close(result.reserveSeconds, 0.25);
  close(result.liveDelayTargetSeconds, 10.25);
});

test("limits short-horizon requests and accounts for the selected bitrate", () => {
  const updateAtTop = createPbr();
  const updateAtLower = createPbr();
  const input = {
    forecasts: { 5: 0.4, 10: null },
    bufferSeconds: 3.5,
    topBitrate: bitrate
  };

  close(updateAtTop({ ...input, bitrate }).reserveSeconds, 0.5);
  close(updateAtLower({ ...input, bitrate: 1_000_000 }).reserveSeconds, 0);
});

test("caps reserve, releases at the configured rate, and holds for missing forecasts", () => {
  const update = createPbr();
  const input = { ...topRepresentation, bufferSeconds: 6 };
  close(update({ ...input, forecasts: { 30: 1 } }).reserveSeconds, 2);
  close(update({ ...input, forecasts: { 30: 0 }, elapsedSeconds: 2 }).reserveSeconds, 1.8);
  close(update({ ...input, forecasts: { 10: null, 20: NaN }, elapsedSeconds: 3 }).reserveSeconds, 1.8);
  close(update({ ...input, forecasts: { 30: 0 } }).liveDelayTargetSeconds, 11.7);
});

test("updates only the dash.js live-delay target and respects the 10 ms deadband", () => {
  let bufferSeconds = 3.495;
  const calls = [];
  const player = {
    getBitrateInfoListFor: () => [{ bitrate }],
    getQualityFor: () => 0,
    getBufferLength: () => bufferSeconds,
    updateSettings: (settings) => calls.push(settings)
  };
  const update = createDashJsPbr(player);
  close(update({ 5: 0 }).appliedLiveDelayTargetSeconds, 10);
  assert.equal(calls.length, 0);

  bufferSeconds = 3.4;
  close(update({ 5: 0 }).appliedLiveDelayTargetSeconds, 10.1);
  close(update({ 5: null }).appliedLiveDelayTargetSeconds, 10.1);
  assert.deepEqual(calls, [{ streaming: { delay: { liveDelay: 10.1 } } }]);
});
