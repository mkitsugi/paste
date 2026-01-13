import { app, nativeImage } from 'electron';
import path from 'node:path';
import fs from 'node:fs';

const IMAGES_DIR_NAME = 'clipboard-images';

let imagesDir: string | null = null;

export function getImagesDir(): string {
  if (!imagesDir) {
    imagesDir = path.join(app.getPath('userData'), IMAGES_DIR_NAME);
  }
  return imagesDir;
}

export function ensureImagesDir(): void {
  const dir = getImagesDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function saveImage(image: Electron.NativeImage, id: string): string {
  ensureImagesDir();

  const filePath = path.join(getImagesDir(), `${id}.png`);
  const buffer = image.toPNG();

  fs.writeFileSync(filePath, buffer);

  return filePath;
}

export function loadImage(imagePath: string): Electron.NativeImage | null {
  if (!fs.existsSync(imagePath)) {
    return null;
  }

  return nativeImage.createFromPath(imagePath);
}

export function deleteImage(imagePath: string): void {
  if (fs.existsSync(imagePath)) {
    try {
      fs.unlinkSync(imagePath);
    } catch (error) {
      console.error('Failed to delete image:', error);
    }
  }
}

export function getImageSize(imagePath: string): { width: number; height: number } | null {
  const image = loadImage(imagePath);
  if (!image) return null;

  const size = image.getSize();
  return { width: size.width, height: size.height };
}

export function cleanupOrphanedImages(validImagePaths: Set<string>): void {
  const dir = getImagesDir();
  if (!fs.existsSync(dir)) return;

  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (!validImagePaths.has(filePath)) {
      deleteImage(filePath);
    }
  }
}
