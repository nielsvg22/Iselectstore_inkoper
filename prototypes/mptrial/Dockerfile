FROM node:22-bookworm-slim
WORKDIR /tool
COPY . .
RUN npm install --omit=dev --no-audit --no-fund playwright-core@1.55.0 && mkdir /state /bridge && chown node:node /state /bridge && \
    apt-get update && apt-get install -y --no-install-recommends chromium xvfb xauth x11vnc novnc websockify ca-certificates fonts-liberation socat && rm -rf /var/lib/apt/lists/*
USER node
ENV DISPLAY=:88
CMD ["sh","-c","rm -f /tmp/.X88-lock /tmp/.X11-unix/X88 /tmp/mp-auth* && touch /tmp/mp-auth && exec xvfb-run -f /tmp/mp-auth -n 88 -s \"-screen 0 540x850x24 -nolisten tcp\" sh supervise.sh"]
