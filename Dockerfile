# FLASHDROID — the backend + built UI.
#
#   docker build -t flashdroid .
#   docker run --rm -p 127.0.0.1:8756:8756 \
#     --device /dev/bus/usb flashdroid
#
# USB passthrough (--device /dev/bus/usb) is what makes adb/fastboot work inside
# the container. Without it the UI runs and every device call reports "no device".
# iOS needs more than a device node (usbmuxd); run the backend on the host for that.

# ---- build the UI ----
FROM node:24-alpine AS ui
WORKDIR /app
COPY web-app/package*.json web-app/
RUN cd web-app && npm ci --no-audit --no-fund
COPY web-app/ web-app/
COPY web/parts/ web/parts/
COPY scripts/ scripts/
COPY flashforge/ flashforge/
COPY package.json ./
RUN cd web-app && npm run build && cd .. && node scripts/build-web.mjs && node scripts/build-flashforge.mjs

# ---- runtime ----
FROM node:24-alpine
LABEL org.opencontainers.image.title="FLASHDROID" \
      org.opencontainers.image.description="Android flashing, repair and diagnostics with a local backend" \
      org.opencontainers.image.licenses="Apache-2.0"

# Host tools the backend drives. Installed explicitly so the image can do the
# job; a container without adb is a UI demo.
RUN apk add --no-cache \
      android-tools \
      libusb \
      eudev \
      xz bzip2 lz4 zstd \
 && rm -rf /var/cache/apk/*

ENV NODE_ENV=production \
    PORT=8756 \
    HOST=0.0.0.0 \
    FLASHDROID_ALLOW_CONTAINER_BIND=1 \
    FLASHDROID_DATA=/data

WORKDIR /app
COPY server/ ./server
COPY --from=ui /app/docs/firmware-lab ./docs/firmware-lab
COPY --from=ui /app/web-app/dist ./web-app/dist
COPY --from=ui /app/web ./web
COPY package.json ./
COPY LICENSE README.md ./

# Run unprivileged. Add your host's plugdev gid so the container can see USB:
#   docker run --device /dev/bus/usb --group-add $(getent group plugdev | cut -d: -f3)
RUN addgroup -S flashdroid && adduser -S -G flashdroid flashdroid \
 && mkdir -p /data && chown -R flashdroid:flashdroid /data /app
USER flashdroid

VOLUME ["/data"]
EXPOSE 8756

HEALTHCHECK --interval=30s --timeout=4s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8756)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
