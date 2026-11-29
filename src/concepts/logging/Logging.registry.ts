import { registerConcept } from "@mit-sdg/sync-engine/assembly";
import spec from "@design/concepts/Logging.md" with { type: "text" };
import { InvalidLogEntry, LoggingConcept } from "./Logging.ts";

export const logging = registerConcept({
  class: LoggingConcept,
  spec,
  refusals: {
    INVALID_LOG_ENTRY: InvalidLogEntry,
  },
});
