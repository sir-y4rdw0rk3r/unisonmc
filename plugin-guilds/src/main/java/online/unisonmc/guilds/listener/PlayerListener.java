package online.unisonmc.guilds.listener;

import online.unisonmc.guilds.UnisonGuilds;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;

/** Join and quit: fresh nick in the data, open menus dropped, tab updated. */
public final class PlayerListener implements Listener {
    private final UnisonGuilds plugin;

    public PlayerListener(UnisonGuilds plugin) {
        this.plugin = plugin;
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onJoin(PlayerJoinEvent e) {
        if (!plugin.guilds().loaded()) return;
        plugin.guilds().onJoin(e.getPlayer());
        plugin.tab().requestRefresh();
    }

    @EventHandler(priority = EventPriority.MONITOR)
    public void onQuit(PlayerQuitEvent e) {
        plugin.menus().drop(e.getPlayer().getUniqueId());
        plugin.guilds().onQuit(e.getPlayer());
        plugin.tab().requestRefresh();
    }
}
