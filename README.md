# Night Display

A calm fullscreen night clock for Discord calls, late-night study sessions, and sleepy screen sharing.

Night Display shows a large glowing clock over a cozy blue lofi-style room scene, with an away message, friend time zones, dimming controls, and generated ambient sleep sounds. It is designed to be readable in the dark without feeling harsh on the eyes.

The big clock uses the visitor's browser/device timezone. The small friend clocks are separate and can be customized without changing the main local clock.

Current test update: README edits from the local workspace show up on GitHub after commit and push.

## Features

- Large elegant clock with optional seconds
- Local region and GMT offset under the main clock
- Cozy animated blue night-room background
- Away status message for friends on call
- Customizable friend clocks with add/remove timezone slots
- Rotating weather forecast for local time plus selected clock cities
- Eco mode, enabled by default, to reduce animation, canvas, and blur workload
- Brightness dimmer for dark rooms
- Screen share fullscreen mode
- Theme swatches
- Built-in still and live background library
- Custom photo, GIF, or video background
- Optional date display
- Generated ambient sounds: Waves, Rain, Hush, and Dream pad
- Settings saved in the browser
- No install step or external assets required

## How to Use

Open `index.html` in a browser.

Click the small settings gear in the bottom-left corner to open the controls. It sits away from Netlify's bottom-right badge. The controls stay open while you edit; click the gear again, click outside, or press Escape to close them. Moving the mouse does not reopen them.

A "What's new" notice introduces the latest update on first launch. Dismissing it is saved in that browser, so it does not appear again for the same release. Use the info button in settings to reopen it. If browser storage is blocked or cleared, the notice can appear again.

For Discord, open settings and click the fullscreen button. Entering or leaving fullscreen closes the controls automatically.

Browsers require a click before audio can start, so press the play button once after opening the page.

Use the fullscreen button before sharing to hide browser bezels and app controls as much as the browser allows. Browser security requires this to happen from a click, so the page cannot force fullscreen automatically on load.

Use the `bg` button to choose a local image, GIF, or video background. The file is stored in that browser only and can be removed with `reset`.

Use the background dropdown to choose from the built-in library: the original lofi room, still scenes, and live animated scenes. If you upload your own background, it appears as `My upload` in that same library.

Leave `eco` enabled for the coolest, lowest-memory version of the display. Turning it off brings back richer motion. Very large uploaded MP4/GIF backgrounds can still use more memory because the browser has to decode that media.

Use the timezone row to choose fixed GMT offsets from GMT-12 to GMT+14, including half-hour and quarter-hour offsets. Hover, focus, or tap the info icon beside each choice for example countries and cities currently using that offset. GMT+8 includes Malaysia and Singapore. Examples reflect daylight saving, but a selected GMT offset stays fixed year-round. Saved city clocks keep their current time when first converted. The `+` button adds another clock, and each `-` button removes one.

The weather card starts with local weather from the browser timezone, then rotates through a representative city for each selected GMT offset. Saved clocks retain their previous weather city; new GMT+8 clocks prefer Kuala Lumpur. The city name is shown on the weather card. Offsets without a matching city in the library show no forecast instead of unrelated weather. Weather is loaded in the browser from Open-Meteo, so it needs an internet connection.

## Running Locally

You can open the file directly, or serve it locally:

```bash
python3 -m http.server 4173
```

Then open:

```text
http://localhost:4173
```

## Publishing

This is a static site, so pushing `index.html` to GitHub makes the source available, but visitors need a hosted URL to use it easily. Netlify can publish straight from the GitHub repo; after you push changes, trigger a new deploy or let Netlify auto-deploy from the connected branch.

The status message, toggles, chosen timezones, chosen library background, and custom background stay in each visitor's own browser storage. Weather requests go directly from the visitor's browser to Open-Meteo for the selected city coordinates; the app does not send those choices to GitHub, Netlify, or a shared app server.

## Tests

Run the timezone regression tests with Node.js:

```bash
node --test tests/timezones.test.cjs
```

## Customizing

The app is currently a single `index.html` file. You can edit:

- The away message from the on-screen input
- The default friend clocks in the `defaultWorldClocks` array
- The available timezone choices in the `timezoneLibrary` array
- The theme colors in the CSS theme classes
- The ambient sound options in the audio engine

## Notes

The background is inspired by cozy lofi room and focus-session apps, but all visuals are built with HTML, CSS, and Canvas.

Audio is synthesized live in the browser. No music files are included.
