package space.thezah.chillnight;

import java.net.URI;

/** Only the owner's HTTPS production origin may run inside the game WebView. */
final class OriginPolicy {
    static final String GAME_URL = "https://chillnight.thezah.space/";

    static boolean isGame(String value) {
        try {
            URI uri = new URI(value);
            return "https".equalsIgnoreCase(uri.getScheme())
                && "chillnight.thezah.space".equalsIgnoreCase(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443)
                && uri.getRawUserInfo() == null;
        } catch (Exception ignored) { return false; }
    }

    static boolean isExternalWeb(String value) {
        try {
            URI uri = new URI(value);
            return ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                && uri.getHost() != null && uri.getRawUserInfo() == null;
        } catch (Exception ignored) { return false; }
    }
}
