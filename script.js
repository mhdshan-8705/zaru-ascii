const video = document.querySelector("#source-video");
const canvas = document.querySelector("#ascii-canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const shell = document.querySelector("#canvas-shell");

const resolutionInput = document.querySelector("#resolution");
const resolutionOutput = document.querySelector("#resolution-output");
const contrastInput = document.querySelector("#contrast");
const contrastOutput = document.querySelector("#contrast-output");
const timeline = document.querySelector("#timeline");
const currentTime = document.querySelector("#current-time");
const duration = document.querySelector("#duration");
const playButtons = [
  document.querySelector("#play-button"),
  document.querySelector("#transport-play"),
];
const sourceName = document.querySelector("#source-name");
const sourceStatus = document.querySelector("#source-status");
const videoTitle = document.querySelector("#video-title");
const downloadButton = document.querySelector("#download-button");

let chars = " .:-=+*#%@";
let colorMode = "color";
let isPlaying = false;
let animationFrame = 0;
let objectUrl = null;
let textCanvas = document.createElement("canvas");
let textCtx = textCanvas.getContext("2d", { willReadFrequently: true });

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

function setPlayIcons(playing) {
  isPlaying = playing;
  playButtons.forEach((button) => {
    const icon = button.querySelector("svg");
    if (!icon) return;
    icon.innerHTML = playing
      ? '<path d="M7 5h4v14H7zm6 0h4v14h-4z"/>'
      : '<path d="M8 5v14l11-7z"/>';
  });
  document.querySelector("#play-button").style.opacity = playing ? "0" : "1";
  document.querySelector("#play-button").style.pointerEvents = playing ? "none" : "auto";
}

async function togglePlayback() {
  if (video.paused) {
    try {
      await video.play();
      setPlayIcons(true);
    } catch (error) {
      console.error("Playback failed:", error);
    }
  } else {
    video.pause();
    setPlayIcons(false);
  }
}

function resizeCanvas() {
  const rect = shell.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
}

function renderAscii() {
  animationFrame = requestAnimationFrame(renderAscii);

  if (!video.videoWidth || !video.videoHeight) return;

  const columns = Number(resolutionInput.value);
  const canvasRect = shell.getBoundingClientRect();
  const fontSize = Math.max(4, canvasRect.width / columns);
  const cellWidth = canvasRect.width / columns;
  const cellHeight = fontSize * 1.08;
  const rows = Math.max(1, Math.floor(canvasRect.height / cellHeight));

  if (rows < 1) return;

  textCanvas.width = columns;
  textCanvas.height = rows;
  const targetAspect = (columns * cellWidth) / (rows * cellHeight);
  const sourceAspect = video.videoWidth / video.videoHeight;
  let cropX = 0;
  let cropY = 0;
  let cropWidth = video.videoWidth;
  let cropHeight = video.videoHeight;

  if (sourceAspect > targetAspect) {
    cropWidth = video.videoHeight * targetAspect;
    cropX = (video.videoWidth - cropWidth) / 2;
  } else {
    cropHeight = video.videoWidth / targetAspect;
    cropY = (video.videoHeight - cropHeight) / 2;
  }

  textCtx.drawImage(video, cropX, cropY, cropWidth, cropHeight, 0, 0, columns, rows);

  const pixels = textCtx.getImageData(0, 0, columns, rows).data;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const outputWidth = canvas.width;
  const outputHeight = canvas.height;
  const gridWidth = columns * cellWidth * dpr;
  const gridHeight = rows * cellHeight * dpr;
  const offsetX = (outputWidth - gridWidth) / 2;
  const offsetY = (outputHeight - gridHeight) / 2;
  const contrast = Number(contrastInput.value) / 100;
  const charCount = chars.length - 1;

  ctx.fillStyle = "#050607";
  ctx.fillRect(0, 0, outputWidth, outputHeight);
  ctx.font = `700 ${fontSize * dpr}px "Courier New", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const pixelIndex = (y * columns + x) * 4;
      const r = pixels[pixelIndex];
      const g = pixels[pixelIndex + 1];
      const b = pixels[pixelIndex + 2];
      let brightness = (r * 0.299 + g * 0.587 + b * 0.114);
      brightness = Math.min(255, Math.max(0, (brightness - 128) * contrast + 128));

      const charIndex = Math.round((brightness / 255) * charCount);
      const char = chars[charIndex];
      if (char === " " || !char) continue;

      if (colorMode === "color") {
        ctx.fillStyle = `rgb(${r} ${g} ${b})`;
      } else {
        const mono = Math.round(brightness);
        ctx.fillStyle = `rgb(${mono} ${mono} ${mono})`;
      }

      async function downloadRenderedVideo() {
        if (!("MediaRecorder" in window) || !canvas.captureStream) {
          window.alert("Video export is not supported in this browser. Try a current version of Chrome, Edge, or Firefox.");
          return;
        }
        if (!Number.isFinite(video.duration) || video.duration <= 0) {
          window.alert("Wait for the video to finish loading before exporting.");
          return;
        }

        const mimeType = [
          "video/webm;codecs=vp9",
          "video/webm;codecs=vp8",
          "video/webm",
        ].find((type) => MediaRecorder.isTypeSupported(type));

        if (!mimeType) {
          window.alert("This browser cannot encode a downloadable WebM video.");
          return;
        }

        const wasPaused = video.paused;
        const previousTime = video.currentTime;
        const wasLooping = video.loop;
        const chunks = [];
        const stream = canvas.captureStream(30);
        const recorder = new MediaRecorder(stream, { mimeType });
        let finished = false;

        const restorePlayback = () => {
          video.loop = wasLooping;
          video.currentTime = previousTime;
          if (!wasPaused) video.play().catch((error) => console.error("Could not resume playback:", error));
          else setPlayIcons(false);
        };

        downloadButton.disabled = true;
        downloadButton.textContent = "Recording…";
        video.pause();
        video.loop = false;

        recorder.addEventListener("dataavailable", (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        });
        recorder.addEventListener("error", (event) => {
          console.error("Video export failed:", event.error);
          if (recorder.state !== "inactive") recorder.stop();
        });
        recorder.addEventListener("stop", () => {
          if (finished) return;
          finished = true;
          stream.getTracks().forEach((track) => track.stop());

          if (chunks.length === 0) {
            downloadButton.textContent = "Download video";
            downloadButton.disabled = false;
            restorePlayback();
            window.alert("The video could not be exported. Please try again.");
            return;
          }

          downloadButton.textContent = "Preparing download…";
          const blob = new Blob(chunks, { type: mimeType });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          const filename = videoTitle.textContent
            .trim()
            .replace(/[^a-z0-9_-]+/gi, "-")
            .replace(/^-|-$/g, "") || "chromascii";

          link.href = url;
          link.download = `${filename}-ascii.webm`;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
          downloadButton.textContent = "Download video";
          downloadButton.disabled = false;
          restorePlayback();
        });

        try {
          video.currentTime = 0;
          await new Promise((resolve, reject) => {
            if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
              resolve();
              return;
            }
            video.addEventListener("loadeddata", resolve, { once: true });
            video.addEventListener("error", reject, { once: true });
          });

          recorder.start(250);
          downloadButton.textContent = "Exporting…";
          video.addEventListener("ended", () => {
            if (recorder.state !== "inactive") recorder.stop();
          }, { once: true });
          await video.play();
        } catch (error) {
          console.error("Could not start video export:", error);
          if (recorder.state !== "inactive") recorder.stop();
          else {
            stream.getTracks().forEach((track) => track.stop());
            downloadButton.textContent = "Download video";
            downloadButton.disabled = false;
            restorePlayback();
          }
          window.alert("Could not start video export. Make sure the video is loaded and try again.");
        }
      }

      ctx.fillText(
        char,
        offsetX + (x + 0.5) * cellWidth * dpr,
        offsetY + (y + 0.5) * cellHeight * dpr,
      );
    }
  }
}

function updateTimeline() {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    timeline.value = Math.round((video.currentTime / video.duration) * 1000);
  }
  currentTime.textContent = formatTime(video.currentTime);
  duration.textContent = formatTime(video.duration);
}

document.querySelector("#video-input").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (!file) return;

  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(file);
  video.src = objectUrl;
  sourceName.textContent = file.name;
  sourceStatus.textContent = "Local video";
  videoTitle.textContent = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  setPlayIcons(false);
  video.load();
});

document.querySelector("#source-button").addEventListener("click", () => {
  document.querySelector("#video-input").click();
});

resolutionInput.addEventListener("input", () => {
  resolutionOutput.textContent = resolutionInput.value;
});

contrastInput.addEventListener("input", () => {
  contrastOutput.textContent = `${contrastInput.value}%`;
});

document.querySelectorAll("[data-chars]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-chars]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    chars = button.dataset.chars;
  });
});

document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-mode]").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    colorMode = button.dataset.mode;
  });
});

playButtons.forEach((button) => button.addEventListener("click", togglePlayback));

timeline.addEventListener("input", () => {
  if (!Number.isFinite(video.duration)) return;
  video.currentTime = (Number(timeline.value) / 1000) * video.duration;
});

document.querySelector("#mute-button").addEventListener("click", (event) => {
  video.muted = !video.muted;
  event.currentTarget.style.opacity = video.muted ? "0.45" : "1";
});

document.querySelector("#fullscreen-button").addEventListener("click", async () => {
  if (!document.fullscreenElement) {
    await shell.requestFullscreen();
  } else {
    await document.exitFullscreen();
  }
});

downloadButton.addEventListener("click", downloadRenderedVideo);

video.addEventListener("loadedmetadata", () => {
  duration.textContent = formatTime(video.duration);
  updateTimeline();
});

video.addEventListener("timeupdate", updateTimeline);
video.addEventListener("play", () => setPlayIcons(true));
video.addEventListener("pause", () => setPlayIcons(false));
video.addEventListener("ended", () => setPlayIcons(false));

window.addEventListener("resize", resizeCanvas);
document.addEventListener("fullscreenchange", resizeCanvas);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancelAnimationFrame(animationFrame);
  else renderAscii();
});

video.muted = true;
resizeCanvas();
renderAscii();
