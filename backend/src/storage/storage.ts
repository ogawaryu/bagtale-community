import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

/**
 * Where the photos live. Development writes to a folder (UPLOADS_DIR, git-ignored) that
 * `/media` serves; production writes to Oracle Object Storage through its S3-compatible API
 * (S3_*), a public-read bucket the browser loads from directly (MEDIA_PUBLIC_URL). Keys are never
 * rewritten (a new photo gets a new key), so the files can be cached forever.
 */
interface Driver {
  put(key: string, data: Buffer, type: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/**
 * The uploads folder in development, resolved from the backend's folder. Not under `data/`: Docker
 * creates that one as root (PostgreSQL, the model), and the backend couldn't write there.
 */
export function uploadsDir(config: ConfigService): string {
  return resolve(config.get<string>('UPLOADS_DIR') ?? '../uploads');
}

function local(root: string): Driver {
  const path = (key: string) => {
    const file = resolve(root, key);
    if (!file.startsWith(root + sep))
      throw new Error(`Bad storage key: ${key}`);
    return file;
  };
  return {
    async put(key, data) {
      await mkdir(dirname(path(key)), { recursive: true });
      await writeFile(path(key), data);
    },
    async remove(key) {
      const file = path(key);
      await rm(file, { force: true });
      // Folders left empty go too (stories/<story>/<slide>/), up to the uploads root.
      for (
        let folder = dirname(file);
        folder !== root && folder.startsWith(root + sep);
        folder = dirname(folder)
      ) {
        try {
          await rmdir(folder);
        } catch {
          break; // Not empty (or already gone): the folders above aren't either.
        }
      }
    },
  };
}

function s3(config: ConfigService): Driver {
  const env = (name: string) => {
    const value = config.get<string>(name);
    if (!value)
      throw new Error(`Set ${name} for the photo storage (see .env.example).`);
    return value;
  };
  const client = new S3Client({
    // https://<namespace>.compat.objectstorage.<region>.oraclecloud.com
    endpoint: env('S3_ENDPOINT'),
    region: env('S3_REGION'),
    // Oracle's S3 API only answers path-style requests.
    forcePathStyle: true,
    credentials: {
      accessKeyId: env('S3_ACCESS_KEY'),
      secretAccessKey: env('S3_SECRET_KEY'),
    },
  });
  const Bucket = env('S3_BUCKET');
  return {
    async put(key, data, type) {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: data,
          ContentType: type,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
  };
}

/** STORAGE_DRIVER picks it: `local` (default) or `s3` (Oracle Object Storage). */
@Injectable()
export class Storage {
  private readonly logger = new Logger(Storage.name);
  private readonly driver: Driver;
  private readonly publicUrl: string;

  constructor(config: ConfigService) {
    this.driver =
      config.get<string>('STORAGE_DRIVER') === 's3'
        ? s3(config)
        : local(uploadsDir(config));
    this.publicUrl = (
      config.get<string>('MEDIA_PUBLIC_URL') ?? 'http://localhost:3000/media'
    ).replace(/\/$/, '');
  }

  async put(key: string, data: Buffer, type: string): Promise<void> {
    try {
      await this.driver.put(key, data, type);
    } catch (error) {
      this.logger.error(`Couldn't store ${key}: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'Não foi possível guardar a foto agora. Tente de novo em instantes.',
      );
    }
  }

  /** Removes files, logging (not failing) the ones that won't go: the rows are already gone. */
  async remove(keys: string[]): Promise<void> {
    await Promise.all(
      keys.map((key) =>
        this.driver.remove(key).catch((error: Error) => {
          this.logger.warn(`Couldn't remove ${key}: ${error.message}`);
        }),
      ),
    );
  }

  /** Where the browser loads a stored file from. */
  url(key: string): string {
    return `${this.publicUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
  }
}
