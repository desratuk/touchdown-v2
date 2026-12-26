# Touchdown user guide

Touchdown turns a phone or tablet into a set of controls for a desktop program. Build the layout on the computer, then use it from a browser. You can learn the entire workflow with one computer and two browser tabs.

![The completed Pilot panel in a browser with Gear, Flaps, Brakes and View controls](tablet.png)

## Start here

| I want to… | Open |
| --- | --- |
| Make my first interface from a blank canvas | [Build a landing panel](first-panel.md) |
| Add another page, make a portrait phone panel or adapt a racing preset | [Build a multi-screen setup](more-panels.md) |
| Test without a game, connect five tablets or send real keys | [Broadcast and test](broadcast.md) |
| Customise artwork, arrange layers, edit shortcuts or back up my work | [Editor reference](editor.md) |
| Fix a connection, missed key or layout problem | [Troubleshooting](broadcast.md#troubleshooting) |

## Open the app

- **Windows x64 build** — Extract the whole ZIP to a folder. Keep the files together and run **Touchdown.exe**.
- **Mac build** — Open **Touchdown.app** on a Mac matching the build's processor. Accessibility permission is needed for real keyboard output. You can start with Simulation.
- **Source checkout** — Follow the [installation commands](../README.md#try-it-locally) on the computer that runs your game. A GitHub source ZIP contains the project files. It needs the same setup as a checkout.

Development builds lack a distribution certificate and notarization. Only use a build from a source you trust. The phone needs a modern browser and access to the same private network. It needs no separate Touchdown installation.

## Try the finished example

1. Download [training-rig.json](training-rig.json). On GitHub, open the file and use **Download raw file**. If you already have the source, use the copy in the **docs** folder.
2. In the desktop editor, click **Import** at the bottom left and choose the JSON file. You should see **Training Rig** in the profile menu. Import adds a copy and keeps your existing profiles.
3. Select **Pilot → Landing** and click **Preview**. Click **Gear** twice. The lever should move up and back down. Click **Edit panel** to return.
4. Explore **Ground** and the separate **Comms** panel. To try both at once, follow [the two-tab exercise](broadcast.md#test-on-one-computer).

All shortcuts in the examples are practice assignments. Check them against your own game before enabling real keyboard output.

## Learn the three building blocks

A **profile** is everything you broadcast together, such as a particular aircraft or car. A **panel** is a layout for one screen. A **page** is a tab inside that layout. Each browser chooses its own panel and page.

For example, put **Landing** and **Ground** on the same panel if you switch between them. Put **Comms** on another panel if you want it visible throughout the flight. Keep both panels in the same profile so one broadcast serves them together.
