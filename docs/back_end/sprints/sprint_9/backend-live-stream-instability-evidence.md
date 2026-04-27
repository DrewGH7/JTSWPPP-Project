# Sprint 9 Backend Live Stream Instability Evidence

## Scope

This document records the current evidence that the remaining Sprint 8 live-stream failures are being driven primarily by upstream source and network instability, not just relay configuration.

Evidence sources used for this checkpoint:

1. Router (IR302) syslog export: `docs/back_end/sprints/sprint_9/syslog-RF3022431414809-2026-04-13T205953.log`
2. IR302 router screenshots from April 13, 2026
3. Railway `media-relay` deploy logs captured during live hero tests

## Current Backend Reading

The relay is healthier than it was before the two FFmpeg changes:

1. removing the timeline-forcing timestamp flags stopped the giant negative-time cascade
2. forcing low-cost H.264 normalization with a fixed GOP made the relay persist longer

However, the remaining failures still point upstream:

1. repeated RTSP control-path errors such as `CSeq ... expected, 0 received`
2. H.264 corruption and concealment during ingest
3. periodic source refusal or interruption
4. repeated physical or logical LAN link flaps on the router
5. unstable cellular radio quality over the same observation window

## Cellular Metrics Aggregation

Extracted from the router syslog `health/cellular` payloads.

Observed sample count:

1. `83` cellular health samples

Observed ranges:

1. `RSRP`: min `-120`, max `-98`
2. `RSRQ`: min `-18`, max `-11`
3. `SINR`: min `-4`, max `6`
4. `RSSI`: min `-87`, max `-69`

Observed poor-signal counts:

1. `RSRP <= -118`: `7` samples
2. `RSRQ <= -16`: `9` samples
3. `SINR <= 0`: `20` samples
4. `SINR < 0`: `10` samples

Observed radio churn:

1. primary band and cell during better periods: `Band 12`, `PCI 132`
2. degraded excursions also appeared on `Band 4 / PCI 228`, `Band 4 / PCI 368`, and `Band 2 / PCI 461`
3. extracted distribution:
   - bands: `12=71`, `4=7`, `2=5`
   - PCI: `132=71`, `461=5`, `368=4`, `228=3`

Representative log references:

1. `syslog-RF3022431414809-2026-04-13T205953.log:69` shows `rsrp=-118`, `sinr=-3`, `band=4`
2. `syslog-RF3022431414809-2026-04-13T205953.log:159` shows `rsrp=-120`, `rsrq=-18`, `sinr=-4`
3. `syslog-RF3022431414809-2026-04-13T205953.log:471` shows `rsrp=-119`, `rsrq=-18`, `sinr=-3`

Why these metrics matter:

1. `RSRP` in the `-118` to `-120` range indicates a weak LTE signal and raises retransmission risk
2. `RSRQ` in the `-16` to `-18` range indicates poor signal quality and congestion or interference
3. `SINR` at `0` or negative means the signal is barely distinguishable from noise, which is consistent with burst loss and corruption
4. RTSP over a degraded cellular first mile is especially sensitive to jitter, burst loss, and stalled control exchanges
5. the observed H.264 corruption and RTSP `CSeq` failures are consistent with this quality profile

## Public Exposure And Inbound Noise

The router currently logs the following public forwards to the camera at `192.168.2.66`:

1. `8080 -> 80`
2. `8081 -> 443`
3. `554 -> 554`
4. `8554 -> 8554`
5. `1935 -> 1935`
6. `8889 -> 8889`

Representative log references:

1. `syslog-RF3022431414809-2026-04-13T205953.log:656`
2. `syslog-RF3022431414809-2026-04-13T205953.log:657`
3. `syslog-RF3022431414809-2026-04-13T205953.log:658`
4. `syslog-RF3022431414809-2026-04-13T205953.log:659`
5. `syslog-RF3022431414809-2026-04-13T205953.log:661`
6. `syslog-RF3022431414809-2026-04-13T205953.log:662`

Observed WAN-side inbound attempts accepted by the router toward the camera:

1. `DPT 80`: `120` hits
2. `DPT 554`: `63` hits
3. `DPT 443`: `29` hits
4. `DPT 1935`: `5` hits
5. `DPT 8889`: `1` hit

Observed sources:

1. `172.20.0.103 -> 80`: `117`
2. `172.20.0.103 -> 554`: `63`
3. `172.20.0.103 -> 443`: `29`
4. `172.20.0.103 -> 1935`: `5`
5. `172.20.6.211 -> 80`: `3`
6. `172.20.0.103 -> 8889`: `1`

Representative log references:

1. `syslog-RF3022431414809-2026-04-13T205953.log:14` shows WAN-side `DPT=554`
2. `syslog-RF3022431414809-2026-04-13T205953.log:23` shows WAN-side `DPT=80`
3. `syslog-RF3022431414809-2026-04-13T205953.log:514` shows WAN-side `DPT=1935`

Why this matters:

1. the current Railway pull design only needs the camera RTSP source
2. exposing extra camera services adds avoidable attack surface
3. repeated WAN-side traffic proves the camera is receiving external connection noise on multiple services
4. even if `172.20.0.103` is the legitimate upstream path, the extra forwards are still unnecessary for the current architecture
5. Reolink devices are known to be less stable when multiple third-party clients or repeated reconnectors hit them directly

## LAN Link Flap Evidence

Observed `Port1` link changes:

1. `18` `Port1 Link Down` events
2. `18` `Port1 Link Up` events

Representative log references:

1. `syslog-RF3022431414809-2026-04-13T205953.log:125`
2. `syslog-RF3022431414809-2026-04-13T205953.log:127`
3. `syslog-RF3022431414809-2026-04-13T205953.log:518`
4. `syslog-RF3022431414809-2026-04-13T205953.log:520`

Why this matters:

1. if the camera is connected to `Port1`, this is direct Layer 1 or Layer 2 instability
2. repeated port flaps can independently interrupt RTSP sessions even when the cellular link is otherwise healthy
3. this must be ruled out before assuming the remaining issue is only relay-side

## QoS State Evidence

The syslog captured both:

1. QoS enabled earlier in the observation window
2. QoS later disabled

Representative log references:

1. `syslog-RF3022431414809-2026-04-13T205953.log:40` shows `qoslimit_enable=1`
2. `syslog-RF3022431414809-2026-04-13T205953.log:560` shows `qoslimit_enable=0`

Why this matters:

1. early stream tests were definitely influenced by active traffic shaping
2. any post-disable test should be evaluated separately from the earlier QoS-on behavior
3. new syslog capture is needed to confirm whether the latest stream tests ran fully under the cleaned-up router state

## Relay-Side Correlation

Railway `media-relay` logs during the same investigation show:

1. the forced-GOP `libx264` path is active
2. the stream can now hold near `1.0x` for a while
3. visible hero delay increases when FFmpeg speed falls below real time
4. corruption windows still show:
   - `CSeq ... expected, 0 received`
   - H.264 decode errors
   - frame duplication climbing while output speed drops
5. once FFmpeg falls behind badly enough, the local RTSP publisher session times out and the supervisor restarts ingest

Why this matters:

1. the relay is no longer the only obvious failure point
2. the player delay now matches ingest instability and re-encode headroom loss
3. this is consistent with a degraded source path feeding corrupted or jittery frames into the relay

## Current Backend Conclusion

The strongest evidence now points to upstream instability coming from one or more of these sources:

1. poor and fluctuating cellular quality
2. possible physical instability on router `Port1`
3. unnecessary public exposure and repeated external traffic to the camera

This does not prove the relay is perfect. It does show that the remaining failures cannot be diagnosed as a pure MediaMTX or HLS tuning problem.

## Latest Progress After Partial Port Reduction

A later controlled test removed part of the camera's public exposure and produced a measurable improvement.

Observed improvement from Railway relay logs:

1. the normalized `libx264` relay path held a session for about `11 minutes`
2. the relay stayed close to real time for long stretches, mostly around `0.99x` to `1.01x`
3. the stream durability was materially better than the earlier `1-3 minute` style failures

Observed remaining failure pattern:

1. the relay still eventually timed out the local publisher session
2. the HLS muxer still jumped from `2s` segments to `20s` and then `22s` near teardown
3. the same session family still showed RTSP control-path errors and later publisher restart

Interpretation:

1. reducing public exposure likely reduced some avoidable connection noise
2. the relay is now stable enough to run near real time for long periods
3. the remaining breakage is still consistent with intermittent upstream disruption, not a purely frontend or HLS-only failure

## Sprint 9 Backend Priority Order

1. Reduce public exposure to the minimum required for the current Railway RTSP pull.
   - keep only `554/TCP` if that is the actual required path
   - disable `8080`, `8081`, `8554`, `1935`, and `8889`
2. Confirm whether the camera is physically connected to router `Port1`.
3. If the camera is on `Port1`, inspect cable, connector, and power stability first.
4. Capture a fresh router syslog after:
   - QoS disabled
   - GRE disabled
   - audio disabled on the camera
   - unused public forwards removed
5. During the fresh test, record:
   - live `RSRP`
   - live `RSRQ`
   - live `SINR`
   - live band / PCI
6. Only after the first-mile cleanup, decide whether the next code change should be:
   - lower relay output FPS to buy encode headroom
   - or narrow MediaMTX listeners and protocols
