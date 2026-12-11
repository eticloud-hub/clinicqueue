export class AppError extends Error {
  declare statusCode: number;
  declare errorCode: string;

  constructor(message: string, statusCode = 500, errorCode = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class SlotConflictError extends AppError {
  constructor(message = 'Slot already booked') {
    super(message, 409, 'SLOT_ALREADY_BOOKED');
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}

export class ValidationError extends AppError {
  constructor(message: string, ...params: unknown[]) {
    super(
      typeof message === 'string' ? message.replace(/%s/g, () => String(params.shift())) : message,
      400,
      'VALIDATION_ERROR'
    );
  }
}