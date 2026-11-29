// Provider marks for the sign-in buttons. Drawn inline so they render before any network request
// and stay crisp at every size. Each mark keeps its own aspect ratio (viewBox), and is never recoloured.

// Google's standard full-colour "G", as shipped in the Sign in with Google button.
// Colours are the official ones: #EA4335 red, #4285F4 blue, #FBBC05 yellow, #34A853 green.
// https://developers.google.com/identity/branding-guidelines
export function GoogleG({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden focusable="false" className="block shrink-0">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
  );
}

// GitHub's Invertocat. Monochrome only (black or white, picked by the button's theme through
// currentColor), never stretched, shadowed or recoloured. https://brand.github.com/foundations/logo
export function GitHubMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={Math.round((size * 96) / 98)} viewBox="0 0 98 96" aria-hidden focusable="false" className="block shrink-0" fill="currentColor">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M48.854 0C21.839 0 0 22 0 49.217c0 21.756 13.993 40.172 33.405 46.69 2.427.49 3.316-1.059 3.316-2.362 0-1.141-.08-5.052-.08-9.127-13.59 2.934-16.42-5.867-16.42-5.867-2.184-5.704-5.42-7.17-5.42-7.17-4.448-3.015.324-3.015.324-3.015 4.934.326 7.523 5.052 7.523 5.052 4.367 7.496 11.404 5.378 14.235 4.074.404-3.178 1.699-5.378 3.074-6.6-10.839-1.141-22.243-5.378-22.243-24.283 0-5.378 1.94-9.778 5.014-13.2-.485-1.222-2.184-6.275.486-13.038 0 0 4.125-1.304 13.426 5.052a46.97 46.97 0 0 1 12.214-1.63c4.125 0 8.33.571 12.213 1.63 9.302-6.356 13.427-5.052 13.427-5.052 2.67 6.763.97 11.816.485 13.038 3.155 3.422 5.015 7.822 5.015 13.2 0 18.905-11.404 23.06-22.324 24.283 1.78 1.548 3.316 4.481 3.316 9.126 0 6.6-.08 11.897-.08 13.526 0 1.304.89 2.853 3.316 2.364 19.412-6.52 33.405-24.935 33.405-46.691C97.707 22 75.788 0 48.854 0z"
      />
    </svg>
  );
}

// Line icons, 1.5px strokes on a 20px grid, in the text colour.
function Line({ size = 20, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden focusable="false" className="block shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export function EnvelopeIcon({ size }: { size?: number }) {
  return (
    <Line size={size}>
      <rect x="2.75" y="4.25" width="14.5" height="11.5" rx="1.75" />
      <path d="m3.25 5.25 6.75 5.5 6.75-5.5" />
    </Line>
  );
}

export function CheckIcon({ size = 16 }: { size?: number }) {
  return (
    <Line size={size}>
      <path d="m4.5 10.5 3.5 3.5 7.5-8" />
    </Line>
  );
}

export function KeyIcon({ size = 16 }: { size?: number }) {
  return (
    <Line size={size}>
      <circle cx="6.5" cy="13.5" r="3.25" />
      <path d="m8.9 11.1 7.35-7.35M13.5 6.5l2 2M11.5 8.5l1.5 1.5" />
    </Line>
  );
}

export function LockIcon({ size = 16 }: { size?: number }) {
  return (
    <Line size={size}>
      <rect x="4" y="8.75" width="12" height="8.5" rx="1.75" />
      <path d="M6.75 8.75V6.5a3.25 3.25 0 0 1 6.5 0v2.25" />
    </Line>
  );
}

export function TrashIcon({ size = 16 }: { size?: number }) {
  return (
    <Line size={size}>
      <path d="M3.75 5.75h12.5M8 5.75V4.25h4v1.5M5.25 5.75l.75 10.5h8l.75-10.5" />
    </Line>
  );
}

export function AlertIcon({ size = 18 }: { size?: number }) {
  return (
    <Line size={size}>
      <circle cx="10" cy="10" r="7.25" />
      <path d="M10 6.25v4.25M10 13.5v.25" />
    </Line>
  );
}

export function ArrowLeftIcon({ size = 16 }: { size?: number }) {
  return (
    <Line size={size}>
      <path d="M15.5 10h-11M9 4.75 3.75 10 9 15.25" />
    </Line>
  );
}
