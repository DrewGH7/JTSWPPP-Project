import { NextResponse } from 'next/server';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function created<T>(data: T) {
  return ok(data, 201);
}

export function notFound(message = 'Not found') {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function badRequest(message = 'Bad request') {
  return NextResponse.json({ error: message }, { status: 400 });
}

export function forbidden(message = 'Forbidden') {
  return NextResponse.json({ error: message }, { status: 403 });
}

export function serverError(err: unknown) {
  console.error(err);
  const message = err instanceof Error ? err.message : 'Internal server error';
  return NextResponse.json({ error: message }, { status: 500 });
}

/**
 * Returns a 400 response when `value` is not in `allowed`, otherwise returns the validated value.
 *
 * @example
 * const severity = validateEnum(body.severity, ALERT_SEVERITIES, 'severity');
 * if (severity instanceof NextResponse) return severity;
 */
export function validateEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
): NextResponse | T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    return NextResponse.json(
      { error: `${field} must be one of: ${allowed.join(', ')}` },
      { status: 400 },
    );
  }
  return value as T;
}
