# Banner configuration: channel model

Each channel has at most one `BannerConfiguration`: a list of global `Banner`s. The dashboard shows it as default banners (ordered) and scheduled banners (by start date), saved as one list: defaults first, then scheduled. The storefront shows the one that wins at request time (see the README for the rules).

## Why not `ChannelAware`

`ChannelAware` gives an entity a many-to-many `channels` relation. Vendure assigns new rows to the admin's active channel and filters lists by `ctx.channelId`. That model fits entities that can live in several channels. A configuration belongs to exactly one channel and is edited for a channel chosen in the UI, not for the admin's active channel. So:

- `BannerConfiguration` has a plain `ManyToOne` to `Channel` with a **unique index**, which enforces "one per channel" in the database.
- `Banner` stays global, so the same banner can appear in several channels' lists.
- Admin reads and saves take an explicit `channelId`, under the existing `Banner` permissions.
- The storefront reads the configuration of `ctx.channelId` from `RequestContext` (the `vendure-token` header).

## No configuration means no banner

A channel without a saved configuration returns `null` from `activeBanner`. There is deliberately no global fallback and no default-banner property. To show a banner, save a list for that channel.
