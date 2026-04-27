export const CAMERA_PTZ_ACTIONS = [
  "pan_left",
  "pan_right",
  "tilt_up",
  "tilt_down",
  "zoom_in",
  "zoom_out",
  "preset_1",
  "preset_2",
  "preset_3",
  "stop",
] as const

export type CameraPtzAction = (typeof CAMERA_PTZ_ACTIONS)[number]

export const CAMERA_PTZ_ACTION_LABELS: Record<CameraPtzAction, string> = {
  pan_left: "Pan left",
  pan_right: "Pan right",
  tilt_up: "Tilt up",
  tilt_down: "Tilt down",
  zoom_in: "Zoom in",
  zoom_out: "Zoom out",
  preset_1: "Preset 1",
  preset_2: "Preset 2",
  preset_3: "Preset 3",
  stop: "Stop",
}

export function formatCameraPtzActionLabel(action: CameraPtzAction) {
  return CAMERA_PTZ_ACTION_LABELS[action]
}
