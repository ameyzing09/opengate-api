export interface StoredObjectRef {
  bucket: string;
  key: string;
}

export interface StoredObject {
  body: Buffer;
  contentType: string;
}

/**
 * Private object storage. Deliberately exposes NO URL generation: bytes are
 * only ever served through authenticated API routes.
 */
export interface IObjectStorage {
  putObject(
    bucket: string,
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<StoredObjectRef>;
  getObject(bucket: string, key: string): Promise<StoredObject | null>;
}

export const OBJECT_STORAGE = Symbol('IObjectStorage');
