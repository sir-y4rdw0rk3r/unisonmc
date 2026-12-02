package online.unisonmc.guilds.util;

import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Logo symbols. In config.yml they are written as codes; in the data file a
 * guild keeps the code ("U+2694"), and the symbol is built from it for display.
 */
public final class Logos {
    // "U+2694", "u2694" or "2694"
    private static final Pattern U_PLUS = Pattern.compile("^[Uu]?\\+?([0-9A-Fa-f]{4,6})$");
    // a literal "⚔" / "\U0001F525" that YAML left unescaped (single quotes)
    private static final Pattern ESCAPED = Pattern.compile("^\\\\[uU]([0-9A-Fa-f]{4,8})$");
    private static final int VARIATION_SELECTOR = 0xFE0F;

    private Logos() {}

    /** Turns any supported notation into the symbol itself, or empty if it is not one symbol. */
    public static Optional<String> parse(String raw) {
        if (raw == null) return Optional.empty();
        String s = raw.strip();
        if (s.isEmpty()) return Optional.empty();
        int cp;
        Matcher m = U_PLUS.matcher(s);
        if (!m.matches()) m = ESCAPED.matcher(s);
        if (m.matches()) {
            cp = Integer.parseInt(m.group(1), 16);
        } else {
            int count = s.codePointCount(0, s.length());
            // an emoji may come with a trailing variation selector; the symbol is the first code point
            if (count == 1 || (count == 2 && s.codePointAt(s.offsetByCodePoints(0, 1)) == VARIATION_SELECTOR)) {
                cp = s.codePointAt(0);
            } else {
                return Optional.empty();
            }
        }
        if (!Character.isValidCodePoint(cp) || Character.isISOControl(cp)) return Optional.empty();
        return Optional.of(new String(Character.toChars(cp)));
    }

    /** The stored code of a symbol, e.g. "U+2694". */
    public static String code(String symbol) {
        return "U+" + Integer.toHexString(symbol.codePointAt(0)).toUpperCase(Locale.ROOT);
    }

    /** Symbol for a stored code; a question mark if the code is broken. */
    public static String symbol(String code) {
        return parse(code).orElse("?");
    }
}
