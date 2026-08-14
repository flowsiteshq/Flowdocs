export const GOOGLE_CALLBACK_PATH = "/api/auth/google/callback";

export function buildGoogleCallbackUrl(publicOrigin: string): string {
  return new URL(GOOGLE_CALLBACK_PATH, publicOrigin).toString();
}

export function googleOpenId(subject: string): string {
  return `google:${subject}`;
}
