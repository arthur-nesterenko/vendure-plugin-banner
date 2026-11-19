# Banner configurations: channel model decision

`BannerConfiguration` decides which global `Banner` the shop shows on a channel.
It must support channel-specific configs and an "all channels" fallback.

## Option A: `ChannelAware` + `allChannels` flag

- `ChannelAware` adds a `channels` many-to-many. Vendure assigns new entities to
  `ctx.channel` (and the default channel) through `ChannelService.assignToCurrentChannel`,
  and `ListQueryBuilder` filters list queries by `ctx.channelId`.
- Fit is poor here. "All channels" still needs an extra flag, and the flag must be
  OR-ed with the join by hand. Auto-assignment to the admin's active channel conflicts with
  an explicit, validated "choose channels" input. A config seen from a non-default admin
  channel would hide the all-channel fallbacks. `Banner` itself is global, so per-channel
  admin isolation of the configs adds permission surface without a real need.

## Option B: explicit `channels` many-to-many, not `ChannelAware` (chosen)

- Same table shape as A (one join table), without Vendure's implicit assignment and
  list filtering. Assignment is explicit input, validated by `validateBannerConfiguration`
  (`allChannels=true` XOR a non-empty `channelIds`).
- Shop resolution is one query: `enabled AND (allChannels OR channels.id = ctx.channelId)`.
  The current channel comes from `RequestContext`, so it works with the `vendure-token` header.
- The admin API lists all configurations from any channel context. This matches the global
  `Banner` entity and the existing global `Banner*` permissions.
- Extensibility: a config can later become `ChannelAware` through a migration, because
  the join table already exists. A `ChannelAware` `channels` column would need a different
  join-table name than the current one, so keep the property name `channels`.
- Migrations: two new tables (`banner_configuration`, `banner_configuration_item`), a join
  table `banner_configuration_channels_channel`, and no change to `banner`.

Result: Option B. It is the simplest model that is correct for "channel-specific or all".
