import { canManageTargetRole } from '@/lib/auth/access'
import type { User, UserRole } from '@/types'

export interface AssignTeamEntry {
  user: User
  isAssigned: boolean
  notes: string[]
}

interface BuildAssignTeamEntriesOptions {
  actorRole: UserRole
  selectedSiteCompanyId?: string
  directoryUsers: User[]
  assignedUsers: User[]
}

function mergeUserRecords(directoryUser: User | undefined, assignedUser: User): User {
  if (!directoryUser) {
    return assignedUser
  }

  return {
    ...assignedUser,
    ...directoryUser,
    companyId: directoryUser.companyId ?? assignedUser.companyId,
    assignedSiteIds: directoryUser.assignedSiteIds ?? assignedUser.assignedSiteIds,
    accountStatus: directoryUser.accountStatus ?? assignedUser.accountStatus,
    disabledAt: directoryUser.disabledAt ?? assignedUser.disabledAt,
  }
}

function compareAssignTeamEntries(left: AssignTeamEntry, right: AssignTeamEntry): number {
  if (left.isAssigned !== right.isAssigned) {
    return left.isAssigned ? -1 : 1
  }

  return left.user.name.localeCompare(right.user.name)
}

export function buildAssignTeamEntries({
  actorRole,
  selectedSiteCompanyId,
  directoryUsers,
  assignedUsers,
}: BuildAssignTeamEntriesOptions): AssignTeamEntry[] {
  const directoryUsersById = new Map(directoryUsers.map((entry) => [entry.id, entry]))
  const entriesById = new Map<string, AssignTeamEntry>()

  for (const user of directoryUsers) {
    if (!canManageTargetRole(actorRole, user.role)) {
      continue
    }

    if ((user.accountStatus ?? 'active') === 'disabled') {
      continue
    }

    if (selectedSiteCompanyId && user.companyId !== selectedSiteCompanyId) {
      continue
    }

    entriesById.set(user.id, {
      user,
      isAssigned: false,
      notes: [],
    })
  }

  for (const assignedUser of assignedUsers) {
    const user = mergeUserRecords(directoryUsersById.get(assignedUser.id), assignedUser)
    const notes: string[] = []

    if (selectedSiteCompanyId && user.companyId && user.companyId !== selectedSiteCompanyId) {
      notes.push('Assigned from another company')
    }

    if (!canManageTargetRole(actorRole, user.role)) {
      notes.push('Assigned outside current role scope')
    }

    if ((user.accountStatus ?? 'active') === 'disabled') {
      notes.push('Disabled account')
    }

    entriesById.set(user.id, {
      user,
      isAssigned: true,
      notes,
    })
  }

  return Array.from(entriesById.values()).sort(compareAssignTeamEntries)
}
