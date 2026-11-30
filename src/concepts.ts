import { conceptSet } from "@mit-sdg/sync-engine/assembly";
import { authenticating } from "./concepts/authenticating/Authenticating.registry.ts";
import { itemTracking } from "./concepts/item-tracking/ItemTracking.registry.ts";
import { logging } from "./concepts/logging/Logging.registry.ts";
import { sessioning } from "./concepts/sessioning/Sessioning.registry.ts";
import { stakePaying } from "./concepts/stake-paying/StakePaying.registry.ts";

export const applicationConceptSet = conceptSet(
  {
    Authenticating: authenticating,
    Sessioning: sessioning,
    ItemTracking: itemTracking,
    StakePaying: stakePaying,
    Logging: logging,
  },
  {
    formatItemLogDetail: ({
      verb,
      name,
      costCents,
    }: {
      verb: string;
      name: string;
      costCents: number;
    }): string => `${verb} "${name}" ($${(costCents / 100).toFixed(2)})`,

    formatAttributeLogDetail: ({
      verb,
      itemName,
      key,
      value,
    }: {
      verb: string;
      itemName: string;
      key: string;
      value: string;
    }): string =>
      value.length > 0
        ? `${verb} ${key} = "${value}" on "${itemName}"`
        : `${verb} ${key} on "${itemName}"`,

    formatStakePercentLogDetail: ({
      itemName,
      member,
      percentage,
    }: {
      itemName: string;
      member: string;
      percentage: number;
    }): string => `Set ${member}'s share on "${itemName}" to ${percentage.toFixed(1)}%`,

    formatStakeCentsLogDetail: ({
      itemName,
      member,
      cents,
    }: {
      itemName: string;
      member: string;
      cents: number;
    }): string => `Set ${member}'s share on "${itemName}" to $${(cents / 100).toFixed(2)}`,

    formatOverrideLogDetail: ({ itemName }: { itemName: string }): string =>
      `Overrode full stake split for "${itemName}"`,

    formatPaymentLogDetail: ({
      payer,
      payee,
      amountCents,
    }: {
      payer: string;
      payee: string;
      amountCents: number;
    }): string => `${payer} paid ${payee} $${(amountCents / 100).toFixed(2)}`,

    formatMemberStatusLogDetail: ({
      verb,
      member,
    }: {
      verb: string;
      member: string;
    }): string => `${verb} housemate ${member}`,

    checkSameMember: ({
      actor,
      member,
    }: {
      actor: string;
      member: string;
    }): { same: boolean } => ({ same: actor === member }),

    parseLogTimeRange: ({
      startTime,
      endTime,
    }: {
      startTime: string;
      endTime: string;
    }): { start: Date; end: Date } => {
      const trimmedStart = startTime.trim();
      const trimmedEnd = endTime.trim();
      const start =
        trimmedStart.length > 0 ? new Date(trimmedStart) : new Date("0001-01-01T00:00:00.000Z");
      const end =
        trimmedEnd.length > 0 ? new Date(trimmedEnd) : new Date("9999-12-31T23:59:59.999Z");
      return { start, end };
    },
  },
);

export const { concepts, computations } = applicationConceptSet;
