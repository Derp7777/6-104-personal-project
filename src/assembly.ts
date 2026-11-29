import { assemble } from "@mit-sdg/sync-engine/assembly";
import type { Db } from "mongodb";
import { AuthenticatingConcept } from "./concepts/authenticating/Authenticating.ts";
import { ItemTrackingConcept } from "./concepts/item-tracking/ItemTracking.ts";
import { LoggingConcept } from "./concepts/logging/Logging.ts";
import { SessioningConcept } from "./concepts/sessioning/Sessioning.ts";
import { StakePayingConcept } from "./concepts/stake-paying/StakePaying.ts";
import { composition as householdComposition } from "./compositions/Household.ts";
import { composition as sessionsComposition } from "./compositions/Sessions.ts";
import { applicationConceptSet } from "./concepts.ts";
import { db as defaultDb } from "./db.ts";

export function assembleApplication(targetDb: Db = defaultDb, clock?: () => Date) {
  return assemble({
    conceptSet: applicationConceptSet,
    instances: {
      Authenticating: new AuthenticatingConcept(targetDb),
      Sessioning: new SessioningConcept(targetDb),
      ItemTracking: new ItemTrackingConcept(targetDb),
      StakePaying: new StakePayingConcept(targetDb),
      Logging: new LoggingConcept(targetDb),
    },
    composition: {
      Sessions: sessionsComposition,
      Household: householdComposition,
    },
    ...(clock ? { clock } : {}),
  });
}
