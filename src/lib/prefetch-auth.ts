// Imperative warm-up for the auth-modal form chunks. Called from any UI
// that's a likely entry point (sign-in trigger, guest checkout CTA, the
// auth-required tabs in the bottom nav) on mouse-enter / touch-start /
// focus — by the time the user clicks, the chunk is already in the JS
// cache and the modal can render synchronously without a skeleton.
//
// Wrapped in a once-flag so repeated hovers don't re-issue requests.
let primed = false;

export function prefetchAuthForms() {
  if (primed) return;
  primed = true;
  // Webpack/turbopack split these into separate async chunks because the
  // AuthModal imports them via `next/dynamic`. Importing here forces the
  // chunks to download in parallel, but their evaluation is still cheap
  // (each form is just a component definition, no top-level side effects).
  void import("@/app/(auth)/sign-in/form");
  void import("@/app/(auth)/sign-up/form");
}
