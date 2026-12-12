/** Typed errors shared by modules and route handlers. */

export class NotFound extends Error {
  readonly code = 'not_found';
  constructor(message = 'Not found') {
    super(message);
    this.name = 'NotFound';
  }
}

/** No valid session (signed out, tampered or expired cookie). Rendered as HTTP 401. */
export class Unauthorized extends Error {
  readonly code = 'unauthorized';
  constructor(message = 'Sign in first') {
    super(message);
    this.name = 'Unauthorized';
  }
}

export class Forbidden extends Error {
  readonly code = 'forbidden';
  constructor(message = 'Forbidden') {
    super(message);
    this.name = 'Forbidden';
  }
}

export class ValidationError extends Error {
  readonly code = 'validation';
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** The database (or another required service) cannot be reached. Rendered as HTTP 503. */
export class ServiceUnavailable extends Error {
  readonly code = 'service_unavailable';
  constructor(message = 'Service unavailable', options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ServiceUnavailable';
  }
}
