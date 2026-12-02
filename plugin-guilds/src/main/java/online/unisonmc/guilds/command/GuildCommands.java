package online.unisonmc.guilds.command;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.function.Consumer;

import com.mojang.brigadier.Command;
import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.context.CommandContext;
import com.mojang.brigadier.suggestion.Suggestions;
import com.mojang.brigadier.suggestion.SuggestionsBuilder;
import com.mojang.brigadier.tree.LiteralCommandNode;
import io.papermc.paper.command.brigadier.CommandSourceStack;
import io.papermc.paper.command.brigadier.Commands;
import online.unisonmc.guilds.UnisonGuilds;
import online.unisonmc.guilds.api.GuildInfo;
import online.unisonmc.guilds.service.GuildService;
import org.bukkit.Bukkit;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;

/**
 * /guild and /gc, built with Paper's Brigadier API (native tab completion,
 * no plugin.yml command entries). Suggestions read only the thread-safe snapshot.
 */
public final class GuildCommands {
    private final UnisonGuilds plugin;

    public GuildCommands(UnisonGuilds plugin) {
        this.plugin = plugin;
    }

    private GuildService svc() { return plugin.guilds(); }

    public LiteralCommandNode<CommandSourceStack> guild() {
        return Commands.literal("guild")
                .executes(ctx -> sender(ctx, s -> plugin.messages().sendLines(s, "help")))
                .then(Commands.literal("create")
                        .requires(src -> src.getSender().hasPermission("guild.create"))
                        .executes(ctx -> player(ctx, p -> plugin.messages().send(p, "create.usage")))
                        // greedy so Cyrillic names work: Brigadier's "word" allows only ASCII
                        .then(Commands.argument("name", StringArgumentType.greedyString())
                                .executes(ctx -> player(ctx, p -> svc().startCreation(p, str(ctx, "name"))))))
                .then(Commands.literal("invite")
                        .then(Commands.argument("player", StringArgumentType.word())
                                .suggests(this::invitable)
                                .executes(ctx -> player(ctx, p -> svc().invite(p, str(ctx, "player"))))))
                .then(Commands.literal("accept")
                        .executes(ctx -> player(ctx, p -> svc().accept(p, null)))
                        .then(Commands.argument("guild", StringArgumentType.greedyString())
                                .suggests(this::invitedTo)
                                .executes(ctx -> player(ctx, p -> svc().accept(p, str(ctx, "guild"))))))
                .then(Commands.literal("deny")
                        .executes(ctx -> player(ctx, p -> svc().deny(p, null)))
                        .then(Commands.argument("guild", StringArgumentType.greedyString())
                                .suggests(this::invitedTo)
                                .executes(ctx -> player(ctx, p -> svc().deny(p, str(ctx, "guild"))))))
                .then(Commands.literal("kick")
                        .then(Commands.argument("player", StringArgumentType.word())
                                .suggests(this::kickable)
                                .executes(ctx -> sender(ctx, s -> svc().kick(s, str(ctx, "player"))))))
                .then(Commands.literal("leave")
                        .executes(ctx -> player(ctx, p -> svc().leave(p))))
                .then(Commands.literal("transfer")
                        .then(Commands.argument("player", StringArgumentType.word())
                                .suggests(this::ownMembers)
                                .executes(ctx -> player(ctx, p -> svc().transfer(p, str(ctx, "player"), false)))
                                .then(Commands.literal("confirm")
                                        .executes(ctx -> player(ctx, p -> svc().transfer(p, str(ctx, "player"), true))))))
                .then(Commands.literal("disband")
                        .executes(ctx -> player(ctx, p -> svc().disband(p, false)))
                        .then(Commands.literal("confirm")
                                .executes(ctx -> player(ctx, p -> svc().disband(p, true))))
                        .then(Commands.argument("name", StringArgumentType.greedyString())
                                .requires(src -> src.getSender().hasPermission(GuildService.ADMIN))
                                .suggests(this::guildNames)
                                .executes(ctx -> sender(ctx, s -> svc().adminDisband(s, str(ctx, "name"))))))
                .then(Commands.literal("info")
                        .executes(ctx -> sender(ctx, s -> svc().info(s, null)))
                        .then(Commands.argument("name", StringArgumentType.greedyString())
                                .suggests(this::guildNames)
                                .executes(ctx -> sender(ctx, s -> svc().info(s, str(ctx, "name"))))))
                .then(Commands.literal("list")
                        .executes(ctx -> sender(ctx, s -> svc().list(s))))
                .then(Commands.literal("reload")
                        .requires(src -> src.getSender().hasPermission(GuildService.ADMIN))
                        .executes(ctx -> {
                            plugin.reloadSettings();
                            plugin.messages().send(ctx.getSource().getSender(), "common.reloaded");
                            return Command.SINGLE_SUCCESS;
                        }))
                .build();
    }

    public LiteralCommandNode<CommandSourceStack> guildChat() {
        return Commands.literal("gc")
                .executes(ctx -> player(ctx, p -> plugin.messages().send(p, "chat.usage")))
                .then(Commands.argument("message", StringArgumentType.greedyString())
                        .executes(ctx -> player(ctx, p -> svc().chat(p, str(ctx, "message")))))
                .build();
    }

    /* ================= gates ================= */

    /** Player-only command: loaded data and a finished LibreLogin login are required. */
    private int player(CommandContext<CommandSourceStack> ctx, Consumer<Player> action) {
        CommandSender sender = ctx.getSource().getSender();
        if (!(sender instanceof Player p)) {
            plugin.messages().send(sender, "common.players-only");
            return 0;
        }
        return sender(ctx, s -> action.accept(p));
    }

    /** Console or player. */
    private int sender(CommandContext<CommandSourceStack> ctx, Consumer<CommandSender> action) {
        CommandSender sender = ctx.getSource().getSender();
        if (!svc().loaded()) {
            plugin.messages().send(sender, "common.loading");
            return 0;
        }
        if (sender instanceof Player p && !plugin.auth().isLoggedIn(p)) {
            plugin.messages().send(p, "common.not-logged-in");
            return 0;
        }
        action.accept(sender);
        return Command.SINGLE_SUCCESS;
    }

    private static String str(CommandContext<CommandSourceStack> ctx, String name) {
        return StringArgumentType.getString(ctx, name);
    }

    /* ================= suggestions ================= */

    private static CompletableFuture<Suggestions> suggest(SuggestionsBuilder b, Iterable<String> options) {
        String typed = b.getRemainingLowerCase();
        for (String o : options) if (o.toLowerCase(Locale.ROOT).startsWith(typed)) b.suggest(o);
        return b.buildFuture();
    }

    private CompletableFuture<Suggestions> invitable(CommandContext<CommandSourceStack> ctx, SuggestionsBuilder b) {
        var members = svc().snapshot().byMember();
        List<String> out = new ArrayList<>();
        for (Player p : Bukkit.getOnlinePlayers()) {
            if (p.equals(ctx.getSource().getSender()) || members.containsKey(p.getUniqueId())) continue;
            out.add(p.getName());
        }
        return suggest(b, out);
    }

    private CompletableFuture<Suggestions> invitedTo(CommandContext<CommandSourceStack> ctx, SuggestionsBuilder b) {
        if (!(ctx.getSource().getSender() instanceof Player p)) return b.buildFuture();
        return suggest(b, svc().invitedTo(p.getUniqueId()));
    }

    private CompletableFuture<Suggestions> kickable(CommandContext<CommandSourceStack> ctx, SuggestionsBuilder b) {
        CommandSender sender = ctx.getSource().getSender();
        List<String> out = new ArrayList<>();
        if (sender.hasPermission(GuildService.ADMIN)) {
            for (GuildInfo g : svc().snapshot().byId().values()) {
                g.members().forEach((uuid, nick) -> { if (!uuid.equals(g.leader())) out.add(nick); });
            }
        } else if (sender instanceof Player p) {
            GuildInfo g = svc().snapshot().byMember().get(p.getUniqueId());
            if (g != null && g.leader().equals(p.getUniqueId())) {
                g.members().forEach((uuid, nick) -> { if (!uuid.equals(p.getUniqueId())) out.add(nick); });
            }
        }
        return suggest(b, out);
    }

    private CompletableFuture<Suggestions> ownMembers(CommandContext<CommandSourceStack> ctx, SuggestionsBuilder b) {
        if (!(ctx.getSource().getSender() instanceof Player p)) return b.buildFuture();
        GuildInfo g = svc().snapshot().byMember().get(p.getUniqueId());
        List<String> out = new ArrayList<>();
        if (g != null) {
            UUID self = p.getUniqueId();
            g.members().forEach((uuid, nick) -> { if (!uuid.equals(self)) out.add(nick); });
        }
        return suggest(b, out);
    }

    private CompletableFuture<Suggestions> guildNames(CommandContext<CommandSourceStack> ctx, SuggestionsBuilder b) {
        List<String> out = new ArrayList<>();
        for (GuildInfo g : svc().snapshot().byId().values()) out.add(g.name());
        return suggest(b, out);
    }
}
