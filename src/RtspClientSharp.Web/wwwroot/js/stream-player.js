// Own exactly one connection attempt and one playback transport per tile.
// All network and decoder callbacks must still belong to the active attempt.
export class StreamPlayer {
  static mediaHealthTimeoutMs = 7000;
  // Each multipart fallback occupies one HTTP/1.1 connection indefinitely.
  // Leave room for status, editor requests and fresh capability lookups.
  static multipartCount = 0;
  static maxMultipart = 4;

  constructor({ host, tile, t, loadCapabilities, onStatus, onResolution }) {
    this.host = host;
    this.tile = tile;
    this.t = t;
    this.loadCapabilities = loadCapabilities;
    this.onStatus = onStatus;
    this.onResolution = onResolution;
    this.stopped = false;
    this.suspended = document.hidden;
    this.reconnectDelay = 500;
    this.connect();
  }

  async connect() {
    if (this.stopped || this.suspended || this.request || this.activeMode) return;
    if (navigator.onLine === false) {
      this.scheduleReconnect();
      return;
    }

    const request = new AbortController();
    this.request = request;
    this.report("connecting");
    const timeout = setTimeout(() => request.abort(), 15000);
    try {
      const capabilities = await this.loadCapabilities(request.signal);
      if (this.request !== request) return;
      this.modes = this.createModes(capabilities);
      this.modeIndex = 0;
      this.activateMode();
    } catch (error) {
      if (this.request === request) this.scheduleReconnect(error);
    } finally {
      clearTimeout(timeout);
      if (this.request === request) this.request = null;
    }
  }

  createModes({ direct = {}, gateway } = {}) {
    const modes = [];
    const add = (type, url) => {
      if (url && !modes.some(mode => mode.type === type && mode.url === url))
        modes.push({ type, url });
    };
    if (this.tile.codec === "mjpeg") {
      // A multipart image holds a browser HTTP connection for its entire
      // lifetime. A busy wall must leave connections available to the editor.
      add("socket", direct.webSocket);
      add("mjpeg", direct.mjpeg);
    } else {
      add("webrtc", gateway?.webRtc);
      add("socket", direct.webSocket);
    }
    add("webrtc", gateway?.h264WebRtc);
    add("hls", gateway?.hls);
    add("hls", gateway?.h264Hls);
    return modes;
  }

  activateMode() {
    if (this.stopped || this.suspended) return;
    let mode = this.modes[this.modeIndex];
    if (mode?.type === "mjpeg" && StreamPlayer.multipartCount >= StreamPlayer.maxMultipart)
      mode = this.modes[++this.modeIndex];
    if (!mode) {
      this.scheduleReconnect();
      return;
    }
    this.activeMode = mode;
    if (mode.type === "mjpeg") StreamPlayer.multipartCount++;
    this.report("connecting");
    // Allow the gateway time to start an on-demand transcoder before the first frame.
    const startupMs = mode.type === "hls" || mode.type === "webrtc" ? 16000 : StreamPlayer.mediaHealthTimeoutMs;
    this.healthTimer = setTimeout(() => this.checkHealth(mode), startupMs);
    try {
      if (mode.type === "mjpeg") this.connectMjpegImage(mode.url);
      else if (mode.type === "socket") this.connectSocket(mode.url);
      else if (mode.type === "webrtc") this.connectWebRtc(mode.url);
      else if (mode.type === "hls") this.connectHls(mode.url);
    } catch (error) {
      this.failActiveMode(error);
    }
  }

  checkHealth(mode) {
    if (this.activeMode !== mode) return;
    const remaining = this.lastFrameAt == null ? 0
      : StreamPlayer.mediaHealthTimeoutMs - (performance.now() - this.lastFrameAt);
    if (remaining <= 0) {
      this.failActiveMode();
      return;
    }
    this.healthTimer = setTimeout(() => this.checkHealth(mode), remaining);
  }

  // Some browsers fire load only once for multipart JPEG. Confirm progress from
  // the direct session in those browsers, but never infer a first frame from it.
  observeStatus(status) {
    if (this.activeMode?.type !== "mjpeg" || !status) return;
    if (this.lastFrameAt != null && status.frameCount > this.serverFrameCount)
      this.lastFrameAt = performance.now();
    this.serverFrameCount = status.frameCount;
  }

  showFrame(width, height) {
    if (!width || !height) return;
    if (this.lastFrameAt == null) {
      const mode = this.activeMode;
      clearTimeout(this.healthTimer);
      this.healthTimer = setTimeout(() => this.checkHealth(mode), StreamPlayer.mediaHealthTimeoutMs);
    }
    this.lastFrameAt = performance.now();
    if (this.frameWidth === width && this.frameHeight === height) return;
    this.frameWidth = width;
    this.frameHeight = height;
    this.reconnectDelay = 500;
    this.host.classList.add("has-video");
    this.onResolution(width / height);
    this.report("streaming");
  }

  failActiveMode(error) {
    if (this.stopped || this.suspended || !this.activeMode) return;
    // A socket that delivered JPEG frames already proved WebSocket support.
    // Reconnect it after an outage instead of moving an entire wall to multipart.
    const retrySocket = this.activeMode.type === "socket" && this.image && this.lastFrameAt != null;
    this.disposeTransport();
    if (!retrySocket && ++this.modeIndex < this.modes.length) this.activateMode();
    else this.scheduleReconnect(error);
  }

  scheduleReconnect(error) {
    if (this.stopped || this.suspended || this.reconnectTimer) return;
    this.report("reconnecting", error?.message || this.t("status.noVideo"));
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(15000, Math.ceil(this.reconnectDelay * 1.8));
  }

  report(state, detail = "") {
    this.reportedState = state;
    this.localErrorDetail = detail;
    this.onStatus({ state, detail });
  }

  connectMjpegImage(url) {
    const image = this.createImage();
    image.onload = () => {
      if (this.image === image) this.showFrame(image.naturalWidth, image.naturalHeight);
    };
    image.src = url + (url.includes("?") ? "&" : "?") + "attempt=" + Date.now();
  }

  createImage() {
    const image = document.createElement("img");
    image.alt = this.tile.title || this.t("labels.video");
    image.onerror = () => {
      if (this.image === image) this.failActiveMode();
    };
    this.image = image;
    this.host.append(image);
    return image;
  }

  connectSocket(url) {
    if (!("WebSocket" in window)) throw new Error(this.t("status.unsupported"));
    const endpoint = new URL(url, location.href);
    if (endpoint.protocol === "http:") endpoint.protocol = "ws:";
    if (endpoint.protocol === "https:") endpoint.protocol = "wss:";
    const socket = new WebSocket(endpoint);
    socket.binaryType = "arraybuffer";
    this.socket = socket;
    socket.onmessage = event => {
      if (this.socket !== socket) return;
      try {
        if (typeof event.data === "string") this.configureSocket(JSON.parse(event.data));
        else if (this.image) this.renderJpeg(event.data);
        else this.receiveEncodedFrame(event.data);
      } catch (error) {
        this.failActiveMode(error);
      }
    };
    socket.onerror = socket.onclose = () => {
      if (this.socket === socket) this.failActiveMode();
    };
  }

  configureSocket({ kind, codec }) {
    this.disposeDecoder();
    this.disposeImage();
    if (kind === "mjpeg") {
      this.createImage();
      return;
    }
    if (kind !== "h264" && kind !== "h265")
      throw new Error(this.t("status.unsupported"));

    const message = this.t(kind === "h265" ? "status.h265Unavailable" : "status.webCodecsUnavailable");
    if (!window.VideoDecoder?.isConfigSupported) throw new Error(message);
    const config = { codec: codec || (kind === "h264" ? "avc1.42E01E" : "hvc1.1.6.L120.B0"),
      optimizeForLatency: true };
    // A new configuration invalidates even an in-flight capability probe on the same socket.
    const pending = [];
    this.pendingFrames = pending;
    this.waitForKey = true;
    VideoDecoder.isConfigSupported(config).then(support => {
      if (this.pendingFrames !== pending) return;
      if (!support.supported) throw new Error(message);
      const decoder = new VideoDecoder({
        output: frame => {
          try {
            if (this.decoder === decoder) this.drawFrame(frame);
          } catch (error) {
            this.failActiveMode(error);
          } finally {
            frame.close();
          }
        },
        error: () => {
          if (this.decoder === decoder) this.failActiveMode(new Error(message));
        }
      });
      this.decoder = decoder;
      decoder.configure(config);
      for (const frame of pending) this.receiveEncodedFrame(frame);
      pending.length = 0;
    }).catch(error => {
      if (this.pendingFrames === pending) this.failActiveMode(error);
    });
  }

  receiveEncodedFrame(buffer) {
    if (buffer.byteLength <= 9 || !this.pendingFrames) return;
    const view = new DataView(buffer);
    const key = (view.getUint8(0) & 1) !== 0;
    if (!this.decoder) {
      if (key || this.pendingFrames.length >= 12) this.pendingFrames.length = 0;
      if (key || this.pendingFrames.length) this.pendingFrames.push(buffer);
      return;
    }
    // Bound latency on slow devices. A delta frame is only useful if its
    // predecessors made it through the decoder.
    if (this.decoder.decodeQueueSize >= 12) {
      this.waitForKey = true;
      return;
    }
    if (!key && this.waitForKey) return;
    this.decoder.decode(new EncodedVideoChunk({
      type: key ? "key" : "delta",
      timestamp: Number(view.getBigInt64(1, true)),
      data: new Uint8Array(buffer, 9)
    }));
    this.waitForKey = false;
  }

  drawFrame(frame) {
    const width = frame.displayWidth || frame.codedWidth;
    const height = frame.displayHeight || frame.codedHeight;
    if (!this.canvas) {
      this.canvas = document.createElement("canvas");
      this.host.append(this.canvas);
      this.canvasContext = this.canvas.getContext("2d", { alpha: false, desynchronized: true });
    }
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.canvasContext.drawImage(frame, 0, 0, width, height);
    this.showFrame(width, height);
  }

  renderJpeg(data) {
    // Decode at most one blob at a time. Replacing onload on every packet used
    // to strand URLs and could starve the image decoder on a busy feed.
    if (this.objectUrl) {
      this.nextJpeg = data;
      return;
    }
    const image = this.image;
    this.objectUrl = URL.createObjectURL(new Blob([data], { type: "image/jpeg" }));
    image.onload = () => {
      if (image !== this.image) return;
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
      this.showFrame(image.naturalWidth, image.naturalHeight);
      if (this.nextJpeg) {
        const next = this.nextJpeg;
        this.nextJpeg = null;
        this.renderJpeg(next);
      }
    };
    image.src = this.objectUrl;
  }

  createVideoElement() {
    const video = document.createElement("video");
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    this.video = video;
    this.host.append(video);
    const showVideo = () => {
      if (this.video !== video) return;
      if (video.readyState >= 2) this.showFrame(video.videoWidth, video.videoHeight);
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(showVideo);
    };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(showVideo);
    else video.addEventListener("timeupdate", showVideo);
    video.onerror = () => {
      if (this.video === video) this.failActiveMode();
    };
    return video;
  }

  connectWebRtc(url) {
    if (!window.MediaMTXWebRTCReader) throw new Error(this.t("status.webRtcUnavailable"));
    const video = this.createVideoElement();
    this.reader = new window.MediaMTXWebRTCReader({
      url,
      onError: () => {
        if (this.video === video) this.failActiveMode();
      },
      onTrack: event => {
        if (this.video !== video || event.track.kind !== "video") return;
        video.srcObject = event.streams[0] || new MediaStream([event.track]);
        video.play().catch(() => {
          if (this.video === video) this.failActiveMode();
        });
      }
    });
  }

  connectHls(url) {
    const video = this.createVideoElement();
    const Hls = window.Hls;
    if (Hls?.isSupported()) {
      const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      this.hls = hls;
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (this.hls === hls && data?.fatal) this.failActiveMode();
      });
      hls.on(Hls.Events.MEDIA_ATTACHED, () => {
        if (this.hls === hls) hls.loadSource(url);
      });
      hls.attachMedia(video);
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;
      video.play().catch(() => {
        if (this.video === video) this.failActiveMode();
      });
    } else {
      throw new Error(this.t("status.hlsUnavailable"));
    }
  }

  suspend() {
    if (this.suspended) return;
    this.suspended = true;
    this.request?.abort();
    this.request = null;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.disposeTransport();
  }

  resume() {
    if (this.stopped || !this.suspended) return;
    this.suspended = false;
    this.reconnectDelay = 500;
    this.connect();
  }

  disposeDecoder() {
    this.pendingFrames = null;
    if (this.decoder && this.decoder.state !== "closed") this.decoder.close();
    this.decoder = null;
    this.canvas?.remove();
    this.canvas = this.canvasContext = null;
  }

  disposeImage() {
    if (this.image) {
      this.image.onload = this.image.onerror = null;
      this.image.removeAttribute("src");
      this.image.remove();
      this.image = null;
    }
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = this.nextJpeg = null;
  }

  disposeTransport() {
    clearTimeout(this.healthTimer);
    if (this.activeMode?.type === "mjpeg") StreamPlayer.multipartCount--;
    this.activeMode = null;
    this.lastFrameAt = this.serverFrameCount = null;
    this.frameWidth = this.frameHeight = 0;
    this.host.classList.remove("has-video");
    const video = this.video;
    this.video = null;
    this.reader?.close();
    this.reader = null;
    this.hls?.destroy();
    this.hls = null;
    const socket = this.socket;
    this.socket = null;
    if (socket && socket.readyState <= WebSocket.OPEN) socket.close();
    this.disposeDecoder();
    this.disposeImage();
    if (video) {
      video.pause();
      video.srcObject = null;
      video.removeAttribute("src");
      video.load();
      video.remove();
    }
  }

  stop() {
    this.stopped = true;
    this.suspend();
  }
}
