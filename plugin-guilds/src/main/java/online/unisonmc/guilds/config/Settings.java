package online.unisonmc.guilds.config;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.logging.Logger;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

import net.kyori.adventure.text.format.TextColor;
import online.unisonmc.guilds.util.Logos;
import org.bukkit.Material;
import org.bukkit.configuration.file.FileConfiguration;

/** Typed view of config.yml, rebuilt on every (re)load. */
public record Settings(
        List<String> logos,
        List<ColorOption> colors,
        Material logoItem,
        int highlightTicks,
        int nameMin,
        int nameMax,
        Pattern namePattern,
        Set<String> reservedNames,
        int inviteSeconds,
        int confirmSeconds,
        boolean broadcastCreate,
        boolean tabEnabled,
        String adminPermission,
        String tabPrefixFormat,
        int tabRefreshSeconds,
        boolean tabAllScoreboards,
        boolean requireLogin,
        ZoneId zone,
        DateTimeFormatter dateFormat) {

    /** One cell of the «Colors» menu. */
    public record ColorOption(String name, TextColor color, Material item) {
        public String hex() {
            return color.asHexString().toUpperCase(Locale.ROOT);
        }
    }

    public static final int MAX_COLORS = 20;

    public static Settings load(FileConfiguration c, Logger log) {
        // logos: keep config order, drop broken entries and duplicates
        LinkedHashSet<String> logos = new LinkedHashSet<>();
        for (String raw : c.getStringList("logos")) {
            Logos.parse(raw).ifPresentOrElse(logos::add,
                    () -> log.warning("config.yml: logo '" + raw + "' is not a single symbol, skipped"));
        }

        List<ColorOption> colors = new ArrayList<>();
        for (Map<?, ?> entry : c.getMapList("colors")) {
            String name = String.valueOf(entry.get("name"));
            TextColor color = TextColor.fromHexString(String.valueOf(entry.get("hex")));
            Material item = Material.matchMaterial(String.valueOf(entry.get("item")));
            if (color == null) {
                log.warning("config.yml: color '" + name + "' has a bad hex, skipped");
                continue;
            }
            if (item == null || !item.isItem()) item = Material.WHITE_WOOL;
            colors.add(new ColorOption(name, color, item));
        }
        if (colors.size() > MAX_COLORS) {
            log.warning("config.yml: only the first " + MAX_COLORS + " colors fit the 5 x 4 menu");
            colors = new ArrayList<>(colors.subList(0, MAX_COLORS));
        }

        Material logoItem = Material.matchMaterial(c.getString("menus.logo-item", "PAPER"));
        if (logoItem == null || !logoItem.isItem()) logoItem = Material.PAPER;

        Pattern pattern;
        try {
            pattern = Pattern.compile(c.getString("names.pattern", "^[\\p{IsLatin}\\p{IsCyrillic}0-9_-]+$"));
        } catch (PatternSyntaxException e) {
            log.warning("config.yml: names.pattern is not a valid regex, using the default");
            pattern = Pattern.compile("^[\\p{IsLatin}\\p{IsCyrillic}0-9_-]+$");
        }
        Set<String> reserved = new LinkedHashSet<>();
        for (String r : c.getStringList("names.reserved")) reserved.add(r.toLowerCase(Locale.ROOT));
        reserved.add("confirm"); // "/guild disband confirm" must never mean a guild

        ZoneId zone;
        try {
            zone = ZoneId.of(c.getString("time-zone", "+05:00"));
        } catch (RuntimeException e) {
            zone = ZoneId.systemDefault();
        }
        DateTimeFormatter date;
        try {
            date = DateTimeFormatter.ofPattern(c.getString("date-format", "dd.MM.yyyy"));
        } catch (IllegalArgumentException e) {
            date = DateTimeFormatter.ofPattern("dd.MM.yyyy");
        }

        return new Settings(
                List.copyOf(logos),
                List.copyOf(colors),
                logoItem,
                Math.max(0, c.getInt("menus.highlight-ticks", 6)),
                Math.max(1, c.getInt("names.min-length", 3)),
                Math.max(1, c.getInt("names.max-length", 16)),
                pattern,
                Set.copyOf(reserved),
                Math.max(5, c.getInt("invites.expire-seconds", 60)),
                Math.max(3, c.getInt("confirm-seconds", 15)),
                c.getBoolean("creation.broadcast", true),
                c.getBoolean("tab.enabled", true),
                c.getString("tab.admin-permission", "unison.admin"),
                c.getString("tab.prefix-format", "<gcolor><icon></gcolor> "),
                Math.max(5, c.getInt("tab.refresh-seconds", 30)),
                c.getBoolean("tab.all-scoreboards", true),
                c.getBoolean("auth.require-login", true),
                zone,
                date);
    }
}
