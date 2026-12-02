package online.unisonmc.guilds.menu;

import org.bukkit.inventory.Inventory;

/** The «Logos» menu: 45 logo slots and a navigation row. */
public final class LogoMenu implements MenuHolder {
    private final int page;
    private Inventory inventory;

    LogoMenu(int page) {
        this.page = page;
    }

    int page() { return page; }

    void attach(Inventory inventory) { this.inventory = inventory; }

    @Override
    public Inventory getInventory() { return inventory; }
}
