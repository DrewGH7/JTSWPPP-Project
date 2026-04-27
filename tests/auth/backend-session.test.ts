import { describe, expect, it } from 'vitest';

import { toSessionUserFromBackend } from '@/lib/auth/backend-session';

describe('toSessionUserFromBackend', () => {
  it('preserves an unscoped manager company id as undefined', () => {
    const sessionUser = toSessionUserFromBackend({
      uuid: 'user-1',
      email: 'admin@example.com',
      first_name: 'Ada',
      last_name: 'Admin',
      privilege: 'super_admin',
      company_id: null,
      sites_assigned: null,
    });

    expect(sessionUser.role).toBe('super_admin');
    expect(sessionUser.companyId).toBeUndefined();
    expect(sessionUser.assignedSiteIds).toEqual([]);
  });
});
