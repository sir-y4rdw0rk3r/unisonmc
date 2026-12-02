package online.unisonmc.guilds.storage;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.logging.Level;
import java.util.logging.Logger;

import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextColor;
import online.unisonmc.guilds.model.Guild;
import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.InvalidConfigurationException;
import org.bukkit.configuration.file.YamlConfiguration;

/**
 * guilds.yml on disk. Reads and writes run on one background thread, so the
 * main thread never waits for the disk and writes never overtake each other.
 * Each write goes to a temp file first and then replaces the old file.
 */
public final class GuildStorage {
    private final Path file;
    private final Logger log;
    private final ExecutorService io = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "UnisonGuilds-IO");
        t.setDaemon(true);
        return t;
    });

    public GuildStorage(Path file, Logger log) {
        this.file = file;
        this.log = log;
    }

    /** Loads all guilds in the background. Fails if the file exists but cannot be read. */
    public CompletableFuture<List<Guild>> loadAsync() {
        return CompletableFuture.supplyAsync(() -> {
            try {
                return read();
            } catch (IOException | InvalidConfigurationException e) {
                throw new IllegalStateException("cannot read " + file, e);
            }
        }, io);
    }

    private List<Guild> read() throws IOException, InvalidConfigurationException {
        List<Guild> out = new ArrayList<>();
        if (!Files.exists(file)) return out;
        YamlConfiguration yaml = new YamlConfiguration();
        yaml.loadFromString(Files.readString(file, StandardCharsets.UTF_8));
        ConfigurationSection root = yaml.getConfigurationSection("guilds");
        if (root == null) return out;
        for (String id : root.getKeys(false)) {
            ConfigurationSection s = root.getConfigurationSection(id);
            if (s == null) continue;
            try {
                TextColor color = TextColor.fromHexString(s.getString("color", "#FFFFFF"));
                Guild g = new Guild(
                        UUID.fromString(id),
                        s.getString("name"),
                        s.getString("logo"),
                        color == null ? NamedTextColor.WHITE : color,
                        UUID.fromString(s.getString("leader")),
                        Instant.parse(s.getString("created")));
                ConfigurationSection members = s.getConfigurationSection("members");
                if (members != null) {
                    for (String m : members.getKeys(false)) g.put(UUID.fromString(m), members.getString(m, "?"));
                }
                if (!g.has(g.leader())) g.put(g.leader(), "?");
                out.add(g);
            } catch (RuntimeException e) {
                log.log(Level.WARNING, "guilds.yml: guild " + id + " is broken and was skipped", e);
            }
        }
        return out;
    }

    /** Takes a snapshot now (main thread) and writes it in the background. */
    public void saveAsync(Collection<Guild> guilds) {
        String text = serialize(guilds);
        io.execute(() -> write(text));
    }

    /** Waits for pending writes; used on shutdown. */
    public void close() {
        io.shutdown();
        try {
            if (!io.awaitTermination(10, TimeUnit.SECONDS)) log.warning("guilds.yml: some writes did not finish in time");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static String serialize(Collection<Guild> guilds) {
        YamlConfiguration yaml = new YamlConfiguration();
        for (Guild g : guilds) {
            String p = "guilds." + g.id() + ".";
            yaml.set(p + "name", g.name());
            yaml.set(p + "logo", g.logoCode());
            yaml.set(p + "color", g.color().asHexString().toUpperCase(Locale.ROOT));
            yaml.set(p + "leader", g.leader().toString());
            yaml.set(p + "created", g.createdAt().toString());
            g.members().forEach((uuid, nick) -> yaml.set(p + "members." + uuid, nick));
        }
        return yaml.saveToString();
    }

    private void write(String text) {
        try {
            Files.createDirectories(file.getParent());
            Path tmp = file.resolveSibling(file.getFileName() + ".tmp");
            Files.writeString(tmp, text, StandardCharsets.UTF_8);
            try {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            log.log(Level.SEVERE, "guilds.yml: could not save guilds", e);
        }
    }
}
