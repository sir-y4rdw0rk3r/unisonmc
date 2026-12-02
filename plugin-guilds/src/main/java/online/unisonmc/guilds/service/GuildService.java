package online.unisonmc.guilds.service;

import java.text.Collator;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;
import online.unisonmc.guilds.UnisonGuilds;
import online.unisonmc.guilds.api.GuildInfo;
import online.unisonmc.guilds.config.Messages;
import online.unisonmc.guilds.config.Settings;
import online.unisonmc.guilds.model.Guild;
import online.unisonmc.guilds.util.Logos;
import org.bukkit.Bukkit;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.jspecify.annotations.Nullable;

import static online.unisonmc.guilds.config.Messages.guild;
import static online.unisonmc.guilds.config.Messages.player;
import static online.unisonmc.guilds.config.Messages.value;

/**
 * All guild rules. Every method here runs on the main thread; other threads
 * (tab completion, PlaceholderAPI, the public API) read the immutable snapshot.
 */
public final class GuildService {
    public static final String ADMIN = "guild.admin";

    private final UnisonGuilds plugin;
    private final Map<UUID, Guild> byId = new ConcurrentHashMap<>();
    private final Map<String, Guild> byName = new ConcurrentHashMap<>();
    private final Map<UUID, Guild> byMember = new ConcurrentHashMap<>();
    /** invited player -> guild id -> invite */
    private final Map<UUID, Map<UUID, Invite>> invites = new ConcurrentHashMap<>();
    /** pending "/... confirm" actions: key -> expiry (epoch ms) */
    private final Map<String, Long> confirmations = new HashMap<>();
    private final Collator collator = Collator.getInstance(Locale.forLanguageTag("ru"));
    private volatile boolean loaded;
    private volatile Snapshot snapshot = Snapshot.EMPTY;

    private record Invite(UUID guild, UUID inviter, String inviterName, long expiresAt) {
        boolean expired() { return System.currentTimeMillis() > expiresAt; }
    }

    /** Immutable view for other threads. */
    public record Snapshot(Map<UUID, GuildInfo> byId, Map<UUID, GuildInfo> byMember, Map<String, GuildInfo> byName) {
        static final Snapshot EMPTY = new Snapshot(Map.of(), Map.of(), Map.of());
    }

    public GuildService(UnisonGuilds plugin) {
        this.plugin = plugin;
    }

    private Settings settings() { return plugin.settings(); }
    private Messages msg() { return plugin.messages(); }

    /* ================= loading and lookups ================= */

    public void load(Collection<Guild> guilds) {
        byId.clear(); byName.clear(); byMember.clear();
        for (Guild g : guilds) index(g);
        loaded = true;
        rebuildSnapshot();
    }

    public boolean loaded() { return loaded; }

    private void index(Guild g) {
        byId.put(g.id(), g);
        byName.put(g.key(), g);
        for (UUID m : g.members().keySet()) byMember.put(m, g);
    }

    public @Nullable Guild guildOf(UUID player) { return byMember.get(player); }
    public @Nullable Guild byName(String name) { return byName.get(Guild.key(name.strip())); }
    public Collection<Guild> all() { return byId.values(); }

    public List<Guild> sorted() {
        List<Guild> list = new ArrayList<>(byId.values());
        list.sort(Comparator.comparing(Guild::name, collator));
        return list;
    }

    public Snapshot snapshot() { return snapshot; }

    /** Names of guilds that invited this player and did not expire (for tab completion). */
    public List<String> invitedTo(UUID player) {
        List<String> out = new ArrayList<>();
        Map<UUID, Invite> mine = invites.get(player);
        if (mine == null) return out;
        for (Invite inv : mine.values()) {
            GuildInfo g = snapshot.byId().get(inv.guild());
            if (g != null && !inv.expired()) out.add(g.name());
        }
        return out;
    }

    /* ================= creation ================= */

    /** Step 1 of /guild create: checks, then opens the logo menu. */
    public void startCreation(Player p, String rawName) {
        String name = rawName.strip();
        Guild own = guildOf(p.getUniqueId());
        if (own != null) { msg().send(p, "create.already-in-guild", guild(own)); return; }
        if (!checkName(p, name)) return;
        if (settings().colors().isEmpty() || settings().logos().isEmpty()) { msg().send(p, "create.no-colors"); return; }
        plugin.menus().start(p, name);
    }

    private boolean checkName(CommandSender to, String name) {
        Settings s = settings();
        int len = name.codePointCount(0, name.length());
        if (len < s.nameMin() || len > s.nameMax() || !s.namePattern().matcher(name).matches()) {
            msg().send(to, "create.invalid-name", value("min", s.nameMin()), value("max", s.nameMax()));
            return false;
        }
        if (s.reservedNames().contains(Guild.key(name))) {
            msg().send(to, "create.reserved-name", value("name", name));
            return false;
        }
        if (byName.containsKey(Guild.key(name))) {
            msg().send(to, "create.name-taken", value("name", name));
            return false;
        }
        return true;
    }

    /** Last step: called by the colour menu. Checks everything again, the world may have changed. */
    public boolean create(Player p, String name, String symbol, Settings.ColorOption color) {
        Guild own = guildOf(p.getUniqueId());
        if (own != null) { msg().send(p, "create.already-in-guild", guild(own)); return false; }
        if (!checkName(p, name)) return false;
        Guild g = new Guild(UUID.randomUUID(), name, Logos.code(symbol), color.color(), p.getUniqueId(), Instant.now());
        g.put(p.getUniqueId(), p.getName());
        index(g);
        invites.remove(p.getUniqueId()); // a guild member cannot take other invites
        changed();
        msg().send(p, "create.done", guild(g));
        if (settings().broadcastCreate()) msg().send(Bukkit.getServer(), "create.broadcast", guild(g), player(p.getName()));
        return true;
    }

    /* ================= invites ================= */

    public void invite(Player leader, String targetName) {
        Guild g = leaderGuild(leader);
        if (g == null) return;
        Player target = Bukkit.getPlayerExact(targetName);
        if (target == null) { msg().send(leader, "common.player-offline", player(targetName)); return; }
        if (target.equals(leader)) { msg().send(leader, "invite.self"); return; }
        if (guildOf(target.getUniqueId()) != null) { msg().send(leader, "invite.target-in-guild", player(target.getName())); return; }
        Map<UUID, Invite> mine = invites.computeIfAbsent(target.getUniqueId(), k -> new ConcurrentHashMap<>());
        Invite old = mine.get(g.id());
        if (old != null && !old.expired()) { msg().send(leader, "invite.already-invited", player(target.getName())); return; }

        int seconds = settings().inviteSeconds();
        Invite inv = new Invite(g.id(), leader.getUniqueId(), leader.getName(), System.currentTimeMillis() + seconds * 1000L);
        mine.put(g.id(), inv);
        msg().send(leader, "invite.sent", player(target.getName()), value("seconds", seconds));
        TagResolver buttons = TagResolver.resolver(
                Placeholder.styling("accept", ClickEvent.runCommand("/guild accept " + g.name()), HoverEvent.showText(msg().get("invite.accept-hover"))),
                Placeholder.styling("deny", ClickEvent.runCommand("/guild deny " + g.name()), HoverEvent.showText(msg().get("invite.deny-hover"))));
        msg().send(target, "invite.received", guild(g), player(leader.getName()), buttons);

        UUID targetId = target.getUniqueId();
        String targetNick = target.getName();
        Bukkit.getScheduler().runTaskLater(plugin, () -> {
            Map<UUID, Invite> now = invites.get(targetId);
            if (now == null || now.get(inv.guild()) != inv) return; // already answered or replaced
            now.remove(inv.guild());
            if (now.isEmpty()) invites.remove(targetId);
            Guild still = byId.get(inv.guild());
            if (still == null) return;
            Player t = Bukkit.getPlayer(targetId);
            if (t != null) msg().send(t, "invite.expired", guild(still));
            Player from = Bukkit.getPlayer(inv.inviter());
            if (from != null) msg().send(from, "invite.expired-inviter", player(targetNick));
        }, seconds * 20L);
    }

    /** Finds the invite to answer; sends the right message and returns null if there is none. */
    private @Nullable Invite pickInvite(Player p, @Nullable String guildName) {
        Map<UUID, Invite> mine = invites.get(p.getUniqueId());
        if (mine != null) mine.values().removeIf(i -> i.expired() || !byId.containsKey(i.guild()));
        if (mine == null || mine.isEmpty()) { msg().send(p, "accept.none"); return null; }
        if (guildName == null) {
            if (mine.size() == 1) return mine.values().iterator().next();
            Component list = Component.join(net.kyori.adventure.text.JoinConfiguration.commas(true),
                    mine.values().stream().map(i -> byId.get(i.guild()).display()).toList());
            msg().send(p, "accept.choose", Placeholder.component("list", list));
            return null;
        }
        Guild g = byName(guildName);
        Invite inv = g == null ? null : mine.get(g.id());
        if (inv == null) { msg().send(p, "accept.not-invited", value("name", guildName.strip())); return null; }
        return inv;
    }

    public void accept(Player p, @Nullable String guildName) {
        Guild own = guildOf(p.getUniqueId());
        if (own != null) { msg().send(p, "create.already-in-guild", guild(own)); return; }
        Invite inv = pickInvite(p, guildName);
        if (inv == null) return;
        Guild g = byId.get(inv.guild());
        invites.remove(p.getUniqueId()); // joining one guild drops the other invites
        g.put(p.getUniqueId(), p.getName());
        byMember.put(p.getUniqueId(), g);
        changed();
        msg().send(p, "accept.joined", guild(g));
        notifyMembers(g, p.getUniqueId(), "accept.member-joined", player(p.getName()));
    }

    public void deny(Player p, @Nullable String guildName) {
        Invite inv = pickInvite(p, guildName);
        if (inv == null) return;
        Guild g = byId.get(inv.guild());
        Map<UUID, Invite> mine = invites.get(p.getUniqueId());
        if (mine != null) {
            mine.remove(inv.guild());
            if (mine.isEmpty()) invites.remove(p.getUniqueId());
        }
        msg().send(p, "deny.done", guild(g));
        Player from = Bukkit.getPlayer(inv.inviter());
        if (from != null) msg().send(from, "deny.inviter", player(p.getName()));
    }

    /* ================= kick, leave, transfer ================= */

    /** Leaders kick from their own guild; admins (guild.admin) kick anyone from any guild. */
    public void kick(CommandSender sender, String targetName) {
        boolean admin = sender.hasPermission(ADMIN);
        Guild own = sender instanceof Player p ? guildOf(p.getUniqueId()) : null;
        boolean leader = own != null && sender instanceof Player p && own.isLeader(p.getUniqueId());
        if (leader) {
            UUID t = findMember(own, targetName);
            if (t != null) { removeMember(own, t, sender); return; }
            if (!admin) { msg().send(sender, "kick.not-member", player(targetName)); return; }
        } else if (!admin) {
            msg().send(sender, own == null ? "common.no-guild" : "common.not-leader");
            return;
        }
        for (Guild g : byId.values()) {
            UUID t = findMember(g, targetName);
            if (t != null) { removeMember(g, t, sender); return; }
        }
        msg().send(sender, "common.player-not-found", player(targetName));
    }

    private void removeMember(Guild g, UUID target, CommandSender by) {
        if (by instanceof Player p && p.getUniqueId().equals(target)) { msg().send(by, "kick.self"); return; }
        if (g.isLeader(target)) { msg().send(by, "kick.leader"); return; }
        String nick = g.nick(target);
        g.remove(target);
        byMember.remove(target);
        changed();
        msg().send(by, "kick.done", guild(g), player(nick));
        Player t = Bukkit.getPlayer(target);
        if (t != null) msg().send(t, "kick.target", guild(g));
        notifyMembers(g, by instanceof Player p ? p.getUniqueId() : null, "kick.members", player(nick));
    }

    public void leave(Player p) {
        Guild g = guildOf(p.getUniqueId());
        if (g == null) { msg().send(p, "common.no-guild"); return; }
        if (g.isLeader(p.getUniqueId())) { msg().send(p, "leave.leader"); return; }
        g.remove(p.getUniqueId());
        byMember.remove(p.getUniqueId());
        changed();
        msg().send(p, "leave.done", guild(g));
        notifyMembers(g, p.getUniqueId(), "leave.members", player(p.getName()));
    }

    public void transfer(Player p, String targetName, boolean confirm) {
        Guild g = leaderGuild(p);
        if (g == null) return;
        UUID t = findMember(g, targetName);
        if (t == null) { msg().send(p, "transfer.not-member", player(targetName)); return; }
        if (t.equals(p.getUniqueId())) { msg().send(p, "transfer.self"); return; }
        String nick = g.nick(t);
        String key = "transfer:" + p.getUniqueId() + ":" + g.id() + ":" + t;
        if (!confirm) {
            ask(key);
            msg().send(p, "transfer.confirm", player(nick), value("seconds", settings().confirmSeconds()));
            return;
        }
        if (!consume(key)) { msg().send(p, "transfer.no-pending"); return; }
        g.leader(t);
        changed();
        msg().send(p, "transfer.done", player(nick));
        Player next = Bukkit.getPlayer(t);
        if (next != null) msg().send(next, "transfer.new-leader", guild(g));
        for (UUID m : g.members().keySet()) {
            if (m.equals(t) || m.equals(p.getUniqueId())) continue;
            Player o = Bukkit.getPlayer(m);
            if (o != null) msg().send(o, "transfer.members", player(nick));
        }
    }

    /* ================= disband ================= */

    /** "/guild disband" asks, "/guild disband confirm" deletes (leader only). */
    public void disband(Player p, boolean confirm) {
        Guild g = leaderGuild(p);
        if (g == null) return;
        String key = "disband:" + p.getUniqueId() + ":" + g.id();
        if (!confirm) {
            ask(key);
            msg().send(p, "disband.confirm", guild(g), value("seconds", settings().confirmSeconds()));
            return;
        }
        if (!consume(key)) { msg().send(p, "disband.no-pending"); return; }
        removeGuild(g, p);
    }

    /** "/guild disband <name>" for admins: the same command twice within the timeout deletes. */
    public void adminDisband(CommandSender sender, String name) {
        if (!sender.hasPermission(ADMIN)) { msg().send(sender, "common.no-permission"); return; }
        Guild g = byName(name);
        if (g == null) { msg().send(sender, "common.guild-not-found", value("name", name.strip())); return; }
        String key = "admin-disband:" + senderKey(sender) + ":" + g.id();
        if (consume(key)) { removeGuild(g, sender); return; }
        ask(key);
        msg().send(sender, "disband.admin-confirm", guild(g), value("seconds", settings().confirmSeconds()));
    }

    private void removeGuild(Guild g, CommandSender by) {
        byId.remove(g.id());
        byName.remove(g.key());
        for (UUID m : g.members().keySet()) byMember.remove(m);
        for (Map<UUID, Invite> mine : invites.values()) mine.remove(g.id());
        changed();
        msg().send(by, "disband.done", guild(g));
        notifyMembers(g, by instanceof Player p ? p.getUniqueId() : null, "disband.members");
    }

    /* ================= info, list, chat ================= */

    public void info(CommandSender sender, @Nullable String name) {
        Guild g = name != null ? byName(name) : sender instanceof Player p ? guildOf(p.getUniqueId()) : null;
        if (g == null) {
            if (name != null) msg().send(sender, "common.guild-not-found", value("name", name.strip()));
            else msg().send(sender, "info.usage");
            return;
        }
        List<String> nicks = new ArrayList<>(g.members().values());
        nicks.sort(String.CASE_INSENSITIVE_ORDER);
        String date = settings().dateFormat().withZone(settings().zone()).format(g.createdAt());
        msg().sendLines(sender, "info.lines", guild(g),
                value("leader", g.nick(g.leader())), value("date", date),
                value("count", g.size()), value("members", String.join(", ", nicks)));
    }

    public void list(CommandSender sender) {
        if (byId.isEmpty()) { msg().send(sender, "list.empty"); return; }
        msg().send(sender, "list.header", value("count", byId.size()));
        for (Guild g : sorted()) sender.sendMessage(msg().get("list.entry", guild(g), value("count", g.size())));
    }

    public void chat(Player p, String message) {
        Guild g = guildOf(p.getUniqueId());
        if (g == null) { msg().send(p, "common.no-guild"); return; }
        Component line = msg().get("chat.format", guild(g), player(p.getName()), Placeholder.unparsed("message", message));
        for (UUID m : g.members().keySet()) {
            Player o = Bukkit.getPlayer(m);
            if (o != null) o.sendMessage(line);
        }
        plugin.getComponentLogger().info(line);
    }

    /* ================= players ================= */

    /** Keeps the stored nick fresh, e.g. after a name change. */
    public void onJoin(Player p) {
        Guild g = guildOf(p.getUniqueId());
        if (g != null && !p.getName().equals(g.members().get(p.getUniqueId()))) {
            g.put(p.getUniqueId(), p.getName());
            save();
            rebuildSnapshot();
        }
    }

    public void onQuit(Player p) {
        confirmations.keySet().removeIf(k -> k.contains(p.getUniqueId().toString()));
    }

    /* ================= helpers ================= */

    private @Nullable Guild leaderGuild(Player p) {
        Guild g = guildOf(p.getUniqueId());
        if (g == null) { msg().send(p, "common.no-guild"); return null; }
        if (!g.isLeader(p.getUniqueId())) { msg().send(p, "common.not-leader"); return null; }
        return g;
    }

    private static @Nullable UUID findMember(Guild g, String nick) {
        String n = nick.strip();
        for (Map.Entry<UUID, String> e : g.members().entrySet()) if (e.getValue().equalsIgnoreCase(n)) return e.getKey();
        return null;
    }

    private void notifyMembers(Guild g, @Nullable UUID except, String key, TagResolver... tags) {
        for (UUID m : g.members().keySet()) {
            if (m.equals(except)) continue;
            Player o = Bukkit.getPlayer(m);
            if (o != null) msg().send(o, key, tags);
        }
    }

    private void ask(String key) {
        confirmations.put(key, System.currentTimeMillis() + settings().confirmSeconds() * 1000L);
    }

    private boolean consume(String key) {
        Long until = confirmations.remove(key);
        return until != null && until >= System.currentTimeMillis();
    }

    private static String senderKey(CommandSender s) {
        return s instanceof Player p ? p.getUniqueId().toString() : "console";
    }

    /** Anything changed: write to disk, update the snapshot and the tab. */
    private void changed() {
        save();
        rebuildSnapshot();
        plugin.tab().requestRefresh();
    }

    private void save() {
        plugin.storage().saveAsync(byId.values());
    }

    private void rebuildSnapshot() {
        Map<UUID, GuildInfo> ids = new HashMap<>(), members = new HashMap<>();
        Map<String, GuildInfo> names = new HashMap<>();
        for (Guild g : byId.values()) {
            GuildInfo info = new GuildInfo(g.id(), g.name(), g.logoCode(), g.symbol(), g.color(), g.leader(), Map.copyOf(g.members()), g.createdAt());
            ids.put(g.id(), info);
            names.put(g.key(), info);
            for (UUID m : g.members().keySet()) members.put(m, info);
        }
        snapshot = new Snapshot(Map.copyOf(ids), Map.copyOf(members), Map.copyOf(names));
    }
}
