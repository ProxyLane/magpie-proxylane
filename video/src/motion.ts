import {Easing, spring, SpringConfig, useCurrentFrame, useVideoConfig} from 'remotion';

/** A confident landing with a hint of overshoot, used for most elements. */
export const SNAPPY: Partial<SpringConfig> = {damping: 15, stiffness: 140, mass: 0.9};
/** No overshoot, for camera moves and large surfaces. */
export const SMOOTH: Partial<SpringConfig> = {damping: 200};
/** Weighty settle for the logo. */
export const HEAVY: Partial<SpringConfig> = {damping: 13, stiffness: 90, mass: 1.4};

export const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);

/** Spring progress for an element that lands at scene-local frame `at`. */
export const useAppear = (at: number, config: Partial<SpringConfig> = SNAPPY, durationInFrames?: number): number => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - at, fps, config, durationInFrames});
};

/** Same as useAppear, for use inside loops where hooks are not allowed. */
export const appear = (frame: number, fps: number, at: number, config: Partial<SpringConfig> = SNAPPY): number =>
  spring({frame: frame - at, fps, config});

export const lerp = (from: number, to: number, progress: number): number => from + (to - from) * progress;
