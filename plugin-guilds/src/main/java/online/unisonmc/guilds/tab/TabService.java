package online.unisonmc.guilds.tab;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.minimessage.MiniMessage;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import online.unisonmc.guilds.UnisonGuilds;
import online.unisonmc.guilds.config.Settings;
import online.unisonmc.guilds.model.Guild;
import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.scheduler.BukkitTask;
import org.bukkit.scoreboard.Scoreboard;
import org.bukkit.scoreboard.Team;
import org.jspecify.annotations.Nullable;

/**
 * Guild badges and sorting in the player list, done with scoreboard teams.
 * The client sorts the list by team name, so team names encode the order:
 * <pre>
 *   000_ug_a001…  admins (permission from config), by nick, each with own badge
 *   100_ug_g0001… guilds in alphabetical order; inside a team the client sorts by nick
 *   900_ug_none   players without a guild
 * </pre>
 * Only teams containing "_ug_" are touched; the header and footer are never changed,
 * so a separate tab plugin can keep drawing them.
 */
public final class TabService {
    private static final String MARK = "_ug_";
    private static final String NONE = "900" + MARK + "none";
    private static final MiniMessage MM = MiniMessage.miniMessage();

    private final UnisonGuilds plugin;
    private BukkitTask timer;
    private boolean pending;
    /** team name per online player, also exposed as %guild_sort% (read from other threads) */
    private volatile Map<UUID, String> sortKeys = Map.of();

    public TabService(UnisonGuilds plugin) {
        this.plugin = plugin;
    }

    /** Starts (or restarts after a reload) the periodic refresh and refreshes now. */
    public void start() {
        if (timer != null) timer.cancel();
        long period = plugin.settings().tabRefreshSeconds() * 20L;
        timer = Bukkit.getScheduler().runTaskTimer(plugin, this::refresh, period, period);
        refresh();
    }

    public void stop() {
        if (timer != null) timer.cancel();
        timer = null;
        clear();
    }

    /** Coalesces many changes in one tick into a single refresh. */
    public void requestRefresh() {
        if (pending) return;
        pending = true;
        Bukkit.getScheduler().runTask(plugin, () -> {
            pending = false;
            refresh();
        });
    }

    public String sortKey(UUID player) {
        return sortKeys.getOrDefault(player, NONE);
    }

    public void refresh() {
        if (!plugin.guilds().loaded()) return;
        Settings s = plugin.settings();

        // guild order: alphabetical (Russian collation), position -> team number
        Map<UUID, Integer> guildIndex = new HashMap<>();
        List<Guild> sorted = plugin.guilds().sorted();
        for (int i = 0; i < sorted.size(); i++) guildIndex.put(sorted.get(i).id(), i + 1);

        List<Player> online = new ArrayList<>(Bukkit.getOnlinePlayers());
        List<Player> admins = new ArrayList<>();
        for (Player p : online) if (p.hasPermission(s.adminPermission())) admins.add(p);
        admins.sort(Comparator.comparing(Player::getName, String.CASE_INSENSITIVE_ORDER));

        Map<String, Component> teams = new LinkedHashMap<>(); // team -> prefix
        Map<UUID, String> assign = new HashMap<>();
        for (int i = 0; i < admins.size(); i++) {
            Player a = admins.get(i);
            String team = String.format("000%sa%03d", MARK, i + 1);
            teams.put(team, prefix(plugin.guilds().guildOf(a.getUniqueId())));
            assign.put(a.getUniqueId(), team);
        }
        for (Player p : online) {
            if (assign.containsKey(p.getUniqueId())) continue;
            Guild g = plugin.guilds().guildOf(p.getUniqueId());
            String team = g == null ? NONE : String.format("100%sg%04d", MARK, guildIndex.get(g.id()));
            teams.putIfAbsent(team, prefix(g));
            assign.put(p.getUniqueId(), team);
        }
        sortKeys = Map.copyOf(assign);

        if (!s.tabEnabled()) {
            clear();
            return;
        }
        Set<String> onlineNames = new HashSet<>();
        for (Player p : online) onlineNames.add(p.getName());
        for (Scoreboard board : boards(online)) apply(board, teams, assign, online, onlineNames);
    }

    private Component prefix(@Nullable Guild g) {
        if (g == null) return Component.empty();
        return MM.deserialize(plugin.settings().tabPrefixFormat(),
                Placeholder.unparsed("icon", g.symbol()),
                Placeholder.unparsed("name", g.name()),
                Placeholder.styling("gcolor", g.color()));
    }

    /** The main scoreboard, plus personal ones that other plugins may give players. */
    private Set<Scoreboard> boards(List<Player> online) {
        Set<Scoreboard> set = Collections.newSetFromMap(new IdentityHashMap<>());
        set.add(Bukkit.getScoreboardManager().getMainScoreboard());
        if (plugin.settings().tabAllScoreboards()) for (Player p : online) set.add(p.getScoreboard());
        return set;
    }

    private static void apply(Scoreboard board, Map<String, Component> teams, Map<UUID, String> assign,
                              List<Player> online, Set<String> onlineNames) {
        for (Team t : new ArrayList<>(board.getTeams())) {
            if (t.getName().contains(MARK) && !teams.containsKey(t.getName())) t.unregister();
        }
        for (Map.Entry<String, Component> e : teams.entrySet()) {
            Team t = board.getTeam(e.getKey());
            if (t == null) t = board.registerNewTeam(e.getKey());
            if (!e.getValue().equals(t.prefix())) t.prefix(e.getValue());
        }
        for (Player p : online) {
            String want = assign.get(p.getUniqueId());
            Team current = board.getEntryTeam(p.getName());
            if (current == null || !current.getName().equals(want)) board.getTeam(want).addEntry(p.getName());
        }
        // players who left: keep our teams tidy
        for (Team t : board.getTeams()) {
            if (!t.getName().contains(MARK)) continue;
            for (String entry : new ArrayList<>(t.getEntries())) if (!onlineNames.contains(entry)) t.removeEntry(entry);
        }
    }

    /** Removes every team this plugin made (on disable or when the tab is switched off). */
    public void clear() {
        Set<Scoreboard> set = boards(new ArrayList<>(Bukkit.getOnlinePlayers()));
        for (Scoreboard board : set) {
            for (Team t : new ArrayList<>(board.getTeams())) if (t.getName().contains(MARK)) t.unregister();
        }
    }
}
