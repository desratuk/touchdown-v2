# Touchdown V2

Build a touchscreen button box for a flight simulator, racing game or desktop app. Run Touchdown on the computer with the game. Open a panel in each tablet or phone browser. No account, cloud service or mobile installation is needed.

This is a new implementation of [Touch Down](https://github.com/desratuk/touchdown). The original served hand-written HTML and accepted AutoIt strings. Here the desktop editor defines the permitted shortcuts. Tablets send control IDs to the host.

![Touchdown desktop editor showing the Flight Deck and the landing gear switch settings](docs/editor.png)

## Learn to build your own panels

Start with the [illustrated user guide](docs/README.md) or [download the practice workspace](docs/training-rig.json) and choose **Import** in Touchdown.

1. [Build a landing panel from scratch](docs/first-panel.md) with four working controls.
2. [Create a second page and a portrait panel](docs/more-panels.md), add artwork or adapt the racing preset for pit stops.
3. [Test on one computer and connect multiple tablets](docs/broadcast.md).

Keep the [editor reference](docs/editor.md) and [troubleshooting guide](docs/broadcast.md#troubleshooting) handy while you build.

## Try it locally

Use 64-bit Windows or macOS with Node.js 24 LTS and npm. Install dependencies on the machine that will run the app so npm selects its native keyboard library.

```sh
npm ci
npm start
```

1. Open **Flight** or **Racing**. Click **Preview** to operate switches locally without sending keys. Click **Edit panel** to return.
2. Select **Broadcast** and **Simulation**. Choose the network interface connected to your tablets. Start broadcasting. For a single computer test choose **This computer only** and open the copied link in a browser.
3. Select a panel and scan the QR code on a phone. Tap a control. You should see the assigned shortcut on the device and the last touch on the host.
4. Repeat with a different panel for each screen. Each browser tab navigates independently. The desktop device list can reassign one screen while the rest stay put. Open a tablet's panel chooser to find its device number.
5. Stop broadcasting. Check **Shortcuts** against the game's bindings, then start a new broadcast with the game selected. Scan the new code and put the game in front. Test a harmless command before starting a session.

**Use a trusted private network.** Each session has a fresh secret link. Anyone with it can see the entire selected profile and operate its controls. Traffic uses unencrypted HTTP and WebSockets. Do not forward the port or expose it on public Wi-Fi. Stop broadcasting to invalidate links and disconnect all clients.

## Build a dashboard

A profile is a setup for one game. Each panel has its own dimensions and one or more pages. The **Flight** example includes Flight Deck, Glareshield, Approach Phone, Radio Stack and Overhead. **Racing** includes Race Control and a portrait Button Box.

- Use **+** beside the profile, panel list or page tabs to create a new one. Select the dimensions below the canvas to edit panel size, background and name. Dimensions are design units. Each browser scales the panel to fit and offers zoom, pan and full screen where available.
- Drag a control onto the canvas, move it and resize with the corner handle. Arrow keys nudge by one pixel, Shift by eight. Toggle **Snap** for grid alignment. Use **Layers** to select overlapping items.
- Set the label, icon, accent and shortcut in **Properties**. Record a chord or pick keys on the virtual keyboard. **Shortcuts** searches the entire profile and flags unassigned and reused keys. Reuse can be deliberate.
- Drop PNG, JPEG or WebP images onto the panel, or add one to a control. Images are embedded. Individual uploads are limited to 5 MB and the workspace to 32 MiB.
- Changes save locally. **Export** saves the whole workspace as JSON. **Import** appends copies of the profiles. Review imported bindings before using them. Undo and redo are available while editing.

| Control | What a touch does |
| --- | --- |
| Button | Sends a short key press. |
| Hold | Keeps the key down until release. Useful for brakes or push-to-talk. |
| Toggle | Alternates on and off. Optionally use a different shortcut for off. |
| Rocker | Sends separate minus and plus commands and repeats while held. |
| Label or image | Adds text, section borders or artwork without sending input. |

## What to expect

- **Bindings are examples.** Touchdown does not configure your game. Switch lights reflect commands within one session, shared across devices viewing the same control. They cannot read the simulator, detect missed commands or track changes made elsewhere.
- **Keyboard output requires focus.** The host checks the foreground process before pressing keys and releases held keys on focus loss or disconnection. Like a physical keyboard, a held modifier can affect another simultaneous press. A silent network failure takes time to detect.
- **Windows** uses scan codes through SendInput. Run the game without elevation. Privilege differences, anti-cheat and games requiring raw hardware input may block synthetic keys. **macOS** needs Accessibility permission for Touchdown or Electron. Physical key positions follow the keyboard layout. Left and right modifiers are combined.
- If the QR link fails, confirm the selected IP address, private network firewall rules and whether guest Wi-Fi or a VPN isolates devices. Some mobile browsers require manual screen timeout adjustment over HTTP.

## Development

Run `npm test` for workspace, keyboard and multi-client tests. Run `npm run package` for a local build in `dist/` on the current platform. A local build has no distribution certificate or notarization. Native input compatibility still needs testing in each game.

For proposed features, see [which games to integrate first](research/game-integrations.md). The current release sends keyboard shortcuts and has no live game telemetry.

See the [flight sim research](research/flight.md), [racing research](research/racing.md) and [comparison of eight products](research/alternatives.md). The most useful next tests are a five-tablet cockpit over Wi-Fi, an older phone through a pit stop, and focus changes while holding a control.
