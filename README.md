# Clean Media

Expand gallery thumbnails to full size and clean up bloated video controls. Also comes with enhanced video controls, including remembering position, seeking with `j` and `l`, and pausing with the space bar.

Clean Media is a Firefox extension for replacing linked thumbnails with the original image and using Firefox’s native video controls. You can customise its rules globally or per site, and disable it for any site from the toolbar.

## Settings and backups

- Use the popup to enable or disable Clean Media on the current hostname. Changing the toggle reloads the current tab.
- Choose **Edit site settings** for the current hostname or use the gear icon for global settings. The settings page also lets you add and edit other hostnames. CSS selectors and regular expressions are validated before saving. Refresh open pages after saving.
- Open a **Built-in rules** list under images, videos, or URL replacements to inspect the rules shipped with Clean Media. Turn individual rules on or off, or choose **Copy to custom rules** to make an editable copy. Choose **Save settings** to apply changes. The built-in rules update with the extension.
- Open **Import, export, or reset settings** to back up custom rules, site toggles, and the IDs of built-in rules you turned off. **Import JSON** validates the entire file before replacing the saved configuration. Export first if you want to keep a backup, and save any drafts you want included. Managed settings can be exported and are edited through their source file.
- Choose **Reset to defaults…** and confirm to restore the bundled rules. This clears custom global and site settings, site toggles, and unsaved edits. Refresh open pages to apply the defaults.

![Screenshot](https://raw.githubusercontent.com/JakeHPark/Clean-Media/refs/heads/main/Screenshot.png)

## What Clean Media changes

### Images

For matching thumbnails, Clean Media checks the enclosing link and replaces the image source if that target loads as an image. It also clears competing responsive sources and lets large images scale to fit the page column. Gallery items wrap when there is too little room to sit side by side.

### URL replacements

Rules operate on the full absolute HTTP(S) URL, including any query string or fragment. Clean Media tries the enclosing link first, then the image’s current source, `src`, and lazy-loading `data-src`. Replacements can use JavaScript regex capture groups such as `$1`. Enter the pattern without surrounding slashes and choose flags separately. Global rules run first, followed by matching site rules in configuration order. A site key refers to the page or frame hostname. The pattern can separately match the image host. If the rewritten image fails to load, Clean Media tries the normal linked-image rule.

![Screenshot 2](https://raw.githubusercontent.com/JakeHPark/Clean-Media/refs/heads/main/Screenshot%202.png)

**Resize the surrounding wrapper** is on by default for each URL replacement. Once the replacement image loads, Clean Media fits its wrapper to the image using Automatic sizing or the matching image rule’s wrapper setting. Turn the checkbox off to keep the site’s wrapper dimensions while still replacing the image URL. If several replacements change the same URL, the last one that changes it sets this option.

Use **Skip images matching** to exclude images from an individual replacement. Enter a CSS selector that matches the image itself, such as `.toolbar img` or `img.badge`. You can list several selectors separated by commas. Other replacement rules and image selectors still apply. The bundled Wikimedia replacement uses this option to preserve toolbar badges and notice icons.

For lazy-loaded images, Clean Media tries the replacement as you approach the image while scrolling. In Wikimedia galleries, expanded images get their own rows while other tiles are still thumbnail-sized.

### Video settings

Under **Video settings**, choose **Add video rule** and enter a CSS selector for the player or the `video` element. Use **Edit site settings** to target one site, or the gear icon for global rules. Each rule has four switches.

| Setting | What it does |
| --- | --- |
| **Use Firefox video controls** | Removes the site’s custom controls, shows Firefox’s built-in video controls, and restores Firefox’s right-click menu on the video. On supported players, the site controls stay available until playback starts and return during ads, loading, or errors. |
| **Keep playing the same clip** | Helps when a site switches videos midway through playback or when you skip ahead. Clean Media opens a separate Firefox player if it can load the same clip. Enabled by default for New York Post. |
| **Prefer child video source** | Tries the video’s nested sources first when a site plays an ad from its main URL. The main URL remains a fallback. Enabled by default for all videos on enabled pages. |
| **Enhanced video controls** | Adds keyboard shortcuts and remembers your playback position on the first video the rule matches. Enabled by default for DotoriTV. |

The first matching video rule wins. Exact-site rules come first, then matching wildcard rules from most to least specific, then global rules. If a rule targets the video directly and leaves both control selectors blank, Clean Media can use the surrounding player's cleanup settings. Choose **Save settings** and refresh the page to apply changes.

#### Advanced

**Advanced** appears when **Use Firefox video controls** or **Enhanced video controls** is on. With Firefox controls enabled, **Hide these site controls** takes a CSS selector for the controls to hide when Firefox takes over. **Show Firefox controls before playback** lets Firefox take over as soon as the video has a source. **Leave site controls on when** takes a selector for a player state such as loading or a container with a separate playing ad.

**Keep playing the same clip** tries the current video source first. The optional published-file fields help Clean Media find the same clip when the current source can’t play independently. If an ad or loading state interrupts the switch, Clean Media retries when playback is ready again. If neither source works, the site player stays available.

For example, suppose the player contains `<div data-video-id="episode-abc123">` and the page lists `https://media.example/abc123.mp4` as the video file.

| Field | Example |
| --- | --- |
| Which element contains the video ID? | `[data-video-id]` finds the element inside the player. |
| Which attribute should Clean Media read? | `data-video-id` reads the value `episode-abc123`. |
| Pattern for the attribute’s value | `^episode-(.+)$` captures `abc123` from that value. |
| Pattern for the published file URL | `^https://media\.example/([a-z0-9]+)\.mp4$` captures `abc123` from the full URL. |

Clean Media uses the published file only when both patterns capture the same ID. Leave these fields blank if the current video source works.

## Image wrapper sizing

An image can still look thumbnail-sized when the page puts it inside a fixed-width box. **Wrapper sizing** controls how Clean Media resizes that box after the full-size image loads. The wrapper fits the image up to the width available in the page column. WordPress captions and figure captions wrap to fit under the image.

Open **Edit site settings** from the toolbar, or use the gear icon to set a global rule. Under **Image rules**, edit an existing rule or choose **Add image rule**. Enter the thumbnail’s CSS selector in **Image selector**, then choose a **Wrapper sizing** mode.

| Mode | When to use it |
| --- | --- |
| **Automatic** | Start here. Clean Media resizes simple boxes that contain the image and an optional caption. It stops at other content or page layout containers. |
| **Match a wrapper** | Use this when a specific box is still too narrow. In **Wrapper selector**, enter a CSS selector for the box that contains the image, such as `.wp-caption`. Clean Media uses the nearest matching ancestor and falls back to Automatic when none matches. |
| **Off** | Use this to keep the site’s surrounding layout. Clean Media still replaces the image URL when the linked image loads. |

Choose **Save settings**, then refresh the page. The first matching image rule sets the wrapper mode. Clean Media checks exact-site rules first, then matching wildcards from most to least specific, then global rules. Use **Move up** to put a specific rule ahead of a broader one in the same list.

The bundled WordPress attachment rule uses **Match a wrapper** with `.wp-caption`. If you already have a saved WordPress image rule, you can set those values on that rule.

## Enhanced video controls

Turn on **Enhanced video controls** in a video rule. The shortcuts and playback memory apply to the **first video the rule matches**, in page order. Enter `video` to target the first video, or use a selector like `.main-player` to target a particular player. If several rules qualify, the first one in rule order with enhanced controls enabled and a matching video gets the shortcuts. This works separately in each embedded frame and alongside Firefox’s native controls.

| Shortcut | What it does |
| --- | --- |
| Space or K | Play or pause |
| Left and right arrows | Jump back or forward 5 seconds |
| J and L | Jump back or forward 10 seconds |
| Up and down arrows | Raise or lower volume by 10 percentage points |
| M | Mute or unmute |

When the switch is on, open **Advanced** in the same rule and look for **Enhanced control settings** to change the jump times, volume step, and playback memory. Seek, volume, and mute shortcuts briefly show feedback over the video. Use **Where to show shortcut feedback** to center the message over another element, such as the whole player. Note that J and L may conflict with other extensions like Vimium, which is fine if you're only using the arrow keys.

Clean Media remembers where you stopped using the site’s local storage in Firefox. By default, it uses the page and video addresses to tell clips apart. If the page address uses a video ID, such as `?v=123`, enter `q:v` under **How to remember playback positions** to remember each ID separately. If the parameter is missing, Clean Media uses the page and video addresses. A plain name shares one saved position across videos on that site configured with that name. Playback positions stay in Firefox and are separate from settings backups.

Enhanced controls are off in the bundled global rules. To use them on one site, enable them in a site rule. To use them on many sites, enable them in a global rule.

## Built-in integrations

| Site or media host | Default behavior |
| --- | --- |
| **Blogger and Blogspot** | All `img` elements are eligible for linked-image expansion on `blogspot.com` and its subdomains. Clean Media also matches `img[src*="blogger.googleusercontent.com"]` on any site. |
| **Wikimedia** | Rewrites thumbnail URLs from `thumb.wikimedia.org` and `upload.wikimedia.org` to the original file and drops the query string and fragment. This works for Commons galleries, images linked to file description pages, and Wikimedia images embedded on other sites. |
| **Pixhost** | Rewrites `t2.pixhost.*/thumbs/…` to `https://img2.pixhost.cc/images/…` and preserves the rest of the URL. Also covers lazy-loaded images using `data-src`. |
| **DotoriTV** | Uses Firefox video controls and adds enhanced controls to the first `video` on `dotoritv.com` and its subdomains. Playback resumes by video ID from the `v` parameter in the page address. |
| **New York Post** | Cleans up JW Player and Connatix controls on `nypost.com` and its subdomains. If the article publishes a playable MP4 matching the embedded clip, Clean Media uses a single native player after the main video starts so seeking stays on the article clip. If the MP4 fails to load, the site player remains available. |

The global video selectors cover Video.js, MediaElement.js, Plyr, and JW Player. The mobile Video.js rule hides the touch overlay and PeerTube’s mobile button overlay when Firefox takes over. On desktop Video.js, the site’s Play button stays available until playback starts. For mobile Video.js, MediaElement.js, and Plyr’s HTML5 video mode, Firefox provides the Play button and seek bar as soon as the video has a source.

The global image defaults match classes containing `thumbnail` and the gallery markup below. Selector-based expansion still requires a link to a loadable image.

| Gallery or image markup | Default image selector |
| --- | --- |
| FooGallery | `img.fg-image` |
| WordPress attachment images | `img:is([class^="wp-image-"], [class*=" wp-image-"])` with the nearest `.wp-caption` wrapper, when present |
| WordPress Gallery block | `.wp-block-gallery .wp-block-image a img` |
| Legacy WordPress Gallery block | `.wp-block-gallery .blocks-gallery-item a img` |
| Classic WordPress gallery and Elementor Basic Gallery | `.gallery-item .gallery-icon a img` |
| NextGEN Gallery | `.ngg-gallery-thumbnail a img` |
| WooCommerce classic product gallery | `.woocommerce-product-gallery__image a img` |
| PhotoSwipe | `a[data-pswp-width][data-pswp-height] img` |
| Fancybox | `a[data-fancybox] img` |

## Configuration format

The [built-in rules](src/config.json) come from the installed extension. Saved and managed configurations contain custom rules and a `disabledDefaults` list of IDs from the built-in file. For images and videos, custom rules take priority over built-in rules at the same scope. Site rules add to global rules. Use a hostname such as `example.org` for that host alone or `*.example.org` for the root domain and all its subdomains. An exact site’s enable/disable toggle takes precedence over a matching wildcard toggle.

Older settings and backups that included copies of the built-in rules are converted automatically. Clean Media recognises unchanged copies and uses the current built-in versions. Edited and custom rules are kept. Built-in rules removed from older settings may need to be turned off again.

Here is an example settings backup.

```json
{
  "disabledDefaults": ["pixhost"],
  "global": {
    "images": [
      { "selector": "img:is([class^=\"wp-image-\"], [class*=\" wp-image-\"])", "wrapper": { "selector": ".wp-caption" } },
      { "selector": "img[class*=\"thumbnail\"]" },
      { "selector": "img.fg-image" }
    ],
    "videos": [
      { "selector": ".video-js" },
      { "selector": ".jwplayer" },
      { "selector": "video", "useNativeVideoControls": false, "preferVideoSources": true }
    ],
    "rewrites": []
  },
  "sites": {
    "example.org": {
      "images": [{ "selector": "img.preview", "wrapper": "off" }],
      "videos": [{
        "selector": ".player-root",
        "useNativeVideoControls": true,
        "keepOriginalVideo": false,
        "hideControls": ".player-buttons",
        "leaveSiteControlsOnWhen": ".loading, .advertisement",
        "enhancedVideoControls": { "saveKey": "q:v" }
      }],
      "rewrites": [
        {
          "pattern": "^https://images\\.example\\.org/thumbs/(.+)\\.jpg$",
          "replacement": "https://images.example.org/originals/$1.jpg",
          "flags": "i",
          "resizeWrapper": false,
          "excludeSelector": ".toolbar img"
        }
      ]
    },
    "*.example.net": {
      "enabled": false
    },
    "player.example.org": {
      "videos": [{ "selector": "video", "useNativeVideoControls": false, "preferVideoSources": false }]
    }
  }
}
```

Each image rule contains a CSS `selector` and an optional `wrapper` setting. The JSON values corresponding to [the three wrapper modes](#image-wrapper-sizing) are `"auto"`, `{ "selector": ".your-wrapper" }`, and `"off"`. Omitting `wrapper` selects Automatic. Older backups that list image selectors as plain strings still import as Automatic, and exports use the object format.

URL replacement rules accept an optional boolean `resizeWrapper`, which defaults to `true`, and an optional CSS `excludeSelector`, which defaults to no exclusions.

Each video rule can set `useNativeVideoControls` (defaults to `true`), `keepOriginalVideo` (defaults to `false`), and `preferVideoSources` (defaults to `true`). The first matching rule wins. Exact-site rules come first, followed by wildcard rules from most to least specific, then global rules. The bundled catch-all `video` rule prefers nested sources while leaving the controls on otherwise unmatched videos alone. Older backups with video toggles at the site or global level are upgraded on import.

A video rule requires `selector` and accepts optional `hideControls` and `leaveSiteControlsOnWhen` selectors. Set `showNativeControlsEarly` to `true` to use Firefox controls as soon as the video has a source. The optional `publishedFile` fallback uses `clipIdSelector`, `clipIdAttribute` (defaults to `id`), `clipIdPattern`, and `fileUrlPattern`. The first capture group of both patterns must identify the same clip. Older backups with string video selectors still load.

`enhancedVideoControls` is an optional video rule setting. Use `true` for the built-in shortcut steps and playback memory, or provide an object with any of `overlayParentSelector`, `saveKey`, `arrowSeekSeconds` (default `5`), `jlSeekSeconds` (default `10`), and `volumeStep` (default `0.1`, or 10 percentage points). Use `false` or omit it to turn it off for that rule. Older backups with a separate enhanced-controls setting are upgraded on import.

## Debugging on Android via wireless ADB

Refer to [this guide](https://gist.github.com/JakeHPark/a908ba5f61a9a9fb28159b1297d52350) for wireless debugging, with additional instructions for NixOS.
