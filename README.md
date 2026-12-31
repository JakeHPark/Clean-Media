# Clean Media

Expand gallery thumbnails to full size and clean up bloated video controls. Clean Media works in Firefox on desktop and Android.

## Features

- **Full-size images.** Replace linked thumbnails with the original images, resize their wrappers and captions, and wrap gallery items to fit the page.
- **Direct image links.** Open linked image files in Firefox, bypass gallery lightboxes, and hide hover decorations. This is independent of thumbnail expansion.
- **Image URL rewrites.** Use regular expressions to recover originals from thumbnail URLs, including built-in rules for Wikimedia and Pixhost.
- **Firefox video controls.** Replace site players’ custom controls and restore the native context menu. Built-in rules cover Video.js and PeerTube’s mobile controls, MediaElement.js, Plyr, JW Player, and New York Post embeds.
- **Playback fixes.** Prefer a video’s nested source when the main URL points elsewhere, or use a separate Firefox player to keep the same clip playing while you seek.
- **Enhanced video controls.** Pick up where you left off, press Space or K to play or pause, use the arrows or J and L to seek, and use Up, Down, or M to adjust volume or mute. You can customise the seek and volume steps.
- **Global and per-site settings.** Turn Clean Media off for a site from the toolbar. Toggle built-in rules, copy them into editable custom rules, or back up and restore settings as JSON.

![Clean Media settings showing the built-in image rules](Screenshot.png)

## Get started

- Open Clean Media from the Firefox toolbar. The site switch turns the extension on or off for the current hostname and reloads the tab.
- Choose **Edit site settings** for the current site or use the gear icon for global rules. In the editor, use **Edit rules for** to switch scopes or **Add a site** to add another hostname. An exact hostname such as `example.org` covers that host alone. `*.example.org` covers it and its subdomains.
- Open a **Built-in rules** list to inspect the read-only rules that ship with the extension. Turn a rule on or off, or choose **Copy to custom rules** to make an editable copy. Built-in rules update with the extension, and copies retain the settings they had when you copied them.
- Choose **Save settings**, then refresh open pages to apply your changes. The editor validates CSS selectors and regular expressions before saving.

For images and videos, Clean Media checks exact-site rules first, then matching wildcards from most to least specific, then global rules. Custom rules come first within each scope. Use **Move up** to put a specific custom rule ahead of a broader one.

## Images

Clean Media expands a matching thumbnail if its surrounding link points to a loadable image. It clears competing responsive sources and scales large images to fit the page column. Gallery items wrap when they run out of room. For lazy-loaded thumbnails, expansion happens as you scroll near them.

Under **Image rules**, add a rule with a CSS selector such as `img[class*="thumbnail"]`. If the image is still stuck in a thumbnail-sized box, change **Wrapper sizing**.

| Mode | What it does |
| --- | --- |
| **Automatic** | Fits a simple wrapper and its caption to the image, up to the available column width. Stops at page layout containers and unrelated content. |
| **Match a wrapper** | Resizes the nearest ancestor matching **Wrapper selector**, such as `.wp-caption`. Uses Automatic when no ancestor matches. |
| **Off** | Replaces the image while keeping the site’s wrapper dimensions. |

The first matching image rule chooses the wrapper mode. The built-in WordPress attachment rule selects the nearest `.wp-caption` wrapper when there is one. WordPress captions and figure captions wrap under the expanded image.

### Open images directly

Direct image link rules let Firefox open the linked image file using its normal navigation. They can also remove hover effects such as zoom icons and dimming. Links to other pages keep their usual behavior.

Under **Open images directly**, choose **Add image link rule** and enter a CSS selector for the links. Use **Advanced hover effects** if you also want to remove visual effects. To keep a gallery’s lightbox and hover styling, turn off its entry under **Built-in image link rules** and save. Thumbnail expansion is controlled separately under **Image rules**.

The bundled FooGallery rule is one example. It removes the zoom icon and dimming from links that open the image file directly.

### URL replacements

Use a URL replacement when the original image address can be derived from the thumbnail address. A rule matches the full absolute HTTP(S) URL, including the query string and fragment. Enter the regular expression without surrounding slashes, choose flags separately, and use `$1` to insert a captured group.

- **Resize the surrounding wrapper** is on by default. Once the replacement loads, Clean Media applies the matching image rule’s wrapper setting or uses Automatic. Turn this off to keep the site’s wrapper dimensions while changing the image URL. If several replacements change the URL, the last one that changes it sets this option.
- **Skip images matching** excludes images from that replacement. The selector must match the image itself. Separate multiple selectors with commas, as in `.toolbar img, img.badge`. Other rules can still apply.

Global replacements run first, followed by matching site rules in configuration order. Site rules match the page or frame hostname, and the pattern can separately match the image host. Clean Media tries the enclosing link, then the image’s current source, `src`, and `data-src`. If a replacement fails to load, it tries normal linked-image expansion.

For example, use `^https://images\.example\.org/thumbs/(.+)\.jpg$` as the pattern and `https://images.example.org/originals/$1.jpg` as the replacement. A URL ending in `/thumbs/photo.jpg` becomes `/originals/photo.jpg`.

![Example of expanded images](Screenshot%202.png)

## Video

Under **Video settings**, choose **Add video rule** and enter a CSS selector for the player or the `video` element. The first matching rule controls each video.

| Setting | What it does |
| --- | --- |
| **Use Firefox video controls** | Replaces custom controls and restores Firefox’s right-click menu. Some players keep their own controls during startup, ads, or errors. |
| **Keep playing the same clip** | Tries to open the clip in a separate Firefox player so the site can’t switch videos during playback or seeking. |
| **Prefer child video source** | Tries a nested `<source>` first when the video element points elsewhere, such as when the main URL plays an ad. The main URL remains a fallback. The built-in catch-all rule enables this even on videos that keep their site controls. |
| **Enhanced video controls** | Adds keyboard shortcuts and remembers where you stopped. |

### Enhanced video controls

Enable **Enhanced video controls** in a site rule or a global rule. The built-in global rules leave it off. Shortcuts and playback memory apply to the **first video matched by the first qualifying rule**, in page order within each frame. Use `video` for the first video on the page, or a selector like `.main-player` for a particular player. Enhanced controls can run alongside Firefox’s native controls.

| Keys | Default action |
| --- | --- |
| Space or K | Play or pause |
| Left or Right | Seek back or forward 5 seconds |
| J or L | Seek back or forward 10 seconds |
| Up or Down | Change volume by 10 percentage points |
| M | Mute or unmute |

In **Advanced → Enhanced control settings**, change the jump times and volume step. Seek, volume, and mute actions briefly show feedback over the video. Use **Where to show shortcut feedback** to centre it on another element, such as the whole player. If an extension such as Vimium already uses J or L, you can seek with the arrow keys.

**How to remember playback positions** controls how Clean Media identifies a clip in the site’s local storage. Leave it blank to identify clips by the page and video addresses. Enter `q:v` if the page address contains an ID such as `?v=123`. If the parameter is missing, Clean Media falls back to the addresses. A plain name shares one position across videos on the same site that use that name. Settings backups cover the rule, while playback positions stay in Firefox.

<details>
<summary>Advanced video cleanup and published-file fallback</summary>

**Advanced** appears when **Use Firefox video controls** or **Enhanced video controls** is on. With Firefox controls enabled, **Hide these site controls** selects the custom controls to hide, such as `.player-buttons`. **Show Firefox controls before playback** switches as soon as the video has a source. **Leave site controls on when** accepts selectors for states such as `.loading` or a container with a separate playing ad. A rule that targets the video directly can inherit the surrounding player’s cleanup settings when both selectors are blank and early controls are off.

**Keep playing the same clip** tries the current source first. If that source can’t play independently, the optional published-file fields can find a matching video in the page’s metadata. Clean Media retries an interrupted handoff when playback is ready and leaves the original player available if neither source works.

For example, a player might contain `<div data-video-id="episode-abc123">` and publish the file as `https://media.example/abc123.mp4`.

| Field | Example |
| --- | --- |
| Which element contains the video ID? | `[data-video-id]` finds the element inside the player. |
| Which attribute should Clean Media read? | `data-video-id` reads `episode-abc123`. Leaving this blank reads the element’s `id`. |
| Pattern for the attribute’s value | `^episode-(.+)$` |
| Pattern for the published file URL | `^https://media\.example/([a-z0-9]+)\.mp4$` |

Both patterns capture `abc123` in their first group. Leave the published-file fields blank if the current source works.

</details>

## Built-in coverage

| Site or player | What Clean Media does |
| --- | --- |
| Blogger and Blogspot | Makes every `img` eligible for linked-image expansion on `blogspot.com` and its subdomains. Matches `img[src*="blogger.googleusercontent.com"]` on other sites. |
| Wikimedia | Rewrites thumbnails on `thumb.wikimedia.org` and `upload.wikimedia.org` to original files and drops the query and fragment. Works on Commons, on links to file description pages, and on Wikimedia images embedded elsewhere. Skips toolbar badges and notice icons. Expanded gallery images get their own rows while the remaining tiles are thumbnail-sized. |
| Pixhost | Rewrites `t2.pixhost.*/thumbs/…` to `https://img2.pixhost.cc/images/…`, including lazy-loaded images. |
| DotoriTV | Uses Firefox controls and adds shortcuts and playback memory to the first video on `dotoritv.com` and its subdomains, using the URL’s `v` parameter. |
| New York Post | Cleans up JW Player and Connatix on `nypost.com` and its subdomains. Clean Media can switch to a published MP4 when it matches the article clip and plays in Firefox. The site player stays available if the handoff fails. |
| Video.js, MediaElement.js, Plyr, and JW Player | Global rules restore Firefox controls. Mobile Video.js, MediaElement.js, and Plyr’s HTML5 mode switch once the video has a source. Desktop Video.js switches after playback starts. The mobile Video.js rule also hides PeerTube’s touch overlay so Firefox can handle taps. |

<details>
<summary>Built-in thumbnail selectors</summary>

These presets expand images whose surrounding link points to a loadable original. See the [bundled configuration](src/config.json) for the complete rules.

| Gallery or image markup | Selector |
| --- | --- |
| Thumbnail class | `img[class*="thumbnail"]` |
| WordPress attachment images | `img:is([class^="wp-image-"], [class*=" wp-image-"])`, with the nearest `.wp-caption` wrapper when present |
| WordPress Gallery block | `.wp-block-gallery .wp-block-image a img` |
| Legacy WordPress Gallery block | `.wp-block-gallery .blocks-gallery-item a img` |
| Classic WordPress gallery and Elementor Basic Gallery | `.gallery-item .gallery-icon a img` |
| FooGallery | `img.fg-image` |
| NextGEN Gallery | `.ngg-gallery-thumbnail a img` |
| WooCommerce classic product gallery | `.woocommerce-product-gallery__image a img` |
| PhotoSwipe | `a[data-pswp-width][data-pswp-height] img` |
| Fancybox | `a[data-fancybox] img` |

</details>

## Backups and JSON configuration

Open **Import, export, or reset settings** for these actions.

- **Export JSON** downloads saved custom rules, site toggles, and disabled built-in rule IDs. Save any edits you want in the backup before exporting.
- **Import JSON** validates the entire backup, replaces saved settings, and clears drafts. Export your current configuration first if you want to keep it.
- **Reset to defaults…** re-enables the built-in rules and clears custom rules, site toggles, and drafts after confirmation.

Managed settings can be exported. Edit the managed configuration file to change them. Clean Media migrates older saved configurations on load and older backups on import. It replaces recognised copies of old defaults with the current built-in rules, keeps custom edits, and accepts older string selectors and video settings saved at the global or site level. A built-in rule removed from older settings may need to be disabled again.

<details>
<summary>Example backup and field reference</summary>

```json
{
  "disabledDefaults": ["pixhost"],
  "global": {
    "images": [{ "selector": "img.preview", "wrapper": { "selector": ".caption" } }]
  },
  "sites": {
    "example.org": {
      "videos": [{
        "selector": ".main-player",
        "hideControls": ".player-buttons",
        "leaveSiteControlsOnWhen": ".loading, .advertisement",
        "enhancedVideoControls": { "saveKey": "q:v", "jlSeekSeconds": 15 }
      }],
      "rewrites": [{
        "pattern": "^https://images\\.example\\.org/thumbs/(.+)\\.jpg$",
        "replacement": "https://images.example.org/originals/$1.jpg",
        "flags": "i",
        "excludeSelector": ".toolbar img",
        "resizeWrapper": false
      }]
    },
    "*.example.net": { "enabled": false }
  }
}
```

- `disabledDefaults` stores stable IDs from `src/config.json`. An exact site’s `enabled` setting overrides broader wildcard toggles. [Built-in rule IDs](src/config.json)
- Image rules take `selector` and an optional `wrapper`. Use `"auto"`, `"off"`, or an object with a wrapper `selector`. The default is `"auto"`.
- `imageLinks` rules take a `selector` for links that should open image files directly. Optional `hoverStyles` selectors use `&` for the matched link. Use `hide` to remove an icon or overlay, `restoreBrightness` to clear filters and opacity, `clearShadow` to remove shadows, `clearBackdrop` to clear backgrounds and shadows, or `stopMotion` to stop animations and transitions on the selected layers.
- Replacements take `pattern` and `replacement`, with optional `flags`, `excludeSelector`, and `resizeWrapper` (default `true`).
- Video rules take `selector`. The defaults are `useNativeVideoControls: true`, `preferVideoSources: true`, `keepOriginalVideo: false`, and `showNativeControlsEarly: false`. Optional selectors are `hideControls` and `leaveSiteControlsOnWhen`.
- `enhancedVideoControls` accepts `true` for the defaults or an object with `saveKey`, `overlayParentSelector`, `arrowSeekSeconds`, `jlSeekSeconds`, and `volumeStep`. The default steps are `5` seconds, `10` seconds, and `0.1` respectively. Omit it or use `false` to keep enhanced controls off for that rule.
- `publishedFile` takes `clipIdSelector`, `clipIdAttribute` (default `id`), `clipIdPattern`, and `fileUrlPattern`.

</details>

## Test a local build

Run `web-ext run` from the repo root for desktop Firefox.

On Android, enable **USB debugging** in Developer options and **Remote debugging via USB** in Firefox. Connect the phone, approve the prompt, and use the ID from the first column of `adb devices`.

```bash
web-ext run --target firefox-android --adb-device DEVICE_ID --firefox-apk org.mozilla.firefox
```

Use `org.mozilla.fenix` for Nightly or `org.mozilla.firefox_beta` for Beta. For Wi-Fi setup and NixOS details, see the [wireless ADB guide](https://gist.github.com/JakeHPark/a908ba5f61a9a9fb28159b1297d52350).

## Contributing

Keep site- and plugin-specific hostnames, selectors, URL patterns, and layout options in the bundled configuration. Do not hardcode them in JavaScript, CSS, or UI markup. Implement reusable behavior in code and select it through configuration. Keep built-in rule IDs stable so updates preserve users’ enabled and disabled settings. [Bundled configuration](src/config.json)
