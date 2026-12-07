export type Capture3DPreset = "iso" | "front" | "right" | "top" | "current";

type Capture3DFn = (preset: Capture3DPreset) => string | null;
type Capture2DFn = () => string | null;

let capture3DHandler: Capture3DFn | null = null;
let capture2DHandler: Capture2DFn | null = null;

export function registerViewport3DCapture(fn: Capture3DFn | null) {
  capture3DHandler = fn;
}

export function registerViewport2DCapture(fn: Capture2DFn | null) {
  capture2DHandler = fn;
}

export function captureViewport3DPng(preset: Capture3DPreset): string | null {
  if (!capture3DHandler) return null;
  return capture3DHandler(preset);
}

export function captureViewport2DPng(): string | null {
  if (!capture2DHandler) return null;
  return capture2DHandler();
}
