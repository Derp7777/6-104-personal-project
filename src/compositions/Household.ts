import type { EndpointValidator } from "@mit-sdg/sync-engine/boundary";
import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { each, form, former, no, now, reaction, when, where, whether } from "@mit-sdg/sync-engine/language";
import { concepts } from "../concepts.ts";
import {
  activityOutput,
  adjustStakeInput,
  deleteItemInput,
  itemOutput,
  okOutput,
  overviewOutput,
  overrideStakeInput,
  recordPaymentInput,
  refillItemInput,
  registerItemInput,
  removeAttributeInput,
  sessionOnlyInput,
  setAttributeInput,
  updateItemInput,
} from "./validators.ts";

const { Authenticating, ItemTracking, Logging, Sessioning, StakePaying } = concepts;

const itemNotFoundError: EndpointValidator = (value) =>
  value === "ITEM_NOT_FOUND" ? { ok: true } : { ok: false, detail: "error must be ITEM_NOT_FOUND" };

const SyncMemberOnRegister = reaction(({ account }) =>
  when(Authenticating.register({}).responds({ account })).then(
    StakePaying.addMember({ member: account }),
  ),
);

const CopyAttributesOnRefill = reaction(({ sourceItem, newItem, key, value }) =>
  when(StakePaying.duplicateSplit({ sourceItem }).responds({ item: newItem }))
    .where(ItemTracking._attributesFor({ item: sourceItem }).is({ key, value }))
    .then(ItemTracking.setAttribute({ item: newItem, key, value })),
);

const ResetRefillStatusOnDuplicate = reaction(({ sourceItem, newItem }) =>
  when(StakePaying.duplicateSplit({ sourceItem }).responds({ item: newItem }))
    .afterFlowSettles()
    .then(ItemTracking.setAttribute({ item: newItem, key: "needsRefill", value: "false" }))
    .then(ItemTracking.setAttribute({ item: sourceItem, key: "needsRefill", value: "false" })),
);

const CleanupOrphanItemOnSplitRefusal = reaction(({ item }) =>
  when(StakePaying.registerSplit({ item }).refuses({})).then(ItemTracking.remove({ item })),
);

const HouseholdOverview = former(
  "household overview",
  (
    _input,
    {
      item,
      name,
      costCents,
      fronter,
      key,
      value,
      member,
      percentage,
      shareCents,
      manual,
      balanceMember,
      netBalanceCents,
      active,
    },
  ) =>
    form({
      items: each(ItemTracking._listAll({}).is({ item, name }))
        .where(whether(StakePaying._getSplit({ item }).is({ costCents, fronter })))
        .form({
          item,
          name,
          costCents,
          fronter,
          attributes: each(ItemTracking._attributesFor({ item }).is({ key, value })).form({
            key,
            value,
          }),
          shares: each(
            StakePaying._sharesFor({ item }).is({ member, percentage, shareCents, manual }),
          ).form({
            member,
            percentage,
            shareCents,
            manual,
          }),
        }),
      balances: each(
        StakePaying._listBalances({}).is({ member: balanceMember, netBalanceCents, active }),
      ).form({
        member: balanceMember,
        netBalanceCents,
        active,
      }),
    }),
);

const ActivityFeed = former(
  "activity feed for (member)",
  (
    { member },
    {
      entry,
      actor,
      action,
      detail,
      target,
      occurredAt,
      notifEntry,
      notifActor,
      notifAction,
      notifDetail,
      notifOccurredAt,
    },
  ) =>
    form({
      entries: each(
        Logging._listRecent({ limit: 50 }).is({ entry, actor, action, detail, target, occurredAt }),
      ).form({
        entry,
        actor,
        action,
        detail,
        target,
        occurredAt,
      }),
      notifications: each(
        Logging._forTarget({ target: member }).is({
          entry: notifEntry,
          actor: notifActor,
          action: notifAction,
          detail: notifDetail,
          occurredAt: notifOccurredAt,
        }),
      ).form({
        entry: notifEntry,
        actor: notifActor,
        action: notifAction,
        detail: notifDetail,
        occurredAt: notifOccurredAt,
      }),
    }),
);

const GetOverview = endpoint(
  "/household/overview",
  ({ session, username, occurredAt }) =>
    receive({ session })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(
        respond({
          overview: HouseholdOverview({}),
          activity: ActivityFeed({ member: username }),
        }),
      ),
  {
    input: { required: ["session"] },
    validators: { input: sessionOnlyInput, output: overviewOutput },
  },
);

const ListActivity = endpoint(
  "/logs/list",
  ({ session, username, occurredAt }) =>
    receive({ session })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(respond({ activity: ActivityFeed({ member: username }) })),
  {
    input: { required: ["session"] },
    validators: { input: sessionOnlyInput, output: activityOutput },
  },
);

const RegisterItem = endpoint(
  "/items/register",
  ({ session, name, costCents, fronter, location, needsRefill, username, item, occurredAt }) =>
    receive({ session, name, costCents, fronter, location, needsRefill })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(ItemTracking.register({ name }).responds({ item }))
      .then(StakePaying.registerSplit({ item, costCents, fronter }))
      .then(ItemTracking.setAttribute({ item, key: "location", value: location }))
      .then(ItemTracking.setAttribute({ item, key: "needsRefill", value: needsRefill }))
      .then(
        Logging.record({
          actor: username,
          action: "register_item",
          detail: "Registered a communal item",
          occurredAt,
        }),
      )
      .then(respond({ item })),
  {
    input: {
      required: ["session", "name", "costCents"],
      defaults: { fronter: "", location: "", needsRefill: "false" },
    },
    validators: { input: registerItemInput, output: itemOutput },
  },
);

const UpdateItem = endpoint(
  "/items/update",
  ({ session, item, name, costCents, fronter, location, needsRefill, username, occurredAt }) =>
    receive({ session, item, name, costCents, fronter, location, needsRefill })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(ItemTracking.rename({ item, name }))
      .then(ItemTracking.setAttribute({ item, key: "location", value: location }))
      .then(ItemTracking.setAttribute({ item, key: "needsRefill", value: needsRefill }))
      .then(StakePaying.updateCost({ item, costCents, fronter }))
      .then(
        Logging.record({
          actor: username,
          action: "update_item",
          detail: "Updated communal item details",
          occurredAt,
        }),
      )
      .then(respond({ item })),
  {
    input: {
      required: ["session", "item", "name", "costCents", "location", "needsRefill"],
      defaults: { fronter: "" },
    },
    validators: { input: updateItemInput, output: itemOutput },
  },
);

const SetAttribute = endpoint(
  "/items/set-attribute",
  ({ session, item, key, value, username, occurredAt }) =>
    receive({ session, item, key, value })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(ItemTracking.setAttribute({ item, key, value }))
      .then(
        Logging.record({
          actor: username,
          action: "set_attribute",
          detail: "Updated an item attribute",
          occurredAt,
        }),
      )
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "key", "value"] },
    validators: { input: setAttributeInput, output: itemOutput },
  },
);

const RemoveAttribute = endpoint(
  "/items/remove-attribute",
  ({ session, item, key, username, occurredAt }) =>
    receive({ session, item, key })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(ItemTracking.removeAttribute({ item, key }))
      .then(
        Logging.record({
          actor: username,
          action: "remove_attribute",
          detail: "Removed an item attribute",
          occurredAt,
        }),
      )
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "key"] },
    validators: { input: removeAttributeInput, output: itemOutput },
  },
);

const RefillItem = endpoint(
  "/items/refill",
  ({ session, sourceItem, costCents, fronter, username, name, newItem, occurredAt }) =>
    receive({ session, sourceItem, costCents, fronter })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(
        where(ItemTracking._get({ item: sourceItem }).is({ name }))
          .then(ItemTracking.register({ name }).responds({ item: newItem }))
          .then(StakePaying.duplicateSplit({ sourceItem, newItem, costCents, fronter }))
          .then(
            Logging.record({
              actor: username,
              action: "refill_item",
              detail: "Refilled a communal item with its existing split",
              occurredAt,
            }),
          )
          .then(respond({ item: newItem }))
          .named("source-exists"),
        where(no(ItemTracking._get({ item: sourceItem })))
          .then(respond({ error: "ITEM_NOT_FOUND" }))
          .named("source-missing"),
      ),
  {
    input: {
      required: ["session", "sourceItem", "costCents"],
      defaults: { fronter: "" },
    },
    validators: {
      input: refillItemInput,
      output: itemOutput,
      domainError: itemNotFoundError,
    },
  },
);

const DeleteItem = endpoint(
  "/items/delete",
  ({ session, item, refund, username, occurredAt }) =>
    receive({ session, item, refund })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(StakePaying.removeSplit({ item, refund }))
      .then(ItemTracking.remove({ item }))
      .then(
        Logging.record({
          actor: username,
          action: "delete_item",
          detail: "Deleted a communal item",
          occurredAt,
        }),
      )
      .then(respond({ item })),
  {
    input: { required: ["session", "item"], defaults: { refund: false } },
    validators: { input: deleteItemInput, output: itemOutput },
  },
);

const AdjustStake = endpoint(
  "/stakes/adjust",
  ({ session, item, member, percentage, manual, username, occurredAt }) =>
    receive({ session, item, member, percentage, manual })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(StakePaying.setStakeIndividual({ item, member, percentage, manual }))
      .then(
        Logging.record({
          actor: username,
          action: "adjust_stake",
          detail: "Adjusted a member's share on an item",
          occurredAt,
          target: member,
        }),
      )
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "member", "percentage"], defaults: { manual: true } },
    validators: { input: adjustStakeInput, output: itemOutput },
  },
);

const OverrideStake = endpoint(
  "/stakes/override",
  ({ session, item, shares, username, occurredAt }) =>
    receive({ session, item, shares })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(StakePaying.setStake({ item, shares }))
      .then(
        Logging.record({
          actor: username,
          action: "override_stake",
          detail: "Overrode the full stake distribution for an item",
          occurredAt,
        }),
      )
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "shares"] },
    validators: { input: overrideStakeInput, output: itemOutput },
  },
);

const RecordPayment = endpoint(
  "/payments/record",
  ({ session, payer, payee, amountCents, username, occurredAt }) =>
    receive({ session, payer, payee, amountCents })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(StakePaying.recordPayment({ payer, payee, amountCents }))
      .then(
        Logging.record({
          actor: username,
          action: "record_payment",
          detail: "Recorded a household debt settlement payment",
          occurredAt,
          target: payee,
        }),
      )
      .then(respond({ ok: true })),
  {
    input: { required: ["session", "payer", "payee", "amountCents"] },
    validators: { input: recordPaymentInput, output: okOutput },
  },
);

export const composition = {
  MembershipSync: { SyncMemberOnRegister },
  Overview: { HouseholdOverview, GetOverview },
  Activity: { ActivityFeed, ListActivity },
  Items: {
    CopyAttributesOnRefill,
    ResetRefillStatusOnDuplicate,
    CleanupOrphanItemOnSplitRefusal,
    RegisterItem,
    UpdateItem,
    SetAttribute,
    RemoveAttribute,
    RefillItem,
    DeleteItem,
  },
  Stakes: { AdjustStake, OverrideStake },
  Payments: { RecordPayment },
};
