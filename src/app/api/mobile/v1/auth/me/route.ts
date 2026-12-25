import { mobileJson, withMobileUser } from "../../http";

// The app asks on opening whether its saved session is still good.
export function GET(request: Request) {
  return withMobileUser(request, async (user) => mobileJson({ user }));
}
