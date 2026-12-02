package online.unisonmc.guilds.menu;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import net.kyori.adventure.text.minimessage.tag.resolver.Placeholder;
import online.unisonmc.guilds.UnisonGuilds;
import online.unisonmc.guilds.config.Messages;
import online.unisonmc.guilds.config.Settings;
import online.unisonmc.guilds.util.Logos;
import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryCloseEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.InventoryHolder;
import org.bukkit.inventory.ItemStack;

/**
 * The two creation menus. A session lives from "/guild create" until a colour
 * is clicked; closing a menu in between drops it and nothing is created.
 */
public final class MenuService implements Listener {
    private static final int SIZE = 54;
    private static final int LOGOS_PER_PAGE = 45;
    private static final int SLOT_PREV = 45, SLOT_PAGE = 48, SLOT_CLOSE = 49, SLOT_NEXT = 53;
    private static final int SLOT_PREVIEW = 4, SLOT_BACK = 45;

    private final UnisonGuilds plugin;
    private final Map<UUID, Session> sessions = new HashMap<>();

    private static final class Session {
        final String name;
        String symbol;
        /** true while the picked logo is highlighted and the colour menu is about to open */
        boolean switching;

        Session(String name) { this.name = name; }
    }

    public MenuService(UnisonGuilds plugin) {
        this.plugin = plugin;
    }

    private Settings settings() { return plugin.settings(); }
    private Messages msg() { return plugin.messages(); }

    public void start(Player p, String guildName) {
        sessions.put(p.getUniqueId(), new Session(guildName));
        openLogos(p, 0);
    }

    /** Forgets a session without side effects (player left the server). */
    public void drop(UUID player) {
        sessions.remove(player);
    }

    /* ================= «Logos» ================= */

    private void openLogos(Player p, int page) {
        List<String> logos = settings().logos();
        int pages = Math.max(1, (logos.size() + LOGOS_PER_PAGE - 1) / LOGOS_PER_PAGE);
        page = Math.max(0, Math.min(page, pages - 1));
        LogoMenu holder = new LogoMenu(page);
        Inventory inv = Bukkit.createInventory(holder, SIZE, msg().get("menu.logos-title"));
        holder.attach(inv);
        for (int i = 0; i < LOGOS_PER_PAGE; i++) {
            int index = page * LOGOS_PER_PAGE + i;
            if (index >= logos.size()) break;
            inv.setItem(i, logoItem(logos.get(index), false));
        }
        if (page > 0) inv.setItem(SLOT_PREV, button(Material.ARROW, "menu.prev-page"));
        if (page < pages - 1) inv.setItem(SLOT_NEXT, button(Material.ARROW, "menu.next-page"));
        if (pages > 1) inv.setItem(SLOT_PAGE, button(Material.MAP, "menu.page",
                Messages.value("page", page + 1), Messages.value("pages", pages)));
        inv.setItem(SLOT_CLOSE, button(Material.BARRIER, "menu.close"));
        p.openInventory(inv);
    }

    /** A logo is shown as an item whose name is the symbol itself. */
    private ItemStack logoItem(String symbol, boolean selected) {
        ItemStack item = ItemStack.of(settings().logoItem());
        item.editMeta(meta -> {
            meta.displayName(Component.text(symbol, selected ? NamedTextColor.GREEN : NamedTextColor.WHITE)
                    .decoration(TextDecoration.ITALIC, false));
            meta.lore(msg().itemLines(selected ? "menu.logo-selected-lore" : "menu.logo-lore",
                    Messages.value("code", Logos.code(symbol))));
            if (selected) meta.setEnchantmentGlintOverride(true);
        });
        return item;
    }

    private void clickLogo(Player p, LogoMenu menu, int slot) {
        Session s = sessions.get(p.getUniqueId());
        if (s == null) { later(p::closeInventory); return; }
        if (s.switching) return;
        List<String> logos = settings().logos();
        int pages = Math.max(1, (logos.size() + LOGOS_PER_PAGE - 1) / LOGOS_PER_PAGE);
        if (slot == SLOT_CLOSE) { later(p::closeInventory); return; }
        if (slot == SLOT_PREV && menu.page() > 0) { later(() -> openLogos(p, menu.page() - 1)); return; }
        if (slot == SLOT_NEXT && menu.page() < pages - 1) { later(() -> openLogos(p, menu.page() + 1)); return; }
        if (slot >= LOGOS_PER_PAGE) return;
        int index = menu.page() * LOGOS_PER_PAGE + slot;
        if (index >= logos.size()) return;

        // highlight the pick for a moment, then go to the colours
        s.symbol = logos.get(index);
        s.switching = true;
        menu.getInventory().setItem(slot, logoItem(s.symbol, true));
        Bukkit.getScheduler().runTaskLater(plugin, () -> {
            if (sessions.get(p.getUniqueId()) != s) return;
            s.switching = false;
            if (!p.isOnline()) { sessions.remove(p.getUniqueId()); return; }
            if (!(p.getOpenInventory().getTopInventory().getHolder() instanceof LogoMenu)) {
                sessions.remove(p.getUniqueId()); // closed during the highlight
                msg().send(p, "create.cancelled");
                return;
            }
            openColors(p, s);
        }, Math.max(1, settings().highlightTicks()));
    }

    /* ================= «Colors» ================= */

    private void openColors(Player p, Session s) {
        ColorMenu holder = new ColorMenu();
        Inventory inv = Bukkit.createInventory(holder, SIZE, msg().get("menu.colors-title"));
        holder.attach(inv);

        ItemStack preview = ItemStack.of(settings().logoItem());
        preview.editMeta(meta -> {
            meta.displayName(msg().item("menu.preview-name", Placeholder.unparsed("icon", s.symbol), Placeholder.unparsed("name", s.name)));
            meta.lore(msg().itemLines("menu.preview-lore"));
            meta.setEnchantmentGlintOverride(true);
        });
        inv.setItem(SLOT_PREVIEW, preview);

        List<Settings.ColorOption> colors = settings().colors();
        for (int i = 0; i < colors.size() && i < Settings.MAX_COLORS; i++) {
            int slot = (i / 5 + 1) * 9 + 2 + i % 5; // 5 columns x 4 rows in the middle of rows 2-5
            inv.setItem(slot, colorItem(colors.get(i), s));
            holder.map(slot, i);
        }
        inv.setItem(SLOT_BACK, button(Material.ARROW, "menu.back"));
        inv.setItem(SLOT_CLOSE, button(Material.BARRIER, "menu.close"));
        p.openInventory(inv);
    }

    private ItemStack colorItem(Settings.ColorOption c, Session s) {
        ItemStack item = ItemStack.of(c.item());
        item.editMeta(meta -> {
            meta.displayName(Component.text(c.name(), c.color()).decoration(TextDecoration.ITALIC, false));
            meta.lore(msg().itemLines("menu.color-lore",
                    Placeholder.component("preview", Component.text(s.symbol + " " + s.name, c.color())),
                    Messages.value("hex", c.hex())));
        });
        return item;
    }

    private void clickColor(Player p, ColorMenu menu, int slot) {
        Session s = sessions.get(p.getUniqueId());
        if (s == null || s.symbol == null) { later(p::closeInventory); return; }
        if (slot == SLOT_BACK) { later(() -> openLogos(p, 0)); return; }
        if (slot == SLOT_CLOSE) { later(p::closeInventory); return; }
        Integer index = menu.colorAt(slot);
        List<Settings.ColorOption> colors = settings().colors();
        if (index == null || index >= colors.size()) return;
        Settings.ColorOption color = colors.get(index);
        sessions.remove(p.getUniqueId()); // finished: closing now must not say "cancelled"
        later(() -> {
            p.closeInventory(InventoryCloseEvent.Reason.PLUGIN);
            plugin.guilds().create(p, s.name, s.symbol, color);
        });
    }

    /* ================= shared ================= */

    private ItemStack button(Material material, String key, net.kyori.adventure.text.minimessage.tag.resolver.TagResolver... tags) {
        ItemStack item = ItemStack.of(material);
        item.editMeta(meta -> meta.displayName(msg().item(key, tags)));
        return item;
    }

    /** Opening or closing inventories inside a click event is unsafe; do it on the next tick. */
    private void later(Runnable task) {
        Bukkit.getScheduler().runTask(plugin, task);
    }

    /* ================= events ================= */

    @EventHandler(priority = EventPriority.LOWEST)
    public void onClick(InventoryClickEvent e) {
        InventoryHolder holder = e.getView().getTopInventory().getHolder();
        if (!(holder instanceof MenuHolder menu)) return;
        e.setCancelled(true); // nothing can be taken out or put in, including shift-clicks
        if (!(e.getWhoClicked() instanceof Player p)) return;
        if (e.getClickedInventory() != e.getView().getTopInventory()) return;
        switch (menu) {
            case LogoMenu logos -> clickLogo(p, logos, e.getRawSlot());
            case ColorMenu colors -> clickColor(p, colors, e.getRawSlot());
        }
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onDrag(InventoryDragEvent e) {
        if (e.getView().getTopInventory().getHolder() instanceof MenuHolder) e.setCancelled(true);
    }

    @EventHandler
    public void onClose(InventoryCloseEvent e) {
        if (!(e.getInventory().getHolder() instanceof MenuHolder)) return;
        if (e.getReason() == InventoryCloseEvent.Reason.OPEN_NEW) return; // moving between our menus
        UUID id = e.getPlayer().getUniqueId();
        Session s = sessions.get(id);
        if (s == null || s.switching) return;
        sessions.remove(id);
        if (e.getReason() != InventoryCloseEvent.Reason.DISCONNECT && e.getPlayer() instanceof Player p) {
            msg().send(p, "create.cancelled");
        }
    }
}
