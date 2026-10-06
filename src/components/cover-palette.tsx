"use client";

import { useEffect, type ReactNode } from "react";

type CoverPaletteProps = {
  imageUrl: string | null;
  listenForProfilePictureUpdates?: boolean;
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

function luminance([red, green, blue]: Color) {
  const linear = (channel: number) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrastRatio(first: Color, second: Color) {
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

function clearPalette() {
  ["--palette-1", "--palette-2", "--palette-3", "--star-color", "--cover-ink", "--palette-3-readable", "--palette-3-navigation", "--palette-3-text-shadow", "--cover-shadow"].forEach((property) => {
    document.documentElement.style.removeProperty(property);
  });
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
  const averageColor = samples.reduce((total, color) => [total[0] + color[0] / samples.length, total[1] + color[1] / samples.length, total[2] + color[2] / samples.length] as Color, [0, 0, 0] as Color);
  centers.forEach((color, index) => document.documentElement.style.setProperty(`--palette-${index + 1}`, toCssColor(color)));
  const brightness = ([red, green, blue]: Color) => red * 0.299 + green * 0.587 + blue * 0.114;
  const chroma = (color: Color) => Math.max(...color) - Math.min(...color);
  const starNeedsLift = brightness(centers[2]) < 100 && chroma(centers[2]) < 60 && averageBrightness < 110;
  document.documentElement.style.setProperty("--star-color", starNeedsLift ? "color-mix(in srgb, var(--palette-3) 35%, #fffaf0)" : "var(--palette-3)");
  const backgroundBrightness = samples.reduce((total, [red, green, blue]) => total + (red * 0.299 + green * 0.587 + blue * 0.114), 0) / samples.length;
  const isLightBackground = backgroundBrightness > 140;
  const coverInk = isLightBackground ? "#161719" : "#fffaf0";
  const bandInk = brightness(centers[1]) > 140 ? "#161719" : "#fffaf0";
  const accentAverage = (centers[2][0] + centers[2][1] + centers[2][2]) / 3;
  const accentColor = centers[2].map((channel) => accentAverage + (channel - accentAverage) * 1.35) as Color;
  const needsContrastLift = averageBrightness > 50 && chroma(accentColor) < 100 && contrastRatio(accentColor, averageColor) < 1.4;
  document.documentElement.style.setProperty("--cover-ink", coverInk);
  document.documentElement.style.setProperty("--palette-3-readable", needsContrastLift ? `color-mix(in srgb, var(--palette-3) 70%, ${bandInk})` : "var(--palette-3)");
  document.documentElement.style.setProperty("--palette-3-navigation", needsContrastLift ? coverInk : "var(--palette-3)");
  document.documentElement.style.setProperty("--palette-3-text-shadow", needsContrastLift ? "none" : "0 0 7px var(--palette-1), 0 0 7px var(--palette-1)");
  document.documentElement.style.setProperty("--cover-shadow", isLightBackground ? "rgba(255, 250, 240, .58)" : "rgba(10, 12, 18, .58)");
}

export function CoverPalette({ imageUrl, listenForProfilePictureUpdates = false, children }: CoverPaletteProps) {
  useEffect(() => {
    let active = true;
    let currentImage: HTMLImageElement | null = null;

    function updatePalette(url: string | null) {
      if (!url) {
        currentImage = null;
        clearPalette();
        return;
      }
      const image = new Image();
      currentImage = image;
      image.crossOrigin = "anonymous";
      image.onload = () => {
        if (!active || currentImage !== image) return;
        try {
          extractPalette(image);
        } catch {
          // Keep the CSS fallback palette if the image blocks canvas access.
        }
      };
      image.onerror = () => {
        if (active && currentImage === image) clearPalette();
      };
      image.src = url;
    }

    function handleProfilePictureUpdate(event: Event) {
      const { url } = (event as CustomEvent<{ url: string | null }>).detail;
      updatePalette(url);
    }

    updatePalette(imageUrl);
    if (listenForProfilePictureUpdates) {
      window.addEventListener("profile-picture-preview", handleProfilePictureUpdate);
    }
    return () => {
      active = false;
      if (listenForProfilePictureUpdates) {
        window.removeEventListener("profile-picture-preview", handleProfilePictureUpdate);
      }
      if (currentImage) currentImage.onload = null;
    };
  }, [imageUrl, listenForProfilePictureUpdates]);

  return children;
}
