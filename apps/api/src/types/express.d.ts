import type { SafeUser } from "../auth/auth.types.js";
import type { ScopeContext } from "../permissions/scope.js";

declare global {
  namespace Express {
    interface Request {
      user?: SafeUser;
      scopeContext?: ScopeContext;
    }
  }
}
