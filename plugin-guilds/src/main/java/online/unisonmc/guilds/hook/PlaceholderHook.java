package online.unisonmc.guilds.hook;

import java.util.Locale;
import java.util.Optional;

import me.clip.placeholderapi.expansion.PlaceholderExpansion;
import net.kyori.adventure.text.serializer.legacy.LegacyComponentSerializer;
import online.unisonmc.guilds.UnisonGuilds;
import online.unisonmc.guilds.api.GuildInfo;
import org.bukkit.OfflinePlayer;

/**
 * PlaceholderAPI expansion, so a tab plugin like TAB can show guilds instead of our teams:
 * <ul>
 *   <li>%guild_icon%      coloured logo (legacy §x hex, understood by TAB and most plugins)</li>
 *   <li>%guild_icon_raw%  logo without colour</li>
 *   <li>%guild_name%      guild name</li>
 *   <li>%guild_color%     colour as #RRGGBB</li>
 *   <li>%guild_sort%      sort key (admins, then guilds alphabetically, then the rest)</li>
 *   <li>%guild_has_guild% yes / no, %guild_role% leader / member, %guild_members% member count</li>
 * </ul>
 * Values come from the thread-safe snapshot, because PlaceholderAPI may be called off the main thread.
 */
public final class PlaceholderHook extends PlaceholderExpansion {
    private static final LegacyComponentSerializer LEGACY = LegacyComponentSerializer.builder()
            .character(LegacyComponentSerializer.SECTION_CHAR)
            .hexColors()
            .useUnusualXRepeatedCharacterHexFormat()
            .build();

    private final UnisonGuilds plugin;

    public PlaceholderHook(UnisonGuilds plugin) {
        this.plugin = plugin;
    }

    @Override public String getIdentifier() { return "guild"; }
    @Override public String getAuthor() { return "UNISONMC"; }
    @Override public String getVersion() { return plugin.getPluginMeta().getVersion(); }
    @Override public boolean persist() { return true; }

    @Override
    public String onRequest(OfflinePlayer player, String params) {
        if (player == null) return "";
        Optional<GuildInfo> g = plugin.api().guildOf(player.getUniqueId());
        return switch (params.toLowerCase(Locale.ROOT)) {
            case "icon" -> g.map(i -> LEGACY.serialize(i.icon())).orElse("");
            case "icon_raw" -> g.map(GuildInfo::symbol).orElse("");
            case "name" -> g.map(GuildInfo::name).orElse("");
            case "color" -> g.map(i -> i.color().asHexString().toUpperCase(Locale.ROOT)).orElse("");
            case "sort" -> plugin.tab().sortKey(player.getUniqueId());
            case "has_guild" -> g.isPresent() ? "yes" : "no";
            case "role" -> g.map(i -> i.leader().equals(player.getUniqueId()) ? "leader" : "member").orElse("");
            case "members" -> g.map(i -> String.valueOf(i.members().size())).orElse("0");
            default -> null;
        };
    }
}
