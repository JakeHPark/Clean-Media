# Clean Media

Expand gallery thumbnails to full size and clean up bloated video controls. Also comes with enhanced video controls, including remembering position, seeking with `j` and `l`, and pausing with the space bar.

Clean Media is a Firefox extension for replacing linked thumbnails with the original image and using Firefox’s native video controls. You can customise its rules globally or per site, and disable it for any site from the toolbar.

## Settings and backups

- Use the popup to enable or disable Clean Media on the current hostname. Changing the toggle reloads the current tab.
- Choose **Edit site settings** for the current hostname or use the gear icon for global settings. The settings page also lets you add and edit other hostnames. CSS selectors and regular expressions are validated before saving. Refresh open pages after saving.
- Open **Import or export settings** to download a plaintext JSON backup of all saved global and site rules, including site toggles. **Import JSON** validates the entire file before replacing the saved configuration. Export first if you want to keep a backup, and save any drafts you want included. Managed settings can be exported and are edited through their source file.

![Screenshot](https://raw.githubusercontent.com/JakeHPark/Clean-Media/refs/heads/main/Screenshot.png)

## What Clean Media changes

**Images.** For matching thumbnails, Clean Media checks the enclosing link and replaces the image source if that target loads as an image. It also clears competing responsive sources and lets large images scale to fit the page column. Gallery items wrap when there is too little room to sit side by side.

**URL replacements.** Rules operate on the full absolute HTTP(S) URL, including any query string or fragment. Clean Media tries the enclosing link first, then the image’s current source, `src`, and lazy-loading `data-src`. Replacements can use JavaScript regex capture groups such as `$1`. Enter the pattern without surrounding slashes and choose flags separately. Global rules run first, followed by matching site rules in configuration order. A site key refers to the page or frame hostname. The pattern can separately match the image host. If the rewritten image fails to load, Clean Media tries the normal linked-image rule.

**Videos.** A video selector can match a whole player or the `video` element itself. For a wrapper, Clean Media hides surrounding controls and keeps sizing elements in place. For JW Player and Connatix, the site’s Play button stays available until the main video starts. Clean Media then hides the custom control layer while keeping the media layer intact. Site controls return during ads, unloading, or an error. Try it out on [New York Post](https://nypost.com/2026/12/22/us-news/trump-greets-new-israeli-pm-eisenkot-with-36-second-handshake-but-wont-budge-on-military-aid/)!

**Prefer child video sources.** This separate setting is on globally by default and applies to every `<video>` on enabled pages. When the video’s own `src` differs from the first compatible child `<source>`, Clean Media lets Firefox try the child sources in order and keeps the video’s original URL as a final fallback. Application-managed blob and object sources keep their existing selection. Use **Prefer child video sources** in global or site settings to turn this off, or choose **Inherit** for a site to use the broader setting.

## Enhanced video controls

Enhanced controls apply to the **first video that matches your selector**, in page order. Enter `video` for the first video on the page, or use a selector like `.main-player video` to target a particular player. For embedded frames, the rule applies separately inside each frame. You can use these shortcuts alongside Firefox’s native controls.

| Shortcut | What it does |
| --- | --- |
| Space or K | Play or pause |
| Left and right arrows | Jump back or forward 5 seconds |
| J and L | Jump back or forward 10 seconds |
| Up and down arrows | Raise or lower volume by 10 percentage points |
| M | Mute or unmute |

**Shortcut steps and playback memory** lets you change the jump times and volume step. Seek, volume, and mute shortcuts briefly show feedback over the video. Use **Where to show shortcut feedback** to center the message over another element, such as the whole player.

Clean Media remembers where you stopped using the site’s local storage in Firefox. By default, it uses the page and video addresses to tell clips apart. If the page address uses a video ID, such as `?v=123`, enter `q:v` under **How to remember playback positions** to remember each ID separately. If the parameter is missing, Clean Media uses the page and video addresses. A plain name shares one saved position across videos on that site configured with that name. Playback positions stay in Firefox and are separate from settings backups.

Enhanced controls are off globally by default. Choose **On**, **Off**, or **Inherit** from the site settings. **Inherit** uses the closest matching wildcard setting, then the global setting.

## Built-in integrations

| Site or media host | Default behavior |
| --- | --- |
| **Blogger and Blogspot** | All `img` elements are eligible for linked-image expansion on `blogspot.com` and its subdomains. Clean Media also matches `img[src*="blogger.googleusercontent.com"]` on any site. |
| **Wikimedia** | Rewrites `upload.wikimedia.org` thumbnail URLs to the original file and drops the query string and fragment. This also works for images embedded on other sites and links that point to a description page. |
| **Pixhost** | Rewrites `t2.pixhost.*/thumbs/…` to `https://img2.pixhost.cc/images/…` and preserves the rest of the URL. Also covers lazy-loaded images using `data-src`. |
| **DotoriTV** | Adds enhanced controls to the first `video` on `dotoritv.com` and its subdomains. Playback resumes by video ID from the `v` parameter in the page address. |
| **New York Post** | Cleans up JW Player and Connatix controls on `nypost.com` and its subdomains. If the article publishes a playable MP4 matching the embedded clip, Clean Media uses a single native player after the main video starts so seeking stays on the article clip. If the MP4 fails to load, the site player remains available. |

The global video selectors also cover Video.js and JW Player embeds. The global image defaults match classes containing `thumbnail` and the gallery markup below. Selector-based expansion still requires a link to a loadable image.

| Gallery or image markup | Default image selector |
| --- | --- |
| FooGallery | `img.fg-image` |
| WordPress attachment images | `img:is([class^="wp-image-"], [class*=" wp-image-"])` |
| WordPress Gallery block | `.wp-block-gallery .wp-block-image a img` |
| Legacy WordPress Gallery block | `.wp-block-gallery .blocks-gallery-item a img` |
| Classic WordPress gallery and Elementor Basic Gallery | `.gallery-item .gallery-icon a img` |
| NextGEN Gallery | `.ngg-gallery-thumbnail a img` |
| WooCommerce classic product gallery | `.woocommerce-product-gallery__image a img` |
| PhotoSwipe | `a[data-pswp-width][data-pswp-height] img` |
| Fancybox | `a[data-fancybox] img` |

## Configuration format

The [bundled defaults](src/config.json) apply when there is no saved or managed configuration. Site rules add to global rules. Use a hostname such as `example.org` or a wildcard such as `*.example.org` for subdomains. An exact site’s enable/disable toggle takes precedence over a matching wildcard toggle.

The import and export format is the same as the bundled config. For example:

```json
{
  "global": {
    "images": ["img[class*=\"thumbnail\"]", "img.fg-image"],
    "videos": [".video-js", ".jwplayer"],
    "preferVideoSources": true,
    "rewrites": []
  },
  "sites": {
    "example.org": {
      "images": ["img.preview"],
      "videos": [".player-root"],
      "enhancedVideoControls": {
        "videoSelector": ".player-root video",
        "saveKey": "q:v"
      },
      "rewrites": [
        {
          "pattern": "^https://images\\.example\\.org/thumbs/(.+)\\.jpg$",
          "replacement": "https://images.example.org/originals/$1.jpg",
          "flags": "i"
        }
      ]
    },
    "*.example.net": {
      "enabled": false
    },
    "player.example.org": {
      "preferVideoSources": false
    }
  }
}
```

Configurations that omit `global.preferVideoSources` use the default value of `true`. To inherit this setting for a site, omit its `preferVideoSources` key. An exact site override wins over a wildcard, and the most specific matching wildcard wins over broader ones.

`enhancedVideoControls` takes a settings object to turn it on, or `false` to turn it off. Omit it from a site to inherit the broader setting. An object replaces the broader enhanced controls settings for that site. Only `videoSelector` is required. The optional fields are `overlayParentSelector`, `saveKey`, `arrowSeekSeconds` (default `5`), `jlSeekSeconds` (default `10`), and `volumeStep` (default `0.1`, or 10 percentage points).
