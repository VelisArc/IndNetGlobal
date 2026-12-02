export interface StorageAdapter {
  provider: string;
  putObject(
    bucket: any,
    key: string,
    stream: NodeJS.ReadableStream,
    size: number,
    mimeType: string,
  ): Promise<{ etag: string; version_id?: string }>;
  getObject(
    bucket: any,
    key: string,
  ): Promise<{ stream: NodeJS.ReadableStream; size: number; mime_type: string }>;
  deleteObject(bucket: any, key: string): Promise<void>;
  getPresignedUrl(
    bucket: any,
    key: string,
    operation: 'get' | 'put',
    expiresInSeconds: number,
  ): Promise<string>;
  multipartInitiate(
    bucket: any,
    key: string,
    contentType?: string,
  ): Promise<{ upload_id: string }>;
  multipartUploadPart(
    bucket: any,
    key: string,
    uploadId: string,
    partNumber: number,
    stream: NodeJS.ReadableStream,
    size: number,
  ): Promise<{ etag: string }>;
  multipartComplete(
    bucket: any,
    uploadId: string,
    parts: Array<{ part_number: number; etag: string; size: number }>,
  ): Promise<{ etag: string }>;
  multipartAbort(bucket: any, uploadId: string): Promise<void>;
  bucketExists(bucket: any): Promise<boolean>;
}
