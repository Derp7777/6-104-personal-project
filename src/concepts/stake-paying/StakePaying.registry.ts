import { registerConcept } from "@mit-sdg/sync-engine/assembly";
import spec from "@design/concepts/StakePaying.md" with { type: "text" };
import {
  InsufficientFlexibleShares,
  InvalidAmount,
  InvalidCost,
  InvalidFronter,
  InvalidShares,
  MemberExists,
  MemberNotFound,
  NoActiveMembers,
  SelfPayment,
  SplitExists,
  SplitNotFound,
  StakePayingConcept,
  ZeroCostItem,
} from "./StakePaying.ts";

export const stakePaying = registerConcept({
  class: StakePayingConcept,
  spec,
  refusals: {
    MEMBER_EXISTS: MemberExists,
    MEMBER_NOT_FOUND: MemberNotFound,
    SPLIT_EXISTS: SplitExists,
    SPLIT_NOT_FOUND: SplitNotFound,
    INVALID_COST: InvalidCost,
    NO_ACTIVE_MEMBERS: NoActiveMembers,
    INVALID_FRONTER: InvalidFronter,
    ZERO_COST_ITEM: ZeroCostItem,
    INVALID_SHARES: InvalidShares,
    INSUFFICIENT_FLEXIBLE_SHARES: InsufficientFlexibleShares,
    SELF_PAYMENT: SelfPayment,
    INVALID_AMOUNT: InvalidAmount,
  },
});
