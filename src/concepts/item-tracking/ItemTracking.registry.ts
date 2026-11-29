import { registerConcept } from "@mit-sdg/sync-engine/assembly";
import spec from "@design/concepts/ItemTracking.md" with { type: "text" };
import {
  AttributeNotFound,
  InvalidAttributeKey,
  InvalidItemName,
  ItemNotFound,
  ItemTrackingConcept,
} from "./ItemTracking.ts";

export const itemTracking = registerConcept({
  class: ItemTrackingConcept,
  spec,
  refusals: {
    INVALID_ITEM_NAME: InvalidItemName,
    ITEM_NOT_FOUND: ItemNotFound,
    INVALID_ATTRIBUTE_KEY: InvalidAttributeKey,
    ATTRIBUTE_NOT_FOUND: AttributeNotFound,
  },
});
