[User guide](README.md) · Game setup

# Connect a flight or racing simulator

Use a ready-made template to show live readings from your simulator and send controls back to it. Set up one game at a time, and test in a parked aircraft or a private practice session.

We tested the four connections with simulated data, local test servers and representative data frames. Tests with running simulators are still needed. Aircraft, cars and game updates can behave differently, so complete the checks below before you rely on a panel.

## Choose your setup

Run Touchdown on the same computer as the simulator. Phones and tablets connect to Touchdown through their browser.

| Game | Touchdown must run on | Extra software | Live readings | Controls |
| --- | --- | --- | --- | --- |
| [X-Plane 12.1.4 or newer](#x-plane) | Mac or Windows | None | Yes | Direct commands and shortcuts |
| [Microsoft Flight Simulator 2020 or 2024](#microsoft-flight-simulator) | Windows | None | Yes | Direct commands and shortcuts |
| [iRacing](#iracing) | Windows | None | Yes | Shortcuts only |
| [Other racing games through SimHub](#simhub) | Windows | SimHub 9.6 or newer and a plugin | Depends on the game | Shortcuts only |

There are two ways to control a game. Both are off until you choose them.

- A **shortcut** is a key combination. It works only when the game has the same combination assigned and its window is in front.
- A **direct command** goes straight to the flight simulator and needs no key assignment. The ten actions cover gear up and down, flaps up and down, autopilot, landing lights, parking brake, COM 1 swap, and selected heading up and down.

## Set up any template

### 1. Add it and try the demo

1. Click **Templates**, choose your game and click **Add as new profile**.
2. Click **Broadcast**, leave **Demo** selected and click **Start demo**. Open the panel on your device.
3. Try the controls and pages. The values are made up and nothing is sent to a game. Click **Stop broadcast** when finished.

### 2. Check live readings with controls off

1. Start the simulator and load a flight or get in the car.
2. Click **Broadcast** and select **Live**.
3. Set **Send keys to** to **No keyboard output**. For a flight simulator, leave **Send commands straight to…** unticked.
4. Check that the summary begins with **Display only**, then click **Start live broadcast**. Scan the new code.
5. Compare several readings with the game. Change something using your normal controls and check that the panel follows.

A dash (**—**) means no reading is available. It does not mean zero or off.

### 3. Turn on controls

1. For a flight simulator, stop the broadcast and start a new one with **Send commands straight to…** ticked. Keep **No keyboard output** selected. Test **Landing Lights** first.
2. To use shortcuts, assign the ones you want [from the tables below](#sample-shortcuts) in the game. Try each one on your physical keyboard.
3. Start another live broadcast and choose the running game under **Send keys to**. Check this selection carefully. Touchdown can remember your previous choice for that profile until you close the application.
4. Click the game window to bring it to the front, then tap one harmless control on a separate device. Check the result in the game before trying the next.

When you choose a game under **Send keys to**, direct commands also pause whenever its window is not in front. On a Mac, shortcuts need Accessibility permission. Touchdown asks for it when you start.

**You don't need every shortcut.** Delete controls you won't use, or assign just the ones you need. If a combination is already taken, choose another and record it in both the game and Touchdown.

## X-Plane

The **X-Plane 12** template includes **Flight Deck** for a tablet and **Approach Phone** for a portrait phone.

1. Use X-Plane 12.1.4 or newer. Touchdown uses its [built-in web connection](https://developer.x-plane.com/article/x-plane-web-api/), so there is no plugin to install.
2. In X-Plane's **Settings → Network**, make sure **Disable Incoming Traffic** is not selected.
3. Keep X-Plane's web connection on its standard port, 8086. If you have never changed it, there is nothing to do.
4. Load a flight, then follow [the setup steps](#set-up-any-template).
5. To add shortcuts, open **Settings → Keyboard** in X-Plane. The [X-Plane manual](https://www.x-plane.com/manuals/desktop/#configuringkeyboardshortcuts) explains this screen.

To check the connection, switch the landing lights in the cockpit and watch the panel follow. In a suitable aircraft in the air, move the gear using your normal control. **Extension** should change as the gear travels, and **Gear Down** should light only at the end.

Touchdown does not read fuel from X-Plane. Add-on aircraft may use their own systems and ignore standard readings or commands.

## Microsoft Flight Simulator

The **Microsoft Flight Simulator** template includes **Airliner Deck** for a landscape tablet and **Kneeboard** for a portrait tablet. The same template is for 2020 and 2024.

1. Run Touchdown and the simulator on the same Windows computer, under the same Windows user. Touchdown uses Microsoft's [SimConnect](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simconnect/simconnect-sdk/), and you don't need to install the developer kit.
2. Load a flight. Touchdown shows **Waiting for a flight** in menus and loading screens.
3. Follow [the setup steps](#set-up-any-template).
4. To add shortcuts, open the simulator's controls settings and select the keyboard. Search for the action, assign the combination and save the profile. Microsoft's [controls guide](https://flightsimulator.zendesk.com/hc/en-us/articles/360016018600-Peripheral-Control-Settings-Overview-and-FAQ) has more detail. In 2024, check that the keyboard profile applies to the aircraft you're flying.

To check the connection, switch the landing lights in the cockpit, then compare **COM 1 Active** and **COM 1 Standby** with the aircraft's radio. Tap **Swap** and check that both change.

Add-on aircraft may not support every reading or command. The simulator does not confirm that a command worked, so check the cockpit. Some template controls, such as cabin temperature or baggage, may have no matching action in your version or aircraft. Delete those.

## iRacing

The **iRacing** template includes **Race Engineer** for a tablet and **Pit Phone** for a portrait phone. Both switch to **Pit Stop** when you enter pit road and back when you leave.

1. Run Touchdown and iRacing on the same Windows computer. If you run one as administrator, Windows may block the connection between them.
2. Join a practice session and get in the car. Readings stay empty while you're out of it.
3. Follow [the setup steps](#set-up-any-template) to check the readings.
4. In iRacing's options, find the pit macros. Enter the text below and assign its shortcut. The template uses 11 of the [15 pit macros iRacing provides](https://support.iracing.com/support/solutions/articles/31000170165-pit-macros-chat-commands), so make a note of any you replace.

| Template control | Macro text | Shortcut |
| --- | --- | --- |
| Left Front | `#!lf$` | Ctrl + Alt + Num 7 |
| Right Front | `#!rf$` | Ctrl + Alt + Num 9 |
| Left Rear | `#!lr$` | Ctrl + Alt + Num 1 |
| Right Rear | `#!rr$` | Ctrl + Alt + Num 3 |
| All Tyres | `#t$` | Ctrl + Alt + Num 5 |
| No Tyres | `#cleartires$` | Ctrl + Alt + Num 0 |
| Fuel 5 L, minus | `#fuel -5l$` | Ctrl + Alt + - |
| Fuel 5 L, plus | `#fuel +5l$` | Ctrl + Alt + = |
| Windscreen | `#ws$` | Ctrl + Alt + W |
| Fast Repair | `#fr$` | Ctrl + Alt + R |
| Clear All | `#clear$` | Ctrl + Alt + C |

Copy the text exactly. The **$** sends the macro straight away. The **!** makes a tyre control switch its selection on or off. In the fuel macros, the letter after 5 is a lowercase L, for litres.

5. Assign the driving controls you want in iRacing's control options.

| Template control | Shortcut |
| --- | --- |
| Traction − / + | Ctrl + Alt + 1 / 2 |
| ABS − / + | Ctrl + Alt + 3 / 4 |
| Bias − / + | Ctrl + Alt + 5 / 6 |
| Push to Talk | Ctrl + Alt + T |
| Pit Limiter | Ctrl + Alt + L |

The **Black boxes** buttons use iRacing's [documented function keys](https://support.iracing.com/support/solutions/articles/31000167257-black-box-screen-information) for Relative (F3), Fuel (F4), Tyres (F5), Pit Setup (F7) and In Car (F8). If you changed these in iRacing, update them in Touchdown.

To check the connection, open iRacing's tyre black box with F5. Tap **Left Front** and check that the selection changes in both places. Change it back inside iRacing and check that the panel follows. Then compare **Fuel To Add** with the F4 black box.

### Things to watch for

- Tyre lights and **Fuel To Add** show your pending requests. **Fuel To Add** shows 0 when refuelling is not selected.
- Some cars only change tyres in pairs or as a full set. Some have no adjustable brake bias, traction control or ABS.
- The **Pit Limiter** light follows your taps. Check the car's own display.

## SimHub

Use this for a racing game that SimHub supports. It is optional, and you don't need it for iRacing.

The **SimHub Racing** template includes **GT Dash** for a landscape tablet and **Endurance Board** for a portrait tablet. Both open **Pit Road** when the game reports that you're in the pit lane.

1. Install [SimHub](https://www.simhubdash.com/) 9.6 or newer and check that it shows live data from your game.
2. Download **PropertyServer.dll** from the [SimHub Property Server releases](https://github.com/pre-martin/SimHubPropertyServer/releases). This separate plugin is maintained by pre-martin.
3. Close SimHub. Copy the file into SimHub's main installation folder.
4. Open SimHub and accept the prompt to activate the plugin. If there is no prompt, turn it on under **Settings → Plugins**. The [plugin's instructions](https://github.com/pre-martin/SimHubPropertyServer#readme) cover this step.
5. Leave the plugin on its standard port, 18082. Start your game, then follow [the setup steps](#set-up-any-template).

Under **Send keys to**, choose the racing game. SimHub only supplies the readings here.

To check the connection, compare speed, gear and lap with the game. Drive slowly through the pit lane and check that the page changes.

Each game supplies different readings, so some may stay empty. Fuel in litres appears only when SimHub's fuel unit is set to litres. Tyre selections and requested fuel are not available through this connection.

## What Touchdown can read

| Readings | X-Plane | Flight Simulator | iRacing | SimHub |
| --- | :---: | :---: | :---: | :---: |
| Altitude, airspeed, magnetic heading, vertical speed | Yes | Yes | — | — |
| Aircraft name, selected heading and engine 1 rpm | Yes | Yes | — | — |
| Nose or centre, left and right gear extension | Yes | Yes | — | — |
| Gear handle and extension, flaps, autopilot, parking brake | Yes | Yes | — | — |
| Landing and navigation lights, COM 1 active and standby | Yes | Yes | — | — |
| Speed, engine rpm, current gear, throttle, brake | — | — | Yes | Yes |
| Lap, race position, on pit road, brake bias | — | — | Yes | Yes |
| Fuel remaining, as a percentage and in litres | — | Yes | Yes | Yes |
| Requested tyres and fuel | — | — | Yes | — |

“Yes” means Touchdown asks for the reading. Your aircraft, car or game still has to supply it.

### Read an aircraft dashboard

Open **Engine & gear** on a flight template. The three lamps light at 99% extension. They show travel only and cannot verify a mechanical lock. In X-Plane, Touchdown uses leg positions to identify the left, right and nose gear. A side with multiple legs uses the average extension. The nose field can be unavailable on taildraggers or unusual layouts. Flight Simulator uses its centre gear reading for the nose lamp. Fixed-gear aircraft can have no gear data.

**HDG SEL** adjusts the selected autopilot heading. The compass shows the aircraft’s current magnetic heading, which can differ. **Engine RPM** uses the first engine and a starting scale of 0–3,200. Increase **Maximum** in Properties for faster engines.

To show different pages for different aircraft, match part of the aircraft name shown in **Broadcast**. X-Plane uses its aircraft name, with a description or ICAO code as a fallback. Flight Simulator uses its aircraft title. See [Aircraft-specific pages](cockpit.md#aircraft-specific-pages).

### Adjust the example warnings for your vehicle

- **Shift** starts at 7,000 rpm.
- **Low Fuel** starts at 12% in the racing templates and 15% in Flight Simulator.
- **Sink Rate** starts at a descent of 1,500 ft/min.
- **Over 60 km/h** is only an example pit limit.

Select the control and edit its **Visual rule**. These are reminders, not replacements for the simulator's own warnings.

## Sample shortcuts

Shortcuts are written for Windows. On a Mac, Alt is Option. **Num** means the numeric keypad, which is separate from the number row. Where a row has several keys, hold Ctrl + Alt with each one, in the order shown.

The names below are the labels on the panel. The game may use a different name for the action.

### Both flight templates

Gear, Flaps, Autopilot, HDG SEL, Landing Lights, Parking Brake and Swap use direct commands, so they need no shortcut.

| Control | Ctrl + Alt + |
| --- | --- |
| Nav Lights | N |
| Tune MHz − / + | [ / ] |
| Tune kHz − / + | , / . |
| Push to Talk | T |
| Number pad 0–9 | Num 0–9 |
| Clear / Point / Enter | Backspace / Num / (divide) / Num Enter |
| Ident / Direct To / Flight Plan / Map | I / D / P / M |

The number pad and navigation buttons only help if your aircraft has matching actions you can assign.

### X-Plane: Systems page

| Control | Ctrl + Alt + |
| --- | --- |
| Battery / Alternator / Avionics | B / A / V |
| Fuel Pump / Pitot Heat | F / H |
| Fuel L / Both / R | 1 / 2 / 3 |
| Magneto L / Both / R | 4 / 5 / 6 |
| Pitch Trim − / + | 7 / 8 |
| Rudder Trim − / + | 9 / 0 |
| Starter | S |
| Throttle − / + | F1 / F2 |
| Propeller − / + | Num − / Num + |
| Mixture − / + | F5 / F6 |
| Fuel Cutoff / Engine Fire | X / E |

### Microsoft Flight Simulator airliner deck

| Control | Ctrl + Alt + |
| --- | --- |
| Speed Select − / + | 1 / 2 |
| Altitude Select − / + | 3 / 4 |
| V/S Select − / + | 5 / 6 |
| Strobe / Beacon / Taxi | S / B / X |
| Start 1 / Start 2 | F1 / F2 |
| Cutoff 1 / Cutoff 2 | F11 / F12 |
| Seat Belts Off / Auto / On | F5 / F6 / F7 |
| Emergency Off / Arm / On | F8 / F9 / F10 |
| Cabin Temp − / + | 7 / 8 |
| Cabin Lights − / + | 9 / 0 |
| Pushback / Jetway / Ground Power | U / J / G |
| Baggage / Catering / Fuel Truck | L / C / F |

### SimHub Racing

Assign these in the racing game.

| Control | Ctrl + Alt + |
| --- | --- |
| Traction − / + | 1 / 2 |
| ABS − / + | 3 / 4 |
| Bias − / + | 5 / 6 |
| Map − / + | 7 / 8 |
| Push to Talk / Pit Limiter / Starter | T / L / S |
| Pit menu: Open | O |
| Pit menu: Up / Down | Num 8 / Num 2 |
| Pit menu: Less / More | Num 4 / Num 6 |
| Pit menu: Confirm | Num 5 |
| Ignition Off / Return To Garage | I / G |
| Wipers Off / Slow / Fast | Q / W / E |
| Lights Off / Side / Main | Z / X / C |

The programmable buttons 1–12 use **Ctrl + Shift + F1** through **Ctrl + Shift + F12**. You can assign a different action to each button.

### Know which lights to trust

Controls with a live reading follow the game. Other switches only remember the last tap in Touchdown, so moving the real switch can leave them wrong. This applies to Battery, Strobe and Pit Limiter, for example.

Throttle, Propeller and Mixture send small steps. They do not show the real lever position.

## Troubleshooting

| What you see | What to try |
| --- | --- |
| **X-Plane is not running on this computer** | Start X-Plane on the computer running Touchdown. Check that its web port has not been changed from 8086. |
| **X-Plane is blocking connections** | In X-Plane's Network settings, turn off **Disable Incoming Traffic**. |
| **X-Plane 12.1.4 or newer is needed** | Update X-Plane, then start the broadcast again. |
| **Waiting for a flight** | Leave the menu and finish loading the aircraft. |
| **Windows blocked the connection** or **Windows denied access** | Close both programs. Open them normally under the same Windows user, without **Run as administrator**. |
| iRacing is connected but shows dashes | Get in the car. If only one reading is missing, the car may not supply it. |
| **SimHub Property Server was not found** | Start SimHub and check that the plugin is on under **Settings → Plugins**. |
| **Another program is using port 18082** | Close the other program that uses that port, then restart SimHub. |
| **Connected to SimHub. Waiting for a game.** | Start driving, then check that SimHub itself shows live data. |
| **Keyboard output is off for this broadcast** | Stop, then choose the game under **Send keys to**. |
| **Simulator commands are not available**, or **Direct simulator actions are off** | Stop, then tick **Send commands straight to…** when you start again. |
| **The target app is not in front** | Click the game window. Use a separate device for the panel so Touchdown doesn't cover the game. |
| **No live data for…** | The control needs a current reading before it can act. Check the connection and whether your aircraft or car supplies it. |
| **The game did not confirm…** | Check the real switch before tapping again. The shortcut may not match, or the aircraft or car may have ignored it. |
| The tap registers, but nothing happens | Try the same shortcut on your physical keyboard. If that fails, fix the assignment in the game. |
| The keyboard works, but Touchdown does not | Check that you selected the game, not its launcher. If the game runs as administrator, reopen it normally. |
| A shortcut types a symbol or opens something else | Another program or your keyboard layout is using it. On many European keyboards, Ctrl + Alt acts as AltGr. Pick another combination and change it in both places. |

For QR code, Wi-Fi and device problems, see [Broadcast and test](broadcast.md#troubleshooting).

## Before you rely on it

- Test every control you kept, including both sides of each rocker and all three switch positions.
- Release each **Hold** button and check that the action stops in the game.
- Close the simulator while the panel is open. Live readings should change to dashes.
- Keep your normal controls within reach, and check the rules of your event or league before using extra controls or macros.
- Test again after you change aircraft or car, or update the game.

[Broadcast and test](broadcast.md) · [Editor reference](editor.md) · [Back to the user guide](README.md)
