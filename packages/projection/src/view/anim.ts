import type { Transition } from "../types";

/** One of the two pictures of a transition: Web Animations keyframes over the whole duration. */
export type Frames = Keyframe[];

/** The picture that comes in. `overlay`: a layer you can see through (titles, logos). */
export function enterFrames(t: Transition, overlay: boolean): Frames | null {
  switch (t.type) {
    case "cut":
      return null;
    case "dissolve":
      return [{ opacity: 0 }, { opacity: 1 }];
    case "black":
      return [{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1 }];
    case "wipe":
      return [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }];
    case "push":
      return [{ transform: "translateX(100%)" }, { transform: "translateX(0)" }];
    case "iris":
      return overlay ? [{ opacity: 0 }, { opacity: 1 }] : [{ clipPath: "circle(0% at 50% 50%)" }, { clipPath: "circle(75% at 50% 50%)" }];
  }
}

/**
 * The picture that goes out. Under a picture that covers everything it stays still (a dissolve never dips to black);
 * where nothing covers it (`covered` false: a see-through layer, or a layer being cleared) it goes on its own.
 */
export function leaveFrames(t: Transition, covered: boolean): Frames | null {
  switch (t.type) {
    case "cut":
      return null;
    case "black":
      return [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }];
    case "push":
      return [{ transform: "translateX(0)" }, { transform: "translateX(-100%)" }];
    case "dissolve":
      return covered ? null : [{ opacity: 1 }, { opacity: 0 }];
    case "wipe":
      return covered ? null : [{ clipPath: "inset(0 0 0 0%)" }, { clipPath: "inset(0 0 0 100%)" }];
    case "iris":
      return covered ? null : [{ opacity: 1 }, { opacity: 0 }];
  }
}
