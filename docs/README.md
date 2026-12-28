# Touchdown user guide

Build a cockpit or racing dashboard on your computer, then use it from a phone or tablet. All the exercises work with the desktop app and a browser. You can try them before installing a game or connecting a second device.

![The finished Pilot panel in a browser with Gear, Flaps, Brakes and View controls](tablet.png)

## Start here

| I want to… | Open |
| --- | --- |
| Make my first interface from a blank canvas | [Build a landing panel](first-panel.md) |
| Add another page, create a portrait layout or adapt a racing preset | [Build a multi-screen setup](more-panels.md) |
| Test with two tabs, connect five devices or send real keys | [Broadcast and test](broadcast.md) |
| Make a gear display, a low-fuel warning or an automatic pit page | [Build a live dashboard](cockpit.md) |
| Connect X-Plane, Microsoft Flight Simulator, iRacing or SimHub | [Game setup and sample bindings](games.md) |
| Use artwork, arrange layers, save reusable parts or share my work | [Editor reference](editor.md) |
| Fix a connection, missed key or layout problem | [Troubleshooting](broadcast.md#troubleshooting) |

## Open the app

- **Windows x64 build** — Extract the entire ZIP to a folder. Keep the files together and run **Touchdown.exe**.
- **Mac build** — Open **Touchdown.app** on a Mac matching the build's processor. You can use **Demo** before granting Accessibility permission for real keyboard output.
- **Source checkout** — Follow the [installation commands](../README.md#try-it-locally) on the computer that runs your game. A GitHub source ZIP needs the same setup as a checkout.

Development builds lack a distribution certificate and notarization. Only use a build from a source you trust. Each phone or tablet needs a modern browser on the same private network. Click **?** in the desktop toolbar to open this guide offline.

## Learn the three building blocks

A **profile** is everything you broadcast together, such as a particular aircraft or car. A **panel** is a layout for one screen. A **page** is a tab inside that layout. Each browser chooses its own panel and page.

For example, put **Landing** and **Ground** on the same panel if you switch between them. Put **Comms** on another panel if you want it visible throughout the flight. Keep both panels in the same profile so one broadcast serves them together.

## Try the finished example

1. Download [training-rig.json](training-rig.json). On GitHub, open the file and use **Download raw file**. In a source checkout you'll find it in the **docs** folder.
2. In the desktop editor, click **Import** at the bottom left, choose the file and click **Add as new profile**. You should now see **Training Rig** in the profile menu. Your existing profiles stay in place.
3. Select **Pilot → Landing** and click **Preview**. Click **Gear** twice. The lever should move up and back down. Click **Edit panel** to return.
4. Explore **Ground** and the separate **Comms** panel. To try both at once, follow [the two-tab exercise](broadcast.md#test-on-one-computer).

Prefer racing? Download the [two-page race exercise](race-workshop.json) and import it the same way. Open **Driver → Race** and follow the [fuel warning and pit stop walkthrough](cockpit.md#build-a-race-dash-from-scratch).

## Start with a simulator

Click **Templates** to see six finished setups. **Flight** and **Racing** use keyboard shortcuts alone. The other four can also show simulator data. Pick a profile, check its panels in the gallery, and click **Add as new profile** to make an editable copy. If you already have an older workspace, this is how to get the latest templates.

![The template gallery with six choices and a preview of the X-Plane Flight Deck](gallery.png)

Use **Preview** to test on the computer or **Broadcast → Demo** to test on other devices. Both use example data and send nothing to your game. Before enabling real output, [check the controls against your game](games.md).
