# Touchdown V2

Design a cockpit or racing dashboard on your computer. Open a different panel on each phone or tablet, tap a control to send a shortcut, and see instruments respond to simulator data. Touchdown runs locally. Your devices need a browser and a shared private network.

![Touchdown editor showing an X-Plane cockpit with the landing gear actions and live reading selected](docs/gear.png)

## Try it locally

Use 64-bit Windows or macOS with Node.js 24 LTS and npm. Run these commands inside a checkout on the computer that will run Touchdown. This installs the native library for that computer.

```sh
npm ci
npm start
```

1. Choose **Templates → X-Plane 12 → Add as new profile** or use the copy already in a new workspace. Click **Preview** and try the gear lever and heading knob. Click **Edit panel** to return.
2. Open **Broadcast → Demo**. For a test on one computer choose **This computer only**. Click **Start demo**, copy the link and open it in a browser. Demo uses example data and sends nothing to your game.
3. Choose another panel in the broadcast window and copy its link into a second tab. Both panels are active. Try changing the gear on the flight deck while watching the phone panel.
4. For real devices, stop the demo and start one on the computer's private network address. Scan each panel's QR code on the intended screen. Name and identify connected devices from the desktop. Use **Reopen a device's last panel** with the next session's link to restore its panel and page.
5. Before using **Live**, follow the [game setup guide](docs/games.md). Start with display only, compare the readings against the simulator, then enable the controls you need. For a keyboard-only profile, verify your shortcuts and choose the running target application.

## Build your own layout

Drag controls, gauges, readouts and indicators onto the canvas. Use a background image with invisible touch zones, import a font, and arrange controls in groups. Save a radio or instrument cluster as a reusable part. Preview tablet and phone sizes before broadcasting, then export a panel, profile or entire workspace as a file.

![Race Engineer showing the driving instruments, warning lights, driver aids and timer on a tablet](docs/racing-tablet.png)

**Read the [illustrated guide](docs/README.md)** or click **?** in the app to open it offline. The tutorials work without a simulator.

- [Build a landing panel from scratch](docs/first-panel.md) or import the [finished practice workspace](docs/training-rig.json).
- [Add a portrait radio stack, artwork and extra pages](docs/more-panels.md).
- [Make a fuel warning flash and open the pit page automatically](docs/cockpit.md) or import the [finished race dash](docs/race-workshop.json).
- [Set up five screens](docs/broadcast.md#try-five-screens) and [troubleshoot a connection](docs/broadcast.md#troubleshooting).
- [Look up all 14 components, shortcuts, rules and sharing options](docs/editor.md).

## Game connections

| Profile data source | Desktop | What it can do |
| --- | --- | --- |
| X-Plane 12.1.4+ | Windows or macOS | Flight instruments, radio, gear and engine data, plus ten direct commands |
| Microsoft Flight Simulator 2020 or 2024 | Windows | Flight instruments, radio, gear, fuel and engine data, plus ten direct commands through SimConnect |
| iRacing | Windows | Car and race data, fuel requests, tyre selections and automatic pit pages |
| SimHub | Windows | Racing data through the optional third-party Property Server plugin |
| Keyboard only | Windows or macOS | Send shortcuts to the selected foreground application |

Every profile can use keyboard shortcuts. The six built-in templates include **Flight** and **Racing** for keyboard-only setups. Existing workspaces keep their designs. Use **Templates** to add the new examples.

**Development build.** The connectors have automated tests using simulated data, protocol fixtures and local test servers. Real simulator sessions and physical multi-tablet rigs still need testing. Available readings vary by vehicle. A dash means a reading is unavailable. Check the [example assignments](docs/games.md#sample-shortcuts) before relying on them. Touchdown does not change your game's bindings.

## Network and input

- Use a trusted private network. Broadcasts use HTTP and WebSockets on TCP port 41789. Anyone with the current secret link can view the selected profile and use its enabled controls. Traffic is unencrypted. Keep the port off the internet. Stopping a broadcast invalidates its links.
- Keyboard output requires the target window in front. Touchdown releases held keys on focus loss or disconnect. A silent network failure can take time to detect. Simultaneous presses share keyboard modifiers.
- On Windows, games running with higher privileges, anti-cheat or hardware-specific input can block synthetic keys. macOS needs Accessibility permission for keyboard output. Direct simulator commands are a separate opt-in.
- Development builds lack distribution signing and notarization. Only open builds and layouts you trust.

## Development

| Command | Result |
| --- | --- |
| `npm test` | Validate workspace files, controls, telemetry, templates and multi-client behaviour |
| `npm run test:desktop` | Exercise the editor and five browser sessions in Electron using isolated test data and loopback networking |
| `npm run guide` | Build a self-contained illustrated guide in `dist/Touchdown-User-Guide.html` |
| `npm run package` | Create a desktop build for the current platform in `dist/` |

Touchdown V2 succeeds [Touch Down](https://github.com/desratuk/touchdown). In the original, users wrote HTML and sent AutoIt strings. In V2, the desktop defines the allowed actions and the browser sends control IDs. For the design background, see the [flight simulator](research/flight.md), [sim racing](research/racing.md), [product comparison](research/alternatives.md) and [game integration](research/game-integrations.md) research.
