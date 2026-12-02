package online.unisonmc.guilds.config;

import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import net.kyori.adventure.audience.Audience;
import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.TextDecoration;
import net.kyori.adventure.text.minimessage.MiniMessage;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import net.kyori.adventure.text.minimessage.tag.resolver.TagResolver;
import online.unisonmc.guilds.model.Guild;
import org.bukkit.configuration.file.YamlConfiguration;

/** messages.yml: MiniMessage texts with the bundled file as a fallback for missing keys. */
public final class Messages {
    private static final MiniMessage MM = MiniMessage.miniMessage();
    private final YamlConfiguration yaml;
    private final Component prefix;

    private Messages(YamlConfiguration yaml) {
        this.yaml = yaml;
        this.prefix = MM.deserialize(yaml.getString("prefix", ""));
    }

    public static Messages load(Path file, InputStream bundled) {
        YamlConfiguration yaml = YamlConfiguration.loadConfiguration(file.toFile());
        if (bundled != null) {
            yaml.setDefaults(YamlConfiguration.loadConfiguration(new InputStreamReader(bundled, StandardCharsets.UTF_8)));
        }
        return new Messages(yaml);
    }

    /** One message; a missing key shows the key itself so it is easy to spot. */
    public Component get(String key, TagResolver... tags) {
        String raw = yaml.getString(key);
        return raw == null ? Component.text(key) : MM.deserialize(raw, tags);
    }

    /** A list message (or a single string as a one-line list). */
    public List<Component> lines(String key, TagResolver... tags) {
        List<Component> out = new ArrayList<>();
        if (yaml.isList(key)) {
            for (String line : yaml.getStringList(key)) out.add(MM.deserialize(line, tags));
        } else {
            out.add(get(key, tags));
        }
        return out;
    }

    /** Item names and lore are italic by default in Minecraft; menus want them upright. */
    public Component item(String key, TagResolver... tags) {
        return get(key, tags).decorationIfAbsent(TextDecoration.ITALIC, TextDecoration.State.FALSE);
    }

    public List<Component> itemLines(String key, TagResolver... tags) {
        List<Component> out = new ArrayList<>();
        for (Component c : lines(key, tags)) out.add(c.decorationIfAbsent(TextDecoration.ITALIC, TextDecoration.State.FALSE));
        return out;
    }

    /** Sends a message with the chat prefix. */
    public void send(Audience to, String key, TagResolver... tags) {
        to.sendMessage(prefix.append(get(key, tags)));
    }

    /** Sends every line of a list message, without the prefix. */
    public void sendLines(Audience to, String key, TagResolver... tags) {
        for (Component line : lines(key, tags)) to.sendMessage(line);
    }

    public String raw(String key) {
        return yaml.getString(key, "");
    }

    /* ---------- common placeholders ---------- */

    /** <guild>, <name>, <icon> and the <gcolor>…</gcolor> style tag for a guild. */
    public static TagResolver guild(Guild g) {
        return TagResolver.resolver(
                Placeholder.component("guild", g.display()),
                Placeholder.unparsed("name", g.name()),
                Placeholder.component("icon", g.icon()),
                Placeholder.styling("gcolor", g.color()));
    }

    public static TagResolver player(String nick) {
        return Placeholder.unparsed("player", nick);
    }

    public static TagResolver value(String key, Object value) {
        return Placeholder.unparsed(key, String.valueOf(value));
    }
}
