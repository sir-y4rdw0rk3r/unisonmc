package online.unisonmc.guilds.hook;

import online.unisonmc.guilds.UnisonGuilds;

/**
 * Keeps PlaceholderAPI classes out of the main class: this class is only
 * loaded when PlaceholderAPI is installed, so the plugin runs fine without it.
 */
public final class PapiBridge {
    private PapiBridge() {}

    public static void register(UnisonGuilds plugin) {
        new PlaceholderHook(plugin).register();
    }
}
