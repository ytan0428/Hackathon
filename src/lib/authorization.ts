import { auth } from "./auth";

export async function getRequestUser(request: Request) {
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  return session?.user ?? null;
}

export function isSameOrigin(request: Request): boolean {
  const baseURL = process.env.BETTER_AUTH_URL;
  const origin = request.headers.get("origin");

  if (!baseURL || !origin) {
    return false;
  }

  return origin === new URL(baseURL).origin;
}
