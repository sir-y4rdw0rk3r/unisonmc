package online.unisonmc.guilds.api;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextColor;

/**
 * Read-only snapshot of a guild for other plugins.
 *
 * @param logoCode stored code of the logo, e.g. "U+2694"
 * @param symbol   the logo symbol itself, e.g. "⚔"
 * @param members  member UUID to last known nick, leader included
 */
public record GuildInfo(
        UUID id,
        String name,
        String logoCode,
        String symbol,
        TextColor color,
        UUID leader,
        Map<UUID, String> members,
        Instant createdAt) {

    /** The logo in the guild colour. */
    public Component icon() {
        return Component.text(symbol, color);
    }

    /** Logo and name in the guild colour. */
    public Component displayName() {
        return Component.text(symbol + " " + name, color);
    }
}
