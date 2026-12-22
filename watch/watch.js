const video = document.querySelector("#source");
const canvas = document.querySelector("#ascii");
const context = canvas.getContext("2d", { alpha: false });
const sampleCanvas = document.createElement("canvas");
const sampleContext = sampleCanvas.getContext("2d", { willReadFrequently: true });

const columns = 161;
const characters = "  ·:+=#@";
let sampleRows = 0;
let animationFrame = 0;

function resizeCanvas() {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(window.innerWidth * scale));
  canvas.height = Math.max(1, Math.floor(window.innerHeight * scale));
}

function drawFrame() {
  animationFrame = window.requestAnimationFrame(drawFrame);
  if (!video.videoWidth || !video.videoHeight) return;

  const width = canvas.width;
  const height = canvas.height;
  const cellWidth = width / columns;
  const fontSize = cellWidth;
  const cellHeight = fontSize * 1.08;
  const rows = Math.max(1, Math.floor(height / cellHeight));

  if (rows !== sampleRows) {
    sampleRows = rows;
    sampleCanvas.width = columns;
    sampleCanvas.height = rows;
  }

  const targetAspect = width / (rows * cellHeight);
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

  sampleContext.drawImage(
    video,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    0,
    0,
    columns,
    rows,
  );

  const pixels = sampleContext.getImageData(0, 0, columns, rows).data;
  context.fillStyle = "#000";
  context.fillRect(0, 0, width, height);
  context.font = `700 ${fontSize}px "Courier New", monospace`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  const offsetY = (height - rows * cellHeight) / 2;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const index = (y * columns + x) * 4;
      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      const brightness = Math.round(red * 0.299 + green * 0.587 + blue * 0.114);
      const character = characters[
        Math.round((brightness / 255) * (characters.length - 1))
      ];
      if (character === " ") continue;

      context.fillStyle = `rgb(${brightness} ${brightness} ${brightness})`;
      context.fillText(
        character,
        (x + 0.5) * cellWidth,
        offsetY + (y + 0.5) * cellHeight,
      );
    }
  }
}

canvas.addEventListener("click", () => {
  if (!document.fullscreenElement && canvas.requestFullscreen) {
    canvas.requestFullscreen().catch((error) => {
      console.error("Could not enter fullscreen:", error);
    });
  }
});

window.addEventListener("resize", resizeCanvas);
document.addEventListener("fullscreenchange", resizeCanvas);
video.addEventListener("loadeddata", () => {
  video.play().catch((error) => console.error("Video playback failed:", error));
});

resizeCanvas();
animationFrame = window.requestAnimationFrame(drawFrame);
