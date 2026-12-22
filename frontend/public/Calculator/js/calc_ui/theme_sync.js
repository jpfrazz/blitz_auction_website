(function () {
    // Keep the Calculator's accents in sync with the theme color chosen in the site's Settings modal.
    // The Calculator runs in a same-origin iframe, so localStorage['eb-primary-color'] and the
    // parent document's --eb-primary are shared; CSS custom properties, however, are per-document.
    const STORAGE_KEY = "eb-primary-color";
    const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

    function normalizeColor(value) {
        if (typeof value !== "string") return null;
        const color = value.trim();
        if (!HEX_COLOR.test(color)) return null;
        if (color.length === 4) {
            return "#" + color[1] + color[1] + color[2] + color[2] + color[3] + color[3];
        }
        return color.toUpperCase();
    }

    function rgbTriplet(hex) {
        return [
            parseInt(hex.slice(1, 3), 16),
            parseInt(hex.slice(3, 5), 16),
            parseInt(hex.slice(5, 7), 16)
        ].join(", ");
    }

    function applyThemeColor(color) {
        const root = document.documentElement;
        root.style.setProperty("--eb-primary", color);
        root.style.setProperty("--eb-primary-rgb", rgbTriplet(color));
        root.style.setProperty("--eb-primary-hover", "color-mix(in srgb, " + color + ", white 15%)");
    }

    function getParentThemeColor() {
        try {
            if (window.parent && window.parent !== window && window.parent.document) {
                return window.parent.document.documentElement.style.getPropertyValue("--eb-primary");
            }
        } catch (error) {
            // Standalone Calculator (or cross-origin parent): localStorage still works.
        }
        return "";
    }

    function getStoredThemeColor() {
        try {
            return localStorage.getItem(STORAGE_KEY) || "";
        } catch (error) {
            return "";
        }
    }

    function syncThemeColor(preferred) {
        const candidate = preferred !== undefined ? preferred : (getParentThemeColor() || getStoredThemeColor());
        const color = normalizeColor(candidate);
        // Ignore half-typed custom colors while the user edits the Settings text field;
        // CSS :root keeps the last valid color (or the #7CB946 default).
        if (color) applyThemeColor(color);
    }

    syncThemeColor();
    window.addEventListener("storage", function (event) {
        if (event.key === STORAGE_KEY || event.key === null) {
            syncThemeColor(event.newValue || getParentThemeColor() || getStoredThemeColor());
        }
    });
    window.addEventListener("eb-settings-changed", function () {
        syncThemeColor();
    });
    try {
        if (window.parent && window.parent !== window) {
            window.parent.addEventListener("eb-settings-changed", function () {
                syncThemeColor();
            });
        }
    } catch (error) {}
    document.addEventListener("DOMContentLoaded", function () {
        syncThemeColor();
    });
})();
