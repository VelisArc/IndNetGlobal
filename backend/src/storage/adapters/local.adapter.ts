import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

import { StorageBucket } from '../entities/storage-bucket.entity';
import { StorageAdapter } from '../storage.adapter';

export const LOCAL_STORAGE_ROOT = process.env.STORAGE_LOCAL_ROOT || './storage';

@Injectable()
export class LocalStorageAdapter implements StorageAdapter {
  private readonly logger = new Logger(LocalStorageAdapter.name);
  readonly provider = 'local';

  constructor() {
    fs.mkdirSync(LOCAL_STORAGE_ROOT, { recursive: true });
  }

  private bucketPath(bucket: StorageBucket): string {
    return path.join(LOCAL_STORAGE_ROOT, bucket.slug);
  }

  private objectPath(bucket: StorageBucket, key: string): string {
    return path.join(this.bucketPath(bucket), key);
  }

  async putObject(
    bucket: StorageBucket,
    key: string,
    stream: NodeJS.ReadableStream,
    size: number,
    mimeType: string,
  ): Promise<{ etag: string; version_id?: string }> {
    const fullPath = this.objectPath(bucket, key);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });

    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const buffer = Buffer.concat(chunks);

    fs.writeFileSync(fullPath, buffer);
    const etag = crypto.createHash('md5').update(buffer).digest('hex');

    return { etag, version_id: etag };
  }

  async getObject(
    bucket: StorageBucket,
    key: string,
  ): Promise<{ stream: NodeJS.ReadableStream; size: number; mime_type: string }> {
    const fullPath = this.objectPath(bucket, key);
    if (!fs.existsSync(fullPath)) throw new BadRequestException('Object not found in local storage');
    const stat = fs.statSync(fullPath);
    const stream = fs.createReadStream(fullPath);
    return { stream, size: stat.size, mime_type: 'application/octet-stream' };
  }

  async deleteObject(bucket: StorageBucket, key: string): Promise<void> {
    const fullPath = this.objectPath(bucket, key);
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  }

  async getPresignedUrl(
    bucket: StorageBucket,
    key: string,
    operation: 'get' | 'put',
    expiresInSeconds: number,
  ): Promise<string> {
    const fullPath = this.objectPath(bucket, key);
    const exists = fs.existsSync(fullPath);
    return `${process.env.API_PUBLIC_URL || 'http://localhost:3001'}/api/v1/private/storage/objects/${key}?signed=true&expires=${expiresInSeconds}&exists=${exists}`;
  }

  async multipartInitiate(bucket: StorageBucket, key: string, contentType?: string): Promise<{ upload_id: string }> {
    return { upload_id: crypto.randomBytes(16).toString('hex') };
  }

  async multipartUploadPart(
    bucket: StorageBucket,
    key: string,
    uploadId: string,
    partNumber: number,
    stream: NodeJS.ReadableStream,
    size: number,
  ): Promise<{ etag: string }> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const buffer = Buffer.concat(chunks);
    const etag = crypto.createHash('md5').update(buffer).digest('hex');
    return { etag };
  }

  async multipartComplete(
    bucket: StorageBucket,
    uploadId: string,
    parts: Array<{ part_number: number; etag: string; size: number }>,
  ): Promise<{ etag: string }> {
    return { etag: crypto.createHash('md5').update(JSON.stringify(parts)).digest('hex') };
  }

  async multipartAbort(bucket: StorageBucket, uploadId: string): Promise<void> {
    return;
  }

  async bucketExists(bucket: StorageBucket): Promise<boolean> {
    return fs.existsSync(this.bucketPath(bucket));
  }
}
