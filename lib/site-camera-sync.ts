import type { PoolClient } from 'pg';

function normalizeSiteIds(siteIds: string[]): string[] {
  return Array.from(
    new Set(
      siteIds
        .map((siteId) => siteId?.toString().trim())
        .filter((siteId): siteId is string => Boolean(siteId)),
    ),
  );
}

// Rebuild the denormalized `sites.camera_uuids` array from the canonical cameras
// table so list/detail views stay consistent after camera creation, reassignment,
// deletion, or pending-site activation.
export async function syncSiteCameraAssignments(
  client: PoolClient,
  siteIds: string[],
): Promise<void> {
  const normalizedSiteIds = normalizeSiteIds(siteIds);

  if (!normalizedSiteIds.length) {
    return;
  }

  await client.query(
    `UPDATE sites AS s
     SET
       camera_uuids = COALESCE(camera_data.camera_ids, ARRAY[]::uuid[]),
       updated_at = CASE
         WHEN COALESCE(s.camera_uuids, ARRAY[]::uuid[]) IS DISTINCT FROM COALESCE(camera_data.camera_ids, ARRAY[]::uuid[])
           THEN now()
         ELSE s.updated_at
       END
     FROM (
       SELECT
         target_sites.id AS site_id,
         COALESCE(
           array_agg(c.id ORDER BY c.name) FILTER (WHERE c.id IS NOT NULL),
           ARRAY[]::uuid[]
         ) AS camera_ids
       FROM sites AS target_sites
       LEFT JOIN cameras AS c ON c.site_id = target_sites.id
       WHERE target_sites.id = ANY($1::uuid[])
       GROUP BY target_sites.id
     ) AS camera_data
     WHERE s.id = camera_data.site_id`,
    [normalizedSiteIds],
  );
}
