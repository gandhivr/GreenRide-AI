export class ApiError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  /** Optional machine-readable reason (e.g. MFA_ENROLLMENT_REQUIRED) returned as `code`. */
  public code?: string;
  /** Optional structured data for the client (e.g. which gates exist). Never put secrets or documents here. */
  public details?: Record<string, unknown>;

  static withCode(statusCode: number, message: string, code: string): ApiError {
    const error = new ApiError(statusCode, message);
    error.code = code;
    return error;
  }

  /** Attach `details` (returned to the client next to `code`). Returns the same error for chaining. */
  withDetails(details: Record<string, unknown>): this {
    this.details = details;
    return this;
  }

  constructor(statusCode: number, message: string, isOperational = true, stack = '') {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}
