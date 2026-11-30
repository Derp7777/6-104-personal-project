import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import {
  compute,
  each,
  earlier,
  form,
  former,
  no,
  now,
  reaction,
  when,
  where,
  whether,
} from "@mit-sdg/sync-engine/language";
import { computations, concepts } from "../concepts.ts";
import {
  accountOutput,
  activityOutput,
  adjustStakeCentsInput,
  adjustStakeInput,
  deleteItemInput,
  itemOutput,
  listActivityInput,
  okOutput,
  overviewOutput,
  overrideStakeCentsInput,
  overrideStakeInput,
  recordPaymentInput,
  refillItemInput,
  registerItemInput,
  removeAttributeInput,
  sessionAccountInput,
  sessionOnlyInput,
  setAttributeInput,
  updateItemInput,
} from "./validators.ts";

const { Authenticating, ItemTracking, Logging, Sessioning, StakePaying } = concepts;

const SyncMemberOnRegister = reaction(({ account }) =>
  when(Authenticating.register({}).responds({ account })).then(
    StakePaying.addMember({ member: account }),
  ),
);

const SyncMemberActiveOnDeactivate = reaction(({ account }) =>
  when(Authenticating.deactivate({}).responds({ account })).then(
    StakePaying.setMemberActive({ member: account, active: false }),
  ),
);

const SyncMemberActiveOnReactivate = reaction(({ account }) =>
  when(Authenticating.reactivate({}).responds({ account })).then(
    StakePaying.setMemberActive({ member: account, active: true }),
  ),
);

const LogMemberDeactivated = reaction(({ account, actor, detail, occurredAt }) =>
  when(Authenticating.deactivate({}).responds({ account }))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      compute(
        computations.formatMemberStatusLogDetail,
        { verb: "Deactivated", member: account },
        detail,
      ),
    )
    .then(
      Logging.record({
        actor,
        action: "deactivate_member",
        detail,
        occurredAt,
        target: account,
      }),
    ),
);

const LogMemberReactivated = reaction(({ account, actor, detail, occurredAt }) =>
  when(Authenticating.reactivate({}).responds({ account }))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      compute(
        computations.formatMemberStatusLogDetail,
        { verb: "Reactivated", member: account },
        detail,
      ),
    )
    .then(
      Logging.record({
        actor,
        action: "reactivate_member",
        detail,
        occurredAt,
        target: account,
      }),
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
  when(StakePaying.registerSplit({ item }).refuses({ error: "INVALID_FRONTER" })).then(
    ItemTracking.remove({ item }),
  ),
);

const LogRemoveAttribute = reaction(({ item, key, actor, itemName, detail, occurredAt }) =>
  when(ItemTracking.removeAttribute({ item, key }).responds({}))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      ItemTracking._get({ item }).is({ name: itemName }),
      compute(
        computations.formatAttributeLogDetail,
        { verb: "Removed", itemName, key, value: "" },
        detail,
      ),
    )
    .then(
      Logging.record({
        actor,
        action: "remove_attribute",
        detail,
        occurredAt,
      }),
    ),
);

const LogRefillItem = reaction(({ newItem, actor, name, costCents, detail, occurredAt }) =>
  when(StakePaying.duplicateSplit({}).responds({ item: newItem }))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      ItemTracking._get({ item: newItem }).is({ name }),
      StakePaying._getSplit({ item: newItem }).is({ costCents }),
      compute(computations.formatItemLogDetail, { verb: "Refilled", name, costCents }, detail),
    )
    .then(
      Logging.record({
        actor,
        action: "refill_item",
        detail,
        occurredAt,
      }),
    ),
);

const LogRegisterItem = reaction(({ item, costCents, actor, name, detail, occurredAt }) =>
  when(StakePaying.registerSplit({ item, costCents }).responds({}))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      ItemTracking._get({ item }).is({ name }),
      compute(computations.formatItemLogDetail, { verb: "Registered", name, costCents }, detail),
    )
    .then(
      Logging.record({
        actor,
        action: "register_item",
        detail,
        occurredAt,
      }),
    ),
);

const LogUpdateItem = reaction(({ item, costCents, actor, name, detail, occurredAt }) =>
  when(StakePaying.updateCost({ item, costCents }).responds({}))
    .afterFlowSettles()
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      ItemTracking._get({ item }).is({ name }),
      compute(computations.formatItemLogDetail, { verb: "Updated", name, costCents }, detail),
    )
    .then(
      Logging.record({
        actor,
        action: "update_item",
        detail,
        occurredAt,
      }),
    ),
);

const LogRecordPayment = reaction(({ payer, payee, amountCents, actor, detail, occurredAt }) =>
  when(StakePaying.recordPayment({ payer, payee, amountCents }).responds({}))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      compute(computations.formatPaymentLogDetail, { payer, payee, amountCents }, detail),
    )
    .then(
      Logging.record({
        actor,
        action: "record_payment",
        detail,
        occurredAt,
        target: payee,
      }),
    ),
);

const LogAdjustStakePercent = reaction(
  ({ item, member, percentage, actor, itemName, detail, occurredAt }) =>
    when(StakePaying.setStakeIndividual({ item, member, percentage }).responds({}))
      .where(
        now(occurredAt),
        earlier(Sessioning.current, {}, { subject: actor }),
        ItemTracking._get({ item }).is({ name: itemName }),
        compute(
          computations.formatStakePercentLogDetail,
          { itemName, member, percentage },
          detail,
        ),
      )
      .then(
        Logging.record({
          actor,
          action: "adjust_stake",
          detail,
          occurredAt,
          target: member,
        }),
      ),
);

const LogAdjustStakeCents = reaction(
  ({ item, member, cents, actor, itemName, detail, occurredAt }) =>
    when(StakePaying.setStakeIndividualByCents({ item, member, cents }).responds({}))
      .where(
        now(occurredAt),
        earlier(Sessioning.current, {}, { subject: actor }),
        ItemTracking._get({ item }).is({ name: itemName }),
        compute(computations.formatStakeCentsLogDetail, { itemName, member, cents }, detail),
      )
      .then(
        Logging.record({
          actor,
          action: "adjust_stake",
          detail,
          occurredAt,
          target: member,
        }),
      ),
);

const LogOverrideStake = reaction(({ item, actor, itemName, detail, occurredAt }) =>
  when(StakePaying.setStake({ item }).responds({}))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      ItemTracking._get({ item }).is({ name: itemName }),
      compute(computations.formatOverrideLogDetail, { itemName }, detail),
    )
    .then(
      Logging.record({
        actor,
        action: "override_stake",
        detail,
        occurredAt,
      }),
    ),
);

const LogOverrideStakeCents = reaction(({ item, actor, itemName, detail, occurredAt }) =>
  when(StakePaying.setStakeByCents({ item }).responds({}))
    .where(
      now(occurredAt),
      earlier(Sessioning.current, {}, { subject: actor }),
      ItemTracking._get({ item }).is({ name: itemName }),
      compute(computations.formatOverrideLogDetail, { itemName }, detail),
    )
    .then(
      Logging.record({
        actor,
        action: "override_stake",
        detail,
        occurredAt,
      }),
    ),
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

const FilteredActivityFeed = former(
  "filtered activity feed for (member)",
  (
    { member, startTime, endTime },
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
        Logging._listInRange({ startTime, endTime, limit: 200 }).is({
          entry,
          actor,
          action,
          detail,
          target,
          occurredAt,
        }),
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
  ({ session, startTime, endTime, rangeStart, rangeEnd, username, occurredAt }) =>
    receive({ session, startTime, endTime })
      .where(
        now(occurredAt),
        compute(
          computations.parseLogTimeRange,
          { startTime, endTime },
          { start: rangeStart, end: rangeEnd },
        ),
      )
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(
        respond({
          activity: FilteredActivityFeed({
            member: username,
            startTime: rangeStart,
            endTime: rangeEnd,
          }),
        }),
      ),
  {
    input: { required: ["session"], defaults: { startTime: "", endTime: "" } },
    validators: { input: listActivityInput, output: activityOutput },
  },
);

const DeactivateMember = endpoint(
  "/members/deactivate",
  ({ session, account, actor, occurredAt }) =>
    receive({ session, account })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: actor }))
      .then(
        where(compute(computations.checkSameMember, { actor, member: account }, { same: true }))
          .then(respond({ error: "CANNOT_DEACTIVATE_SELF" }))
          .named("self-target"),
        where(compute(computations.checkSameMember, { actor, member: account }, { same: false }))
          .then(Authenticating.deactivate({ account }))
          .then(respond({ account }))
          .named("other-member"),
      ),
  {
    input: { required: ["session", "account"] },
    validators: {
      input: sessionAccountInput,
      output: accountOutput,
    },
  },
);

const ReactivateMember = endpoint(
  "/members/reactivate",
  ({ session, account, occurredAt }) =>
    receive({ session, account })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(Authenticating.reactivate({ account }))
      .then(respond({ account })),
  {
    input: { required: ["session", "account"] },
    validators: { input: sessionAccountInput, output: accountOutput },
  },
);

const RegisterItem = endpoint(
  "/items/register",
  ({ session, name, costCents, fronter, location, needsRefill, item, occurredAt }) =>
    receive({ session, name, costCents, fronter, location, needsRefill })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(ItemTracking.register({ name }).responds({ item }))
      .then(StakePaying.registerSplit({ item, costCents, fronter }))
      .then(ItemTracking.setAttribute({ item, key: "location", value: location }))
      .then(ItemTracking.setAttribute({ item, key: "needsRefill", value: needsRefill }))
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
  ({ session, item, name, costCents, fronter, location, needsRefill, occurredAt }) =>
    receive({ session, item, name, costCents, fronter, location, needsRefill })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(
        where(ItemTracking._get({ item }))
          .then(StakePaying.updateCost({ item, costCents, fronter }))
          .then(ItemTracking.rename({ item, name }))
          .then(ItemTracking.setAttribute({ item, key: "location", value: location }))
          .then(ItemTracking.setAttribute({ item, key: "needsRefill", value: needsRefill }))
          .then(respond({ item }))
          .named("item-exists"),
        where(no(ItemTracking._get({ item })))
          .then(respond({ error: "ITEM_NOT_FOUND" }))
          .named("item-missing"),
      ),
  {
    input: {
      required: ["session", "item", "name", "costCents", "location", "needsRefill"],
      defaults: { fronter: "" },
    },
    validators: {
      input: updateItemInput,
      output: itemOutput,
    },
  },
);

const SetAttribute = endpoint(
  "/items/set-attribute",
  ({ session, item, key, value, username, itemName, detail, occurredAt }) =>
    receive({ session, item, key, value })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(ItemTracking.setAttribute({ item, key, value }))
      .then(
        where(
          ItemTracking._get({ item }).is({ name: itemName }),
          compute(
            computations.formatAttributeLogDetail,
            { verb: "Set", itemName, key, value },
            detail,
          ),
        )
          .then(
            Logging.record({
              actor: username,
              action: "set_attribute",
              detail,
              occurredAt,
            }),
          )
          .then(respond({ item }))
          .named("logged"),
        where(no(ItemTracking._get({ item })))
          .then(respond({ item }))
          .named("unlogged"),
      ),
  {
    input: { required: ["session", "item", "key", "value"] },
    validators: {
      input: setAttributeInput,
      output: itemOutput,
    },
  },
);

const RemoveAttribute = endpoint(
  "/items/remove-attribute",
  ({ session, item, key, occurredAt }) =>
    receive({ session, item, key })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(ItemTracking.removeAttribute({ item, key }))
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "key"] },
    validators: { input: removeAttributeInput, output: itemOutput },
  },
);

const RefillItem = endpoint(
  "/items/refill",
  ({ session, sourceItem, costCents, fronter, name, newItem, occurredAt }) =>
    receive({ session, sourceItem, costCents, fronter })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(
        where(ItemTracking._get({ item: sourceItem }).is({ name }))
          .then(ItemTracking.register({ name }).responds({ item: newItem }))
          .then(StakePaying.duplicateSplit({ sourceItem, newItem, costCents, fronter }))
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
    },
  },
);

const DeleteItem = endpoint(
  "/items/delete",
  ({ session, item, refund, username, name, costCents, detail, occurredAt }) =>
    receive({ session, item, refund })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(
        where(
          ItemTracking._get({ item }).is({ name }),
          StakePaying._getSplit({ item }).is({ costCents }),
          compute(computations.formatItemLogDetail, { verb: "Deleted", name, costCents }, detail),
        )
          .then(
            Logging.record({
              actor: username,
              action: "delete_item",
              detail,
              occurredAt,
            }),
          )
          .then(StakePaying.removeSplit({ item, refund }))
          .then(ItemTracking.remove({ item }))
          .then(respond({ item }))
          .named("item-with-split"),
        where(
          ItemTracking._get({ item }).is({ name }),
          no(StakePaying._getSplit({ item })),
          compute(computations.formatItemLogDetail, { verb: "Deleted", name, costCents: 0 }, detail),
        )
          .then(
            Logging.record({
              actor: username,
              action: "delete_item",
              detail,
              occurredAt,
            }),
          )
          .then(ItemTracking.remove({ item }))
          .then(respond({ item }))
          .named("item-without-split"),
        where(no(ItemTracking._get({ item })))
          .then(respond({ error: "ITEM_NOT_FOUND" }))
          .named("item-missing"),
      ),
  {
    input: { required: ["session", "item"], defaults: { refund: false } },
    validators: {
      input: deleteItemInput,
      output: itemOutput,
    },
  },
);

const AdjustStake = endpoint(
  "/stakes/adjust",
  ({ session, item, member, percentage, manual, occurredAt }) =>
    receive({ session, item, member, percentage, manual })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(StakePaying.setStakeIndividual({ item, member, percentage, manual }))
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "member", "percentage"], defaults: { manual: true } },
    validators: { input: adjustStakeInput, output: itemOutput },
  },
);

const AdjustStakeByCents = endpoint(
  "/stakes/adjust-cents",
  ({ session, item, member, cents, manual, occurredAt }) =>
    receive({ session, item, member, cents, manual })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(StakePaying.setStakeIndividualByCents({ item, member, cents, manual }))
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "member", "cents"], defaults: { manual: true } },
    validators: { input: adjustStakeCentsInput, output: itemOutput },
  },
);

const OverrideStake = endpoint(
  "/stakes/override",
  ({ session, item, shares, occurredAt }) =>
    receive({ session, item, shares })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(StakePaying.setStake({ item, shares }))
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "shares"] },
    validators: { input: overrideStakeInput, output: itemOutput },
  },
);

const OverrideStakeByCents = endpoint(
  "/stakes/override-cents",
  ({ session, item, shares, occurredAt }) =>
    receive({ session, item, shares })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(StakePaying.setStakeByCents({ item, shares }))
      .then(respond({ item })),
  {
    input: { required: ["session", "item", "shares"] },
    validators: { input: overrideStakeCentsInput, output: itemOutput },
  },
);

const RecordPayment = endpoint(
  "/payments/record",
  ({ session, payer, payee, amountCents, occurredAt }) =>
    receive({ session, payer, payee, amountCents })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }))
      .then(StakePaying.recordPayment({ payer, payee, amountCents }))
      .then(respond({ ok: true })),
  {
    input: { required: ["session", "payer", "payee", "amountCents"] },
    validators: { input: recordPaymentInput, output: okOutput },
  },
);

export const composition = {
  MembershipSync: {
    SyncMemberOnRegister,
    SyncMemberActiveOnDeactivate,
    SyncMemberActiveOnReactivate,
  },
  Membership: { DeactivateMember, ReactivateMember, LogMemberDeactivated, LogMemberReactivated },
  Overview: { HouseholdOverview, GetOverview },
  Activity: { ActivityFeed, FilteredActivityFeed, ListActivity },
  Items: {
    CopyAttributesOnRefill,
    ResetRefillStatusOnDuplicate,
    CleanupOrphanItemOnSplitRefusal,
    LogRegisterItem,
    LogUpdateItem,
    LogRefillItem,
    LogRemoveAttribute,
    RegisterItem,
    UpdateItem,
    SetAttribute,
    RemoveAttribute,
    RefillItem,
    DeleteItem,
  },
  Stakes: {
    LogAdjustStakePercent,
    LogAdjustStakeCents,
    LogOverrideStake,
    LogOverrideStakeCents,
    AdjustStake,
    AdjustStakeByCents,
    OverrideStake,
    OverrideStakeByCents,
  },
  Payments: { LogRecordPayment, RecordPayment },
};
