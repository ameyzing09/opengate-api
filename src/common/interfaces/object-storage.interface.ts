export interface StoredObjectRef {
  bucket: string;
  key: string;
}

export interface IObjectStorage {
  putObject(
    bucket: string,
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<StoredObjectRef>;
  getSignedUrl(bucket: string, key: string, expiresSeconds: number): Promise<string>;
}

export const OBJECT_STORAGE = Symbol('IObjectStorage');