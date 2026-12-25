import { recordLogout } from "@/infrastructure/auth/session-events";
import { mobileJson, withMobileUser } from "../../http";

// The app forgets its token on its own; this only leaves the audit record.
export function POST(request: Request) {
  return withMobileUser(request, async (user) => {
    await recordLogout(user.id, "App móvil");
    return mobileJson({ ok: true });
  });
}
