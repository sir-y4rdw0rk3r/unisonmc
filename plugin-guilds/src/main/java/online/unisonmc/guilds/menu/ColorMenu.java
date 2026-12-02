package online.unisonmc.guilds.menu;

import java.util.HashMap;
import java.util.Map;

import org.bukkit.inventory.Inventory;

/** The «Colors» menu: a 5 x 4 grid of colours plus back and close buttons. */
public final class ColorMenu implements MenuHolder {
    /** inventory slot -> index in the configured colour list */
    private final Map<Integer, Integer> colorBySlot = new HashMap<>();
    private Inventory inventory;

    void attach(Inventory inventory) { this.inventory = inventory; }

    void map(int slot, int colorIndex) { colorBySlot.put(slot, colorIndex); }

    Integer colorAt(int slot) { return colorBySlot.get(slot); }

    @Override
    public Inventory getInventory() { return inventory; }
}
