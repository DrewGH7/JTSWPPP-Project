import type {
  CameraSnapshotVisibilityState,
  SnapshotGalleryScope,
} from '@/lib/types';

export const SNAPSHOT_VISIBILITY_STATES: CameraSnapshotVisibilityState[] = [
  'transient',
  'gallery',
  'report_selected',
];

export const SNAPSHOT_GALLERY_SCOPES: SnapshotGalleryScope[] = ['curated', 'all'];

export function isCuratedSnapshotVisibilityState(
  visibilityState?: CameraSnapshotVisibilityState | null,
) {
  return visibilityState === 'gallery' || visibilityState === 'report_selected';
}

export function shouldIncludeSnapshotInGallery(
  visibilityState: CameraSnapshotVisibilityState,
  galleryScope: SnapshotGalleryScope,
) {
  return galleryScope === 'all' || isCuratedSnapshotVisibilityState(visibilityState);
}

export function formatSnapshotVisibilityLabel(
  visibilityState: CameraSnapshotVisibilityState,
) {
  if (visibilityState === 'report_selected') {
    return 'Report selected';
  }

  if (visibilityState === 'gallery') {
    return 'Saved to gallery';
  }

  return 'Transient';
}

export function getSnapshotVisibilityBadgeClass(
  visibilityState: CameraSnapshotVisibilityState,
) {
  if (visibilityState === 'report_selected') {
    return 'bg-accent/10 text-accent';
  }

  if (visibilityState === 'gallery') {
    return 'bg-success/10 text-success';
  }

  return 'bg-muted text-muted-foreground';
}
