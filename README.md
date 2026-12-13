# Starlink PBR

**Predictive Buffer Reserve (PBR)** helps low-latency live video players
prepare for drops in network service. When a forecast signals a shortfall,
PBR temporarily raises the live-delay target so the player can build reserve.
The player continues to control bitrate selection and playback rate.

The repository includes a dependency-free JavaScript controller, a dash.js
adapter, and a synthetic replay example.

## Quick start

Use Node.js 20 or later.

```sh
npm run demo
npm test
```

The demo shows the reserve rising when degradation is forecast, falling when
the forecast clears, and holding while forecasts are unavailable.

## Use the controller

```js
import { createPbr } from "./src/pbr.js";

const update = createPbr();
const { reserveSeconds, liveDelayTargetSeconds } = update({
  forecasts: { 5: 0.30, 10: 0.24, 20: 0.19, 30: 0.15 },
  bufferSeconds: 3.5,
  bitrate: 1_013_000,
  topBitrate: 2_025_000
});
```

Create one controller per playback session. Each forecast key is a horizon in
seconds. Its value is the **calibrated fraction of service missing** over that
horizon, relative to the top representation bitrate. For example,
`{ 5: 0.30 }` represents 1.5 equivalent seconds of full service loss. Omit a
horizon or use `null` if its forecast is unavailable. Use the same units for
both bitrates.

PBR projects cumulative loss across available horizons onto a nondecreasing
sequence, converts it into a playback shortfall at the currently selected
bitrate, and subtracts the available buffer from the shortfall plus a safety
buffer. It caps each request by how much slowing playback could bank over
that horizon. Increases to the reserve target take effect immediately, and
decreases are rate limited.

The paper uses 5, 10, 20, and 30 s horizons and one update per second. The
defaults are a 10 s base live-delay target, a 3.5 s safety buffer, a 2 s reserve
cap, a 0.90× minimum playback rate, and a release rate of 0.1 s per second.
Pass `elapsedSeconds` for a different update interval.

## Connect dash.js

`src/dashjs.js` adapts an existing dash.js 4.7.4 live player. Configure the
player’s base live delay and enable its native live catch-up with a minimum
playback rate that matches the PBR configuration. After stream initialization,
call the adapter once per tick with the current forecast snapshot.

```js
import { createDashJsPbr } from "./src/dashjs.js";

const updatePlayer = createDashJsPbr(player);
updatePlayer({ 5: 0.30, 10: 0.24, 20: 0.19, 30: 0.15 });
```

The adapter reads the current video buffer and selected quality, and changes
only `streaming.delay.liveDelay`. It applies target changes of at least 10 ms
and returns both the computed and last applied targets, in seconds.

## Citation

If you use this implementation in your research, please consider citing our paper.
The BibTeX entry is also available in [citation.bib](citation.bib).

```bibtex
@inproceedings{zhang2027seeing,
  author    = {Zhang, Quanwei and Zhao, Jinwei and Pan, Jianping},
  title     = {Seeing the Road Ahead: Environment-Aware Proactive Video Streaming over Mobile {Starlink}},
  booktitle = {Proceedings of the IEEE International Conference on Computer Communications (INFOCOM)},
  year      = {2027}
}
```
