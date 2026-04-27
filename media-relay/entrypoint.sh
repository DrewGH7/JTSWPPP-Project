#!/bin/sh
set -eu

MEDIA_RELAY_PATH="${MEDIA_RELAY_PATH:-reolink-test}"
MEDIA_RELAY_SOURCE_MODE="${MEDIA_RELAY_SOURCE_MODE:-rtsp}"
MEDIA_RELAY_READ_TIMEOUT="${MEDIA_RELAY_READ_TIMEOUT:-20s}"
MEDIA_RELAY_WRITE_TIMEOUT="${MEDIA_RELAY_WRITE_TIMEOUT:-20s}"
MEDIA_RELAY_METRICS="${MEDIA_RELAY_METRICS:-yes}"
MEDIA_RELAY_METRICS_ADDRESS="${MEDIA_RELAY_METRICS_ADDRESS:-:9998}"
MEDIA_RELAY_HLS_SEGMENT_COUNT="${MEDIA_RELAY_HLS_SEGMENT_COUNT:-6}"
MEDIA_RELAY_HLS_SEGMENT_DURATION="${MEDIA_RELAY_HLS_SEGMENT_DURATION:-2s}"
MEDIA_RELAY_LOCAL_RTSP_PORT="${MEDIA_RELAY_LOCAL_RTSP_PORT:-8554}"
MEDIA_RELAY_FLV_OUTPUT_FPS="${MEDIA_RELAY_FLV_OUTPUT_FPS:-10}"
MEDIA_RELAY_FLV_OUTPUT_GOP="${MEDIA_RELAY_FLV_OUTPUT_GOP:-20}"
MEDIA_RELAY_PUBLISH_RESTART_DELAY_SECONDS="${MEDIA_RELAY_PUBLISH_RESTART_DELAY_SECONDS:-2}"
MEDIA_RELAY_PUBLISH_HEALTHCHECK_INTERVAL_SECONDS="${MEDIA_RELAY_PUBLISH_HEALTHCHECK_INTERVAL_SECONDS:-5}"
MEDIA_RELAY_PUBLISH_HEALTHCHECK_GRACE_SECONDS="${MEDIA_RELAY_PUBLISH_HEALTHCHECK_GRACE_SECONDS:-15}"
MEDIA_RELAY_PUBLISH_HEALTHCHECK_MISS_THRESHOLD="${MEDIA_RELAY_PUBLISH_HEALTHCHECK_MISS_THRESHOLD:-2}"

case "${MEDIA_RELAY_SOURCE_MODE}" in
  rtsp|reolink_flv)
    ;;
  *)
    echo "Unsupported MEDIA_RELAY_SOURCE_MODE: ${MEDIA_RELAY_SOURCE_MODE}" >&2
    exit 1
    ;;
esac

if [ -z "${MEDIA_RELAY_SOURCE_URL:-}" ]; then
  : "${MEDIA_RELAY_REOLINK_HOST:?MEDIA_RELAY_REOLINK_HOST is required when MEDIA_RELAY_SOURCE_URL is not set}"
  : "${MEDIA_RELAY_REOLINK_USERNAME:?MEDIA_RELAY_REOLINK_USERNAME is required when MEDIA_RELAY_SOURCE_URL is not set}"
  : "${MEDIA_RELAY_REOLINK_PASSWORD:?MEDIA_RELAY_REOLINK_PASSWORD is required when MEDIA_RELAY_SOURCE_URL is not set}"

  case "${MEDIA_RELAY_SOURCE_MODE}" in
    rtsp)
      RTSP_PORT="${MEDIA_RELAY_REOLINK_RTSP_PORT:-554}"
      STREAM_ID="${MEDIA_RELAY_REOLINK_STREAM_ID:-01}"
      PROFILE="${MEDIA_RELAY_REOLINK_PROFILE:-sub}"

      MEDIA_RELAY_SOURCE_URL="rtsp://${MEDIA_RELAY_REOLINK_USERNAME}:${MEDIA_RELAY_REOLINK_PASSWORD}@${MEDIA_RELAY_REOLINK_HOST}:${RTSP_PORT}/Preview_${STREAM_ID}_${PROFILE}"
      ;;
    reolink_flv)
      WEB_SCHEME="${MEDIA_RELAY_REOLINK_WEB_SCHEME:-http}"
      WEB_PORT="${MEDIA_RELAY_REOLINK_WEB_PORT:-80}"
      FLV_PORT="${MEDIA_RELAY_REOLINK_FLV_PORT:-1935}"
      CHANNEL_ID="${MEDIA_RELAY_REOLINK_CHANNEL_ID:-0}"
      FLV_STREAM_MODE="${MEDIA_RELAY_REOLINK_FLV_STREAM_MODE:-sub}"

      case "${FLV_STREAM_MODE}" in
        main|ext|sub)
          ;;
        *)
          echo "Unsupported MEDIA_RELAY_REOLINK_FLV_STREAM_MODE: ${FLV_STREAM_MODE}" >&2
          exit 1
          ;;
      esac

      MEDIA_RELAY_SOURCE_URL="${WEB_SCHEME}://${MEDIA_RELAY_REOLINK_HOST}:${WEB_PORT}/flv?port=${FLV_PORT}&app=bcs&stream=channel${CHANNEL_ID}_${FLV_STREAM_MODE}.bcs&user=${MEDIA_RELAY_REOLINK_USERNAME}&password=${MEDIA_RELAY_REOLINK_PASSWORD}"
      ;;
  esac
fi

cat >/mediamtx.yml <<EOF
logLevel: info
readTimeout: ${MEDIA_RELAY_READ_TIMEOUT}
writeTimeout: ${MEDIA_RELAY_WRITE_TIMEOUT}
metrics: ${MEDIA_RELAY_METRICS}
metricsAddress: ${MEDIA_RELAY_METRICS_ADDRESS}
hls: yes
hlsAlwaysRemux: yes
hlsVariant: mpegts
hlsSegmentCount: ${MEDIA_RELAY_HLS_SEGMENT_COUNT}
hlsSegmentDuration: ${MEDIA_RELAY_HLS_SEGMENT_DURATION}

paths:
  ${MEDIA_RELAY_PATH}:
    alwaysAvailable: true
    alwaysAvailableTracks:
      - codec: H264
EOF

if command -v mediamtx >/dev/null 2>&1; then
  MTX_BIN="$(command -v mediamtx)"
elif [ -x /mediamtx ]; then
  MTX_BIN="/mediamtx"
else
  echo "MediaMTX binary not found in container" >&2
  exit 1
fi

METRICS_PORT="${MEDIA_RELAY_METRICS_ADDRESS##*:}"
METRICS_URL="http://127.0.0.1:${METRICS_PORT}/metrics"

MTX_PID=""
FFMPEG_PID=""
FFMPEG_STARTED_AT=""

start_ffmpeg() {
  case "${MEDIA_RELAY_SOURCE_MODE}" in
    rtsp)
      ffmpeg -rtsp_transport tcp \
        -fflags +genpts+discardcorrupt \
        -i "${MEDIA_RELAY_SOURCE_URL}" \
        -map 0:v:0 \
        -an \
        -c:v libx264 \
        -preset ultrafast \
        -tune zerolatency \
        -bf 0 \
        -sc_threshold 0 \
        -g 20 \
        -keyint_min 20 \
        -pix_fmt yuv420p \
        -rtsp_transport tcp \
        -muxdelay 0.1 \
        -f rtsp "rtsp://127.0.0.1:${MEDIA_RELAY_LOCAL_RTSP_PORT}/${MEDIA_RELAY_PATH}" &
      ;;
    reolink_flv)
      ffmpeg \
        -fflags +genpts+discardcorrupt \
        -i "${MEDIA_RELAY_SOURCE_URL}" \
        -map 0:v:0 \
        -an \
        -vf "fps=${MEDIA_RELAY_FLV_OUTPUT_FPS}" \
        -c:v libx264 \
        -preset ultrafast \
        -tune zerolatency \
        -bf 0 \
        -sc_threshold 0 \
        -r "${MEDIA_RELAY_FLV_OUTPUT_FPS}" \
        -g "${MEDIA_RELAY_FLV_OUTPUT_GOP}" \
        -keyint_min "${MEDIA_RELAY_FLV_OUTPUT_GOP}" \
        -pix_fmt yuv420p \
        -rtsp_transport tcp \
        -muxdelay 0.1 \
        -f rtsp "rtsp://127.0.0.1:${MEDIA_RELAY_LOCAL_RTSP_PORT}/${MEDIA_RELAY_PATH}" &
      ;;
  esac
  FFMPEG_PID="$!"
  FFMPEG_STARTED_AT="$(date +%s)"
}

wait_for_ffmpeg_exit() {
  if [ -n "${FFMPEG_PID:-}" ]; then
    wait "${FFMPEG_PID}" 2>/dev/null || true
    FFMPEG_PID=""
    FFMPEG_STARTED_AT=""
  fi
}

stop_ffmpeg() {
  if [ -n "${FFMPEG_PID:-}" ] && kill -0 "${FFMPEG_PID}" 2>/dev/null; then
    kill "${FFMPEG_PID}" 2>/dev/null || true
  fi
  wait_for_ffmpeg_exit
}

publisher_session_active() {
  if [ "${MEDIA_RELAY_METRICS}" != "yes" ]; then
    return 0
  fi

  metrics_text="$(curl --silent --show-error --fail --max-time 2 "${METRICS_URL}" 2>/dev/null || true)"
  if [ -z "${metrics_text}" ]; then
    return 0
  fi

  printf '%s\n' "${metrics_text}" |
    grep -E "^rtsp_sessions\\{.*path=\"${MEDIA_RELAY_PATH}\".*state=\"publish\".*\\}[[:space:]]+[1-9]" >/dev/null 2>&1
}

cleanup() {
  stop_ffmpeg
  if [ -n "${MTX_PID:-}" ] && kill -0 "${MTX_PID}" 2>/dev/null; then
    kill "${MTX_PID}" 2>/dev/null || true
    wait "${MTX_PID}" 2>/dev/null || true
  fi
}

trap cleanup INT TERM EXIT

"${MTX_BIN}" /mediamtx.yml &
MTX_PID="$!"

start_ffmpeg
publisher_miss_count=0

while kill -0 "${MTX_PID}" 2>/dev/null; do
  sleep "${MEDIA_RELAY_PUBLISH_HEALTHCHECK_INTERVAL_SECONDS}"

  if ! kill -0 "${MTX_PID}" 2>/dev/null; then
    break
  fi

  if [ -n "${FFMPEG_PID:-}" ] && ! kill -0 "${FFMPEG_PID}" 2>/dev/null; then
    wait_for_ffmpeg_exit
    publisher_miss_count=0
    sleep "${MEDIA_RELAY_PUBLISH_RESTART_DELAY_SECONDS}"
    start_ffmpeg
    continue
  fi

  if [ -z "${FFMPEG_PID:-}" ]; then
    publisher_miss_count=0
    sleep "${MEDIA_RELAY_PUBLISH_RESTART_DELAY_SECONDS}"
    start_ffmpeg
    continue
  fi

  now_epoch="$(date +%s)"
  if [ -n "${FFMPEG_STARTED_AT:-}" ] &&
     [ $((now_epoch - FFMPEG_STARTED_AT)) -lt "${MEDIA_RELAY_PUBLISH_HEALTHCHECK_GRACE_SECONDS}" ]; then
    publisher_miss_count=0
    continue
  fi

  if publisher_session_active; then
    publisher_miss_count=0
    continue
  fi

  publisher_miss_count=$((publisher_miss_count + 1))
  if [ "${publisher_miss_count}" -lt "${MEDIA_RELAY_PUBLISH_HEALTHCHECK_MISS_THRESHOLD}" ]; then
    continue
  fi

  echo "Publisher session missing for ${publisher_miss_count} consecutive health checks; restarting FFmpeg" >&2
  stop_ffmpeg
  publisher_miss_count=0
  sleep "${MEDIA_RELAY_PUBLISH_RESTART_DELAY_SECONDS}"
  start_ffmpeg
done

wait "${MTX_PID}"
