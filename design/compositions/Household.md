# Household

Household composition coordinates item tracking, cost splitting, payments, member synchronization, and activity logging under authenticated sessions.

Whenever a household account is created in `Authenticating`, [the member sync reaction](reaction:Household.MembershipSync.SyncMemberOnRegister) registers that member in `StakePaying` with a `$0.00` balance so new housemates automatically participate in default splits. When an item is refilled via `StakePaying.duplicateSplit`, [the attribute copy reaction](reaction:Household.Items.CopyAttributesOnRefill) copies the source item's descriptive attributes onto the newly created item, and [the refill status reset reaction](reaction:Household.Items.ResetRefillStatusOnDuplicate) clears `needsRefill` on both items once attributes settle. If initial split registration refuses when adding a new item, [the orphan cleanup reaction](reaction:Household.Items.CleanupOrphanItemOnSplitRefusal) removes the partially created item from `ItemTracking`.

Reading the dashboard uses the [household overview former](former:Household.Overview.HouseholdOverview) and [activity feed former](former:Household.Activity.ActivityFeed) inside [getting the household overview](reaction:Household.Overview.GetOverview) and [listing activity logs](reaction:Household.Activity.ListActivity).

```endpoints
Household.Overview.GetOverview at /household/overview
Household.Activity.ListActivity at /logs/list
```

Authenticated members [register a new communal item](reaction:Household.Items.RegisterItem) with optional attributes (`location`, `needsRefill`) and an initial cost split, [update an item's name, attributes, or cost](reaction:Household.Items.UpdateItem), [set a custom item attribute](reaction:Household.Items.SetAttribute), [remove an item attribute](reaction:Household.Items.RemoveAttribute), [refill an existing item](reaction:Household.Items.RefillItem) while preserving its established share distribution, or [delete an item](reaction:Household.Items.DeleteItem) with an optional balance refund.

```endpoints
Household.Items.RegisterItem at /items/register
Household.Items.UpdateItem at /items/update
Household.Items.SetAttribute at /items/set-attribute
Household.Items.RemoveAttribute at /items/remove-attribute
Household.Items.RefillItem at /items/refill
Household.Items.DeleteItem at /items/delete
```

Members asynchronously claim or adjust a single person's percentage via [adjusting an individual stake](reaction:Household.Stakes.AdjustStake) (automatically redistributing across other non-manual shares and notifying the target member if modified by someone else), or perform a complete distribution override via [overriding item stakes](reaction:Household.Stakes.OverrideStake). Settling debts is recorded via [recording a payment](reaction:Household.Payments.RecordPayment), which updates payer and payee balances and logs the transfer for the payee.

```endpoints
Household.Stakes.AdjustStake at /stakes/adjust
Household.Stakes.OverrideStake at /stakes/override
Household.Payments.RecordPayment at /payments/record
```
