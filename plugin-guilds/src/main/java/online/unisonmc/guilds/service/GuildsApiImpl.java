package online.unisonmc.guilds.service;

import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextColor;
import online.unisonmc.guilds.api.GuildInfo;
import online.unisonmc.guilds.api.GuildsApi;
import online.unisonmc.guilds.model.Guild;

/** The public API, backed by the service's immutable snapshot (thread-safe). */
public final class GuildsApiImpl implements GuildsApi {
    private final GuildService service;

    public GuildsApiImpl(GuildService service) {
        this.service = service;
    }

    @Override
    public Optional<GuildInfo> guildOf(UUID player) {
        return Optional.ofNullable(service.snapshot().byMember().get(player));
    }

    @Override
    public Optional<GuildInfo> guildByName(String name) {
        return Optional.ofNullable(service.snapshot().byName().get(Guild.key(name.strip())));
    }

    @Override
    public Collection<GuildInfo> guilds() {
        return service.snapshot().byId().values();
    }

    @Override
    public Component icon(UUID player) {
        return guildOf(player).map(GuildInfo::icon).orElse(Component.empty());
    }

    @Override
    public Optional<TextColor> color(UUID player) {
        return guildOf(player).map(GuildInfo::color);
    }
}
