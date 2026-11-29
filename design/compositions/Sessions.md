# Sessions

Sessions connect accepted household credentials to opaque, HTTP-only cookie-backed sessions and enforce first-user bootstrap versus housemate-invited registration.

Checking [application initialization status](reaction:Sessions.EnteringApplication.Status) reports whether at least one household account exists so an empty database opens with first-user setup. When no accounts exist yet, [bootstrapping the first account](reaction:Sessions.EnteringApplication.Bootstrap) creates the initial household member and starts their session; once an account exists, bootstrap is refused.

Signed-in members may [register a new housemate](reaction:Sessions.Membership.AddMember), which creates the new account and logs the addition without replacing the signed-in member's own session. Returning members prove their credentials via [signing in](reaction:Sessions.EnteringApplication.SignIn) to start a new session.

```endpoints
Sessions.EnteringApplication.Status at /auth/status
Sessions.EnteringApplication.Bootstrap at /auth/bootstrap
Sessions.Membership.AddMember at /auth/add-member
Sessions.EnteringApplication.SignIn at /auth/sign-in
```

An [active session resolves to the current member](reaction:Sessions.CurrentAccount.CurrentUser), and [signing out ends the active session](reaction:Sessions.LeavingApplication.SignOut) without affecting other devices' sessions.

```endpoints
Sessions.CurrentAccount.CurrentUser at /auth/current
Sessions.LeavingApplication.SignOut at /auth/sign-out
```
