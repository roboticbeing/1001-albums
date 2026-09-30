"use client";

import { useEffect, type ReactNode } from "react";

type CoverPaletteProps = {
  imageUrl: string;
  children: ReactNode;
};

type Color = [number, number, number];

function toHex(value: number) {
  return Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0");
}

function toCssColor([red, green, blue]: Color) {
  const average = (red + green + blue) / 3;
  const saturate = (channel: number) => average + (channel - average) * 1.35;
  return `#${toHex(saturate(red))}${toHex(saturate(green))}${toHex(saturate(blue))}`;
}

function extractPalette(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;

  canvas.width = 48;
  canvas.height = 48;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const samples: Color[] = [];

  for (let index = 0; index < pixels.length; index += 16) {
    if (pixels[index + 3] >= 220) samples.push([pixels[index], pixels[index + 1], pixels[index + 2]]);
  }

  if (samples.length < 3) return;
  const centers: Color[] = [samples[0], samples[Math.floor(samples.length / 2)], samples[samples.length - 1]];

  for (let round = 0; round < 6; round += 1) {
    const totals = centers.map(() => [0, 0, 0, 0]);
    for (const sample of samples) {
      let closest = 0;
      let distance = Number.POSITIVE_INFINITY;
      centers.forEach((center, centerIndex) => {
        const difference = (sample[0] - center[0]) ** 2 + (sample[1] - center[1]) ** 2 + (sample[2] - center[2]) ** 2;
        if (difference < distance) {
          distance = difference;
          closest = centerIndex;
        }
      });
      totals[closest][0] += sample[0];
      totals[closest][1] += sample[1];
      totals[closest][2] += sample[2];
      totals[closest][3] += 1;
    }
    centers.forEach((center, index) => {
      const count = totals[index][3];
      if (count) centers[index] = [totals[index][0] / count, totals[index][1] / count, totals[index][2] / count];
    });
  }

  const averageBrightness = samples.reduce((total, [red, green, blue]) => total + (red * 0.299 + green * 0.587 + blue * 0.114), 0) / samples.length;
  centers.forEach((color, index) => document.documentElement.style.setProperty(`--palette-${index + 1}`, toCssColor(color)));
  const brightness = ([red, green, blue]: Color) => red * 0.299 + green * 0.587 + blue * 0.114;
  const chroma = (color: Color) => Math.max(...color) - Math.min(...color);
  // Only muted, darkish accents on dark covers disappear; saturated darks like red stay readable.
  const starNeedsLift = brightness(centers[2]) < 100 && chroma(centers[2]) < 60 && averageBrightness < 110;
  document.documentElement.style.setProperty("--star-color", starNeedsLift ? "color-mix(in srgb, var(--palette-3) 35%, #fffaf0)" : "var(--palette-3)");
  const backgroundBrightness = samples.reduce((total, [red, green, blue]) => total + (red * 0.299 + green * 0.587 + blue * 0.114), 0) / samples.length;
  const isLightBackground = backgroundBrightness > 140;
  document.documentElement.style.setProperty("--cover-ink", isLightBackground ? "#161719" : "#fffaf0");
  document.documentElement.style.setProperty("--cover-shadow", isLightBackground ? "rgba(255, 250, 240, .58)" : "rgba(10, 12, 18, .58)");
}

export function CoverPalette({ imageUrl, children }: CoverPaletteProps) {
  useEffect(() => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        extractPalette(image);
      } catch {
        // Keep the CSS fallback palette if the remote image blocks canvas access.
      }
    };
    image.src = imageUrl;
  }, [imageUrl]);

  return children;
}
