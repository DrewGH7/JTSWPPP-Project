FROM bluenviron/mediamtx:1-ffmpeg

RUN apk add --no-cache curl

COPY --chmod=755 entrypoint.sh /entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
