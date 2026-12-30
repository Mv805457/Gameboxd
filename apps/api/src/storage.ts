import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, basename } from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { config } from './config';
import { AppError } from './errors';

export type UploadInput = {
  buffer: Buffer;
  mimetype: string;
  folder: 'avatars' | 'banners';
};

export type UploadResult = { url: string; provider: 'cloudinary' | 'local' };

export interface UploadStorage {
  provider: 'cloudinary' | 'local';
  store(input: UploadInput): Promise<UploadResult>;
}

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export function detectImageMime(buffer: Buffer): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
    return 'image/jpeg';
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'image/png';
  if (
    buffer.length >= 6 &&
    (buffer.subarray(0, 6).toString('ascii') === 'GIF87a' ||
      buffer.subarray(0, 6).toString('ascii') === 'GIF89a')
  )
    return 'image/gif';
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'image/webp';
  return null;
}

export function createUploadStorage(overrides?: {
  cloudName?: string;
  apiKey?: string;
  apiSecret?: string;
  folder?: string;
  uploadDir?: string;
  webOrigin?: string;
}): UploadStorage {
  const cloudName = overrides?.cloudName ?? config.CLOUDINARY_CLOUD_NAME;
  const apiKey = overrides?.apiKey ?? config.CLOUDINARY_API_KEY;
  const apiSecret = overrides?.apiSecret ?? config.CLOUDINARY_API_SECRET;
  const folder = overrides?.folder ?? config.CLOUDINARY_FOLDER;
  const uploadDir = resolve(overrides?.uploadDir ?? config.UPLOAD_DIR);
  const webOrigin = overrides?.webOrigin ?? config.WEB_ORIGIN;

  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    return {
      provider: 'cloudinary',
      async store(input) {
        const result = await new Promise<{ secure_url?: string }>((resolveUpload, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            {
              folder: `${folder}/${input.folder}`,
              resource_type: 'image',
              allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
              transformation: [{ width: 1600, height: 1600, crop: 'limit' }],
            },
            (error, uploaded) => {
              if (error) reject(error);
              else resolveUpload(uploaded ?? {});
            },
          );
          stream.end(input.buffer);
        });
        if (!result.secure_url)
          throw new AppError(502, 'UPLOAD_FAILED', 'The image could not be stored.');
        return { url: result.secure_url, provider: 'cloudinary' };
      },
    };
  }

  return {
    provider: 'local',
    async store(input) {
      const mime = detectImageMime(input.buffer);
      if (!mime)
        throw new AppError(400, 'INVALID_IMAGE', 'Upload a valid JPEG, PNG, WebP or GIF image.');
      const extension = extensions[mime] ?? 'bin';
      const safeFolder = basename(input.folder);
      const directory = resolve(uploadDir, safeFolder);
      await mkdir(directory, { recursive: true });
      const filename = `${randomUUID()}.${extension}`;
      await writeFile(resolve(directory, filename), input.buffer);
      return {
        url: `${webOrigin}/api/v1/uploads/${safeFolder}/${filename}`,
        provider: 'local',
      };
    },
  };
}
