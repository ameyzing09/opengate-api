export interface HttpErrorResponse {
  statusCode: number;
  code: string;
  message: string;
  version: string;
  details?: string[];
}

export interface NestHttpExceptionBody {
  statusCode?: number;
  message?: string | string[];
  error?: string;
  code?: string;
  details?: string[];
}