import { endpoint, receive, respond } from "@mit-sdg/sync-engine/boundary";
import { now, where } from "@mit-sdg/sync-engine/language";
import { concepts } from "../concepts.ts";
import {
  accountOutput,
  alreadyInitializedError,
  credentialsInput,
  emptyInput,
  issuedSessionOutput,
  sessionCredentialsInput,
  sessionOnlyInput,
  signedOutOutput,
  statusOutput,
  usernameOutput,
} from "./validators.ts";

const { Authenticating, Logging, Sessioning } = concepts;

const Status = endpoint(
  "/auth/status",
  ({ hasAny }) =>
    receive()
      .where(Authenticating._hasAny({}).is({ hasAny }))
      .then(respond({ initialized: hasAny })),
  {
    validators: { input: emptyInput, output: statusOutput },
  },
);

const Bootstrap = endpoint(
  "/auth/bootstrap",
  ({ username, password, account, session, expiresAt, occurredAt }) =>
    receive({ username, password }).then(
      where(Authenticating._hasAny({}).is({ hasAny: false }), now(occurredAt))
        .then(Authenticating.register({ username, password }).responds({ account }))
        .then(Sessioning.start({ subject: account, now: occurredAt }).responds({ session, expiresAt }))
        .then(
          Logging.record({
            actor: account,
            action: "bootstrap_member",
            detail: "Registered the initial household account",
            occurredAt,
          }),
        )
        .then(respond({ account, session, expiresAt }))
        .named("first-user"),
      where(Authenticating._hasAny({}).is({ hasAny: true }))
        .then(respond({ error: "ALREADY_INITIALIZED" }))
        .named("already-initialized"),
    ),
  {
    input: { required: ["username", "password"] },
    validators: {
      input: credentialsInput,
      output: issuedSessionOutput,
      domainError: alreadyInitializedError,
    },
  },
);

const AddMember = endpoint(
  "/auth/add-member",
  ({ session, username, password, actor, account, occurredAt }) =>
    receive({ session, username, password })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: actor }))
      .then(Authenticating.register({ username, password }).responds({ account }))
      .then(
        Logging.record({
          actor,
          action: "add_member",
          detail: "Added a new household member",
          occurredAt,
          target: account,
        }),
      )
      .then(respond({ account })),
  {
    input: { required: ["session", "username", "password"] },
    validators: { input: sessionCredentialsInput, output: accountOutput },
  },
);

const SignIn = endpoint(
  "/auth/sign-in",
  ({ username, password, account, session, expiresAt, occurredAt }) =>
    receive({ username, password })
      .where(now(occurredAt))
      .then(Authenticating.authenticate({ username, password }).responds({ account }))
      .then(Sessioning.start({ subject: account, now: occurredAt }).responds({ session, expiresAt }))
      .then(respond({ account, session, expiresAt })),
  {
    input: { required: ["username", "password"] },
    validators: { input: credentialsInput, output: issuedSessionOutput },
  },
);

const CurrentUser = endpoint(
  "/auth/current",
  ({ session, username, occurredAt }) =>
    receive({ session })
      .where(now(occurredAt))
      .then(Sessioning.current({ session, now: occurredAt }).responds({ subject: username }))
      .then(respond({ username })),
  {
    input: { required: ["session"] },
    validators: { input: sessionOnlyInput, output: usernameOutput },
  },
);

const SignOut = endpoint(
  "/auth/sign-out",
  ({ session, ended, occurredAt }) =>
    receive({ session })
      .where(now(occurredAt))
      .then(Sessioning.end({ session, now: occurredAt }).responds({ ended }))
      .then(respond({ signedOut: ended })),
  {
    input: { required: ["session"] },
    validators: { input: sessionOnlyInput, output: signedOutOutput },
  },
);

export const composition = {
  EnteringApplication: { Status, Bootstrap, SignIn },
  Membership: { AddMember },
  CurrentAccount: { CurrentUser },
  LeavingApplication: { SignOut },
};
