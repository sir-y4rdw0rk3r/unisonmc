package online.unisonmc.guilds.model;

import java.time.Instant;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextColor;
import online.unisonmc.guilds.util.Logos;

/**
 * A guild. Changed only on the main thread; read also from PlaceholderAPI
 * threads, so the member map is concurrent and the leader is volatile.
 */
public final class Guild {
    private final UUID id;
    private final String name;
    private final String logoCode;
    private final TextColor color;
    private final Instant createdAt;
    private volatile UUID leader;
    /** member UUID -> last known nick (for offline names in /guild info and kick). */
    private final Map<UUID, String> members = new ConcurrentHashMap<>();

    public Guild(UUID id, String name, String logoCode, TextColor color, UUID leader, Instant createdAt) {
        this.id = id;
        this.name = name;
        this.logoCode = logoCode;
        this.color = color;
        this.leader = leader;
        this.createdAt = createdAt;
    }

    public UUID id() { return id; }
    public String name() { return name; }
    /** Lower-case name used for lookups and uniqueness. */
    public String key() { return key(name); }
    public static String key(String name) { return name.toLowerCase(Locale.ROOT); }
    public String logoCode() { return logoCode; }
    public String symbol() { return Logos.symbol(logoCode); }
    public TextColor color() { return color; }
    public Instant createdAt() { return createdAt; }
    public UUID leader() { return leader; }
    public void leader(UUID leader) { this.leader = leader; }
    public boolean isLeader(UUID player) { return leader.equals(player); }

    public Map<UUID, String> members() { return Collections.unmodifiableMap(members); }
    public boolean has(UUID player) { return members.containsKey(player); }
    public void put(UUID player, String nick) { members.put(player, nick); }
    public void remove(UUID player) { members.remove(player); }
    public int size() { return members.size(); }
    public String nick(UUID player) { return members.getOrDefault(player, player.toString().substring(0, 8)); }

    /** The logo in the guild colour. */
    public Component icon() { return Component.text(symbol(), color); }

    /** Logo and name in the guild colour, e.g. "⚔ Wolves". */
    public Component display() { return Component.text(symbol() + " " + name, color); }
}
