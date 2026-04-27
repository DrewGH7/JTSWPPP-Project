import { randomUUID } from 'crypto'

import type { JobsiteLifecycleStatus } from '@/lib/types'
import type { UserRole } from '@/types'

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function buildSitePublicSlug(name: string): string {
  const baseSlug = slugify(name) || 'jobsite'
  return `${baseSlug}-${randomUUID().slice(0, 8)}`
}

export function getInitialJobsiteLifecycleStatus(
  actorRole: UserRole,
): JobsiteLifecycleStatus {
  void actorRole
  return 'pending'
}

export function isManagerRole(role: UserRole): boolean {
  return role === 'admin' || role === 'super_admin'
}
