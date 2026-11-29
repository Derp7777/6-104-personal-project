import { conceptSet } from "@mit-sdg/sync-engine/assembly";
import { authenticating } from "./concepts/authenticating/Authenticating.registry.ts";
import { itemTracking } from "./concepts/item-tracking/ItemTracking.registry.ts";
import { logging } from "./concepts/logging/Logging.registry.ts";
import { sessioning } from "./concepts/sessioning/Sessioning.registry.ts";
import { stakePaying } from "./concepts/stake-paying/StakePaying.registry.ts";

export const applicationConceptSet = conceptSet({
  Authenticating: authenticating,
  Sessioning: sessioning,
  ItemTracking: itemTracking,
  StakePaying: stakePaying,
  Logging: logging,
});

export const { concepts } = applicationConceptSet;
