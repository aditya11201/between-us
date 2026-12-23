import { flushSync } from "react-dom";

const swapping = new WeakSet();

// Music on macOS has two windows: one fades out, then the other is simply there.
export async function swapWindow(element, commit) {
  if (swapping.has(element)) return;
  if (!element?.animate || document.hidden
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches
    || document.documentElement.classList.contains("reduce-motion")) {
    commit();
    return;
  }
  swapping.add(element);
  let fade;
  try {
    fade = element.animate(
      { opacity: 0, transform: `${element.style.transform} scale(.98)` },
      { duration: 165, easing: "ease-out", fill: "forwards" },
    );
    await fade.finished;
  } catch {
    // A cancelled fade must still end in the new layout.
  }
  try {
    if (!element.isConnected) return;
    flushSync(commit);
    try {
      // Without a fill, the window is visible again however this animation ends.
      const hold = element.animate({ opacity: [0, 0] }, 100);
      fade?.cancel();
      for (const animation of element.getAnimations()) {
        if (animation.transitionProperty) animation.finish();
      }
      await hold.finished;
    } catch {
      // A failed hold only shows the new layout sooner.
    }
  } finally {
    fade?.cancel();
    swapping.delete(element);
  }
}
