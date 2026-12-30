/**
 * Stops pinch gestures from magnifying the page. A magnified page pushes the HUD and the
 * activity prompt off screen, and the map camera then swallows the pinch back out.
 * Touchscreen pinches are blocked with `touch-action` in index.html.
 */

const isMagnified = () => (window.visualViewport?.scale ?? 1) > 1.01;

/** Chromium and Firefox report a trackpad pinch as a wheel event with ctrlKey set. */
function onWheel(e) {
  if (!e.ctrlKey) return;
  if (e.deltaY > 0 && isMagnified()) {
    // Already magnified: hand the pinch-out to the browser ahead of the map camera.
    e.stopPropagation();
    return;
  }
  // Cancelling only the default action leaves the event free to zoom the map camera.
  e.preventDefault();
}

/** Safari reports a trackpad pinch as its own gesture events. */
function onGesture(e) {
  if (!isMagnified()) e.preventDefault();
}

export function installPinchGuard() {
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(type, onGesture, { passive: false });
  }
}
