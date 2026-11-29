import { registerConcept } from "@mit-sdg/sync-engine/assembly";
import spec from "@design/concepts/Authenticating.md" with { type: "text" };
import {
  AccountInactive,
  AccountNotFound,
  AlreadyActive,
  AlreadyInactive,
  AuthenticatingConcept,
  InvalidCredentials,
  InvalidUsername,
  UsernameTaken,
  WeakPassword,
} from "./Authenticating.ts";

export const authenticating = registerConcept({
  class: AuthenticatingConcept,
  spec,
  refusals: {
    INVALID_USERNAME: InvalidUsername,
    WEAK_PASSWORD: WeakPassword,
    USERNAME_TAKEN: UsernameTaken,
    INVALID_CREDENTIALS: InvalidCredentials,
    ACCOUNT_INACTIVE: AccountInactive,
    ACCOUNT_NOT_FOUND: AccountNotFound,
    ALREADY_INACTIVE: AlreadyInactive,
    ALREADY_ACTIVE: AlreadyActive,
  },
});
