# Clean Media

Expand gallery thumbnails to full size and clean up bloated video controls.

Clean Media is a Firefox extension for replacing linked thumbnails with the original image and using Firefox’s native video controls. You can customize its rules globally or per site, and disable it for any site from the toolbar.

## Install and run

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Choose **Load Temporary Add-on** and select [`src/manifest.json`](src/manifest.json).
3. Open Clean Media from the toolbar or Firefox’s Extensions menu. Pin it if you want it in the toolbar.

A temporary installation lasts until Firefox restarts. Choose **Reload** in `about:debugging` after changing the source, then refresh the page you’re testing. Permanent installation in standard Firefox requires a Mozilla-signed package. [Firefox temporary installation guide](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)

## Settings and backups

- Use the popup to enable or disable Clean Media on the current hostname. Changing the toggle reloads the current tab.
- Choose **Edit site settings** for the current hostname or use the gear icon for global settings. The settings page also lets you add and edit other hostnames. CSS selectors and regular expressions are validated before saving. Refresh open pages after saving.
- Open **Import or export settings** to download a plaintext JSON backup of all saved global and site rules, including site toggles. **Import JSON** validates the entire file before replacing the saved configuration. Export first if you want to keep a backup, and save any drafts you want included. Managed settings can be exported and are edited through their source file.

## What Clean Media changes

**Images.** For matching thumbnails, Clean Media checks the enclosing link and replaces the image source if that target loads as an image. It also clears competing responsive sources and lets large images scale to fit the page column. Gallery items wrap when there is too little room to sit side by side.

**URL replacements.** Rules operate on the full absolute HTTP(S) URL, including any query string or fragment. Clean Media tries the enclosing link first, then the image’s current source, `src`, and lazy-loading `data-src`. Replacements can use JavaScript regex capture groups such as `$1`. Enter the pattern without surrounding slashes and choose flags separately. Global rules run first, followed by matching site rules in configuration order. A site key refers to the page or frame hostname. The pattern can separately match the image host. If the rewritten image fails to load, Clean Media tries the normal linked-image rule.

**Videos.** A video selector can match a whole player or the `video` element itself. For a wrapper, Clean Media hides surrounding controls and keeps sizing elements in place. For JW Player and Connatix, the site’s Play button stays available until the main video starts. Clean Media then hides the custom control layer while keeping the media layer intact. Site controls return during ads, unloading, or an error. [JW Player loading behavior](https://docs.jwplayer.com/platform/docs/player-ux)

## Built-in integrations

| Site or media host | Default behavior |
| --- | --- |
| **Blogger and Blogspot** | All `img` elements are eligible for linked-image expansion on `blogspot.com` and its subdomains. Clean Media also matches `img[src*="blogger.googleusercontent.com"]` on any site. |
| **Wikimedia** | Rewrites `upload.wikimedia.org` thumbnail URLs to the original file and drops the query string and fragment. This also works for images embedded on other sites and links that point to a description page. [Wikimedia upload URL layout](https://www.mediawiki.org/wiki/Requests_for_comment/Media_file_request_counts) |
| **Pixhost** | Rewrites `t2.pixhost.*/thumbs/…` to `https://img2.pixhost.cc/images/…` and preserves the rest of the URL. Also covers lazy-loaded images using `data-src`. |
| **New York Post** | Cleans up JW Player and Connatix controls on `nypost.com` and its subdomains. If the article publishes a playable MP4 matching the embedded clip, Clean Media uses a single native player after the main video starts so seeking stays on the article clip. If the MP4 fails to load, the site player remains available. |

The global video selectors also cover Video.js and JW Player embeds. The global image defaults match classes containing `thumbnail` and the gallery markup below. Selector-based expansion still requires a link to a loadable image.

| Gallery | Default image selector |
| --- | --- |
| FooGallery | `img.fg-image` |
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
    "rewrites": []
  },
  "sites": {
    "example.org": {
      "images": ["img.preview"],
      "videos": [".player-root"],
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
    }
  }
}
```

### Managed configuration

To configure Clean Media externally on Linux, create `~/.mozilla/managed-storage/clean-media@jakehpark.json` with this structure. Replace `data.config` with your configuration or the contents of an exported backup.

```json
{
  "name": "clean-media@jakehpark",
  "description": "Clean Media configuration",
  "type": "storage",
  "data": {
    "config": {
      "global": {
        "images": ["img[class*=\"thumbnail\"]"],
        "videos": [".video-js"],
        "rewrites": []
      },
      "sites": {}
    }
  }
}
```

Managed configuration takes precedence over locally saved settings. Restart Firefox after editing the file. Administrators can also use Firefox’s `3rdparty.Extensions` policy with the same extension ID and a `config` key. [Firefox managed storage documentation](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/managed)

## Development

With [`web-ext`](https://extensionworkshop.com/documentation/develop/getting-started-with-web-ext/) installed, run these commands from the repository root:

```sh
web-ext lint
web-ext run
web-ext build
```

[`web-ext-config.cjs`](web-ext-config.cjs) points `web-ext` at `src/` and writes the unsigned ZIP to `web-ext-artifacts/`. The background script and shared config code handle validation and storage. The `src/content/` scripts handle image promotion and video cleanup. The toolbar and settings pages live in `src/ui/`. Packaged icons live in `src/icons/`, with the editable source in [`assets/clean-media.svg`](assets/clean-media.svg).

Clean Media stores settings in Firefox or reads the local managed file. It includes no telemetry. Its network requests are for linked or rewritten media and for checking eligible image targets.
