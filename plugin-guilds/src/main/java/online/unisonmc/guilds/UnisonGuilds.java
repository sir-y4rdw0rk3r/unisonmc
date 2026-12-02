package online.unisonmc.guilds;

import java.nio.file.Files;
import java.util.List;
import java.util.logging.Level;

import io.papermc.paper.plugin.lifecycle.event.types.LifecycleEvents;
import online.unisonmc.guilds.api.GuildsApi;
import online.unisonmc.guilds.command.GuildCommands;
import online.unisonmc.guilds.config.Messages;
import online.unisonmc.guilds.config.Settings;
import online.unisonmc.guilds.hook.AuthHook;
import online.unisonmc.guilds.hook.PapiBridge;
import online.unisonmc.guilds.listener.PlayerListener;
import online.unisonmc.guilds.menu.MenuService;
import online.unisonmc.guilds.service.GuildService;
import online.unisonmc.guilds.service.GuildsApiImpl;
import online.unisonmc.guilds.storage.GuildStorage;
import online.unisonmc.guilds.tab.TabService;
import org.bukkit.plugin.ServicePriority;
import org.bukkit.plugin.java.JavaPlugin;

/** UnisonGuilds: guilds for UNISONMC (Paper 26.2). */
public final class UnisonGuilds extends JavaPlugin {
    private Settings settings;
    private Messages messages;
    private GuildStorage storage;
    private GuildService guilds;
    private TabService tab;
    private MenuService menus;
    private AuthHook auth;
    private GuildsApi api;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        if (!Files.exists(getDataPath().resolve("messages.yml"))) saveResource("messages.yml", false);
        settings = Settings.load(getConfig(), getLogger());
        messages = Messages.load(getDataPath().resolve("messages.yml"), getResource("messages.yml"));

        storage = new GuildStorage(getDataPath().resolve("guilds.yml"), getLogger());
        guilds = new GuildService(this);
        tab = new TabService(this);
        menus = new MenuService(this);
        auth = new AuthHook(getLogger());
        api = new GuildsApiImpl(guilds);

        getServer().getPluginManager().registerEvents(menus, this);
        getServer().getPluginManager().registerEvents(new PlayerListener(this), this);
        getServer().getServicesManager().register(GuildsApi.class, api, this, ServicePriority.Normal);

        getLifecycleManager().registerEventHandler(LifecycleEvents.COMMANDS, event -> {
            GuildCommands commands = new GuildCommands(this);
            event.registrar().register(commands.guild(), "Гильдии UNISONMC", List.of("guilds"));
            event.registrar().register(commands.guildChat(), "Чат гильдии");
        });

        // optional hooks once every plugin has started
        getServer().getScheduler().runTask(this, () -> {
            auth.init(settings.requireLogin());
            if (getServer().getPluginManager().isPluginEnabled("PlaceholderAPI")) {
                PapiBridge.register(this);
                getLogger().info("PlaceholderAPI found: %guild_icon%, %guild_name%, %guild_color% and %guild_sort% are available");
            }
        });

        // guilds.yml is read off the main thread; commands answer "loading" until it is done
        storage.loadAsync().whenComplete((list, error) -> getServer().getScheduler().runTask(this, () -> {
            if (error != null) {
                getLogger().log(Level.SEVERE, "Could not read guilds.yml. Guild commands stay off so the file is not"
                        + " overwritten. Fix or restore the file and restart the server.", error);
                return;
            }
            guilds.load(list);
            tab.start();
            getLogger().info("Loaded " + list.size() + " guild(s)");
        }));
    }

    @Override
    public void onDisable() {
        if (tab != null) tab.stop();
        if (storage != null) storage.close();
    }

    /** /guild reload: config.yml and messages.yml (guild data is not touched). */
    public void reloadSettings() {
        reloadConfig();
        settings = Settings.load(getConfig(), getLogger());
        messages = Messages.load(getDataPath().resolve("messages.yml"), getResource("messages.yml"));
        auth.init(settings.requireLogin());
        if (guilds.loaded()) tab.start();
    }

    public Settings settings() { return settings; }
    public Messages messages() { return messages; }
    public GuildStorage storage() { return storage; }
    public GuildService guilds() { return guilds; }
    public TabService tab() { return tab; }
    public MenuService menus() { return menus; }
    public AuthHook auth() { return auth; }
    public GuildsApi api() { return api; }
}
