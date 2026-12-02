package online.unisonmc.guilds.api;

import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextColor;

/**
 * Small public API, e.g. for a chat plugin.
 *
 * <pre>{@code
 * GuildsApi api = Bukkit.getServicesManager().load(GuildsApi.class);
 * Component badge = api.icon(player.getUniqueId());
 * }</pre>
 *
 * A Paper plugin that uses it must list UnisonGuilds in its dependencies
 * with {@code join-classpath: true}. All methods are safe to call from any thread.
 */
public interface GuildsApi {

    /** The guild of a player, if any. */
    Optional<GuildInfo> guildOf(UUID player);

    /** A guild by name, case-insensitive. */
    Optional<GuildInfo> guildByName(String name);

    /** All guilds. */
    Collection<GuildInfo> guilds();

    /** The player's logo in the guild colour, or an empty component without a guild. */
    Component icon(UUID player);

    /** The player's guild colour, if any. */
    Optional<TextColor> color(UUID player);
}
