"use client";
// Browser side of Better Auth. Same origin, so it calls /api/auth on whichever host served the page
// (and stays inside the CSP's connect-src 'self').
import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
