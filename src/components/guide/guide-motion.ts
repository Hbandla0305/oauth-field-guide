// Keyframes for the guide page, kept with the guide rather than in globals.css. They are plain CSS
// so they run from the server HTML: nothing waits for JavaScript to become visible, and every
// keyframe ends on the element's normal state. Transform, scale and opacity only. With reduced
// motion none of them apply.
export const GUIDE_MOTION_CSS = `
@keyframes og-roll { from { opacity: 0; transform: translateY(70%); } }
@keyframes og-grow { from { scale: 0 1; } }
@keyframes og-fade { from { opacity: 0; } }
@media (prefers-reduced-motion: no-preference) {
  .og-roll { display: inline-block; animation: og-roll 760ms var(--ease-out-expo) both; animation-delay: var(--og-d, 0ms); }
  .og-rail figure > div:first-child > span { animation: og-grow 1100ms var(--ease-out-expo) both; }
  .og-rail figure > div:first-child > span:nth-child(1) { animation-delay: 260ms; }
  .og-rail figure > div:first-child > span:nth-child(2) { animation-delay: 520ms; }
  .og-rail figure > div:first-child > span:nth-child(3) { animation-delay: 620ms; }
  .og-rail figure > div:last-child { animation: og-fade 600ms ease-out 700ms both; }
  .og-chunk { animation: og-fade 420ms ease-out both; }
}
`;
