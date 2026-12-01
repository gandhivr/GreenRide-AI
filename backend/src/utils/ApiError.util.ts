export class ApiError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  /** Optional machine-readable reason (e.g. MFA_ENROLLMENT_REQUIRED) returned as `code`. */
  public code?: string;

  static withCode(statusCode: number, message: string, code: string): ApiError {
    const error = new ApiError(statusCode, message);
    error.code = code;
    return error;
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
