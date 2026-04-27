import { describe, expect, it } from 'vitest';

import { splitSetCookieHeader } from '@/proxy';

describe('splitSetCookieHeader', () => {
  it('splits combined set-cookie headers so rotated access and refresh cookies both survive', () => {
    const combinedHeader =
      'auth_token=access.jwt.value; Path=/; Max-Age=900; HttpOnly; SameSite=Lax, refresh_token=refresh.jwt.value; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax';

    expect(splitSetCookieHeader(combinedHeader)).toEqual([
      'auth_token=access.jwt.value; Path=/; Max-Age=900; HttpOnly; SameSite=Lax',
      'refresh_token=refresh.jwt.value; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax',
    ]);
  });

  it('does not split inside expires attributes', () => {
    const combinedHeader =
      'auth_token=access.jwt.value; Path=/; Expires=Wed, 25 Mar 2026 10:00:00 GMT; HttpOnly, refresh_token=refresh.jwt.value; Path=/; Max-Age=604800; HttpOnly';

    expect(splitSetCookieHeader(combinedHeader)).toEqual([
      'auth_token=access.jwt.value; Path=/; Expires=Wed, 25 Mar 2026 10:00:00 GMT; HttpOnly',
      'refresh_token=refresh.jwt.value; Path=/; Max-Age=604800; HttpOnly',
    ]);
  });
});
