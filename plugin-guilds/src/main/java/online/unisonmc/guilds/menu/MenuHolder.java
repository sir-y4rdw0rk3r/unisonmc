package online.unisonmc.guilds.menu;

import org.bukkit.inventory.InventoryHolder;

/** Marks inventories opened by this plugin, so clicks in them are always cancelled. */
public sealed interface MenuHolder extends InventoryHolder permits LogoMenu, ColorMenu {
}
