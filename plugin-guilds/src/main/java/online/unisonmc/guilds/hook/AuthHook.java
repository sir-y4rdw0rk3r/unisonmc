package online.unisonmc.guilds.hook;

import java.lang.reflect.Method;
import java.util.logging.Logger;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.plugin.Plugin;

/**
 * LibreLogin check: guild commands only after login.
 * <p>
 * LibreLogin already blocks commands for players who have not logged in. This
 * hook is a second line of defence: when the LibreLogin API is found, every
 * guild command asks it directly. It is looked up by reflection, so the
 * plugin works with or without LibreLogin (and with forks that keep its API).
 */
public final class AuthHook {
    private static final String[] PLUGIN_NAMES = {"LibreLogin", "LibreLoginNext", "LibreLogin-Next"};

    private final Logger log;
    private Object provider;
    private Method isAuthorized;

    public AuthHook(Logger log) {
        this.log = log;
    }

    /** Looks for LibreLogin; call after all plugins are enabled. */
    public void init(boolean required) {
        provider = null;
        isAuthorized = null;
        if (!required) return;
        Plugin libre = null;
        for (String name : PLUGIN_NAMES) {
            Plugin p = Bukkit.getPluginManager().getPlugin(name);
            if (p != null && p.isEnabled()) { libre = p; break; }
        }
        if (libre == null) return;
        try {
            ClassLoader cl = libre.getClass().getClassLoader();
            Class<?> providerClass = Class.forName("xyz.kyngs.librelogin.api.provider.LibreLoginProvider", true, cl);
            Object api = providerClass.getMethod("getLibreLogin").invoke(null);
            Object auth = api.getClass().getMethod("getAuthorizationProvider").invoke(api);
            for (Method m : auth.getClass().getMethods()) {
                if (m.getName().equals("isAuthorized") && m.getParameterCount() == 1
                        && m.getParameterTypes()[0].isAssignableFrom(Player.class)) {
                    m.setAccessible(true);
                    provider = auth;
                    isAuthorized = m;
                    break;
                }
            }
            if (isAuthorized != null) log.info("LibreLogin found: guild commands work only after login");
            else log.warning("LibreLogin API changed; relying on LibreLogin's own command blocking");
        } catch (ReflectiveOperationException | RuntimeException | LinkageError e) {
            log.warning("LibreLogin API not available (" + e.getClass().getSimpleName()
                    + "); relying on LibreLogin's own command blocking");
        }
    }

    /** True if logged in, or if there is no LibreLogin API to ask. */
    public boolean isLoggedIn(Player player) {
        if (isAuthorized == null) return true;
        try {
            return (boolean) isAuthorized.invoke(provider, player);
        } catch (ReflectiveOperationException | RuntimeException e) {
            return true;
        }
    }
}
