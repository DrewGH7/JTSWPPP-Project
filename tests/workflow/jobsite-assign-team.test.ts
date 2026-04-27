import { describe, expect, it } from 'vitest'

import { buildAssignTeamEntries } from '@/lib/jobsite-assign-team'
import type { User } from '@/types'

function buildUser(overrides: Partial<User>): User {
  return {
    id: overrides.id ?? 'user-1',
    email: overrides.email ?? 'user@example.com',
    name: overrides.name ?? 'Test User',
    role: overrides.role ?? 'inspector',
    companyId: overrides.companyId ?? 'company-1',
    accountStatus: overrides.accountStatus ?? 'active',
    createdAt: overrides.createdAt ?? '2026-04-06T00:00:00.000Z',
    assignedSiteIds: overrides.assignedSiteIds ?? [],
    disabledAt: overrides.disabledAt ?? null,
  }
}

describe('buildAssignTeamEntries', () => {
  it('keeps explicitly assigned users visible even when they are outside the site company scope', () => {
    const directoryUsers = [
      buildUser({
        id: 'same-company-user',
        name: 'Same Company Inspector',
        companyId: 'company-1',
      }),
      buildUser({
        id: 'cross-company-user',
        name: 'Inspector Dill',
        companyId: 'company-2',
      }),
    ]

    const entries = buildAssignTeamEntries({
      actorRole: 'super_admin',
      selectedSiteCompanyId: 'company-1',
      directoryUsers,
      assignedUsers: [directoryUsers[1]],
    })

    expect(entries.map((entry) => entry.user.id)).toEqual([
      'cross-company-user',
      'same-company-user',
    ])
    expect(entries[0]).toMatchObject({
      isAssigned: true,
      notes: ['Assigned from another company'],
    })
  })

  it('keeps disabled assigned users visible while excluding disabled unassigned users', () => {
    const disabledAssignedUser = buildUser({
      id: 'disabled-assigned-user',
      name: 'Disabled Inspector',
      accountStatus: 'disabled',
      disabledAt: '2026-04-05T00:00:00.000Z',
    })
    const disabledUnassignedUser = buildUser({
      id: 'disabled-unassigned-user',
      name: 'Disabled Unassigned',
      accountStatus: 'disabled',
      disabledAt: '2026-04-05T00:00:00.000Z',
    })

    const entries = buildAssignTeamEntries({
      actorRole: 'admin',
      selectedSiteCompanyId: 'company-1',
      directoryUsers: [disabledAssignedUser, disabledUnassignedUser],
      assignedUsers: [disabledAssignedUser],
    })

    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      user: { id: 'disabled-assigned-user' },
      isAssigned: true,
      notes: ['Disabled account'],
    })
  })
})
