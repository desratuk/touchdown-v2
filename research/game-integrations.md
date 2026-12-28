# Which games should Touchdown support next?

**Update for 0.2.0, 28 December 2026.** Touchdown now includes X-Plane, Microsoft Flight Simulator, iRacing and optional SimHub connections. Testing so far uses fixtures and local simulations. See the [current game setup guide](../docs/games.md) for capabilities, requirements and limitations.

**Original recommendation for the PC app, 26 December 2026.** Start with Microsoft Flight Simulator 2024 for flight and iRacing for racing. If the first prototype has to run on the Mac, use X-Plane 12.1.4 or newer. These are product recommendations based on published documentation and player reports.

## The problem worth solving

In the original keyboard-only build a Touchdown switch remembers the last tap on that particular control. Two tablets viewing that same control see the same light. But a joystick, a cockpit click, or the game itself can change the switch without telling Touchdown. A [Microsoft Flight Simulator cockpit builder](https://forums.flightsimulator.com/t/simplest-way-to-get-the-current-state-of-a-control/325410) described exactly this problem. A [racer asked for a touchscreen pit controller](https://www.simhubdash.com/community-2/dashboard-templates/is-there-any-pit-commands-similar-to-sim-racing-apps/) to select tyres and fuel.

**Telemetry** is data the game sends out. A **command** asks the game to do something. A game can provide either or both. For example, a pit button can send a shortcut, the game can report that four tyres are selected, and the crew can perform the service later. Those are three different events.

The proposed editor would give a control two plain-language settings. **When tapped** might say “Request gear down”. **Show** might say “Gear extension”. A user could bind several controls in different panels to that same reading. The desktop would read it once and update all relevant screens. Keyboard-only controls would continue to work.

## Two useful first panels

### Microsoft Flight Simulator 2024 — landing and autopilot

Start with one stock aircraft with retractable landing gear. Put a gear lever and individual gear indicators on the pilot's screen, and an autopilot light on the glareshield. The game exposes [handle and extension readings](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simvars/aircraft-simvars/aircraft-brake-and-landing-gear-variables/), an [autopilot master flag](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simvars/aircraft-simvars/aircraft-autopilot-and-assistant-variables/) and [specific gear commands](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/key-events/aircraft-general-systems-events/).

- **Test the difference.** Move the handle with a physical controller. Both tablets should follow the simulator without a tap in Touchdown. Show partial extension while the gear travels. Only show a lock indication if the aircraft supplies one. A lever position alone cannot establish it.
- **Check external changes.** Disengage autopilot in the cockpit. Every copy of the autopilot indicator should go out. Disconnect the simulator and each should become unavailable, visibly distinct from off.
- **Coverage.** Use [SimConnect](https://docs.flightsimulator.com/msfs2024/retail/programming-apis/simconnect/simconnect-sdk/) on the Windows host. [MSFS 2020](https://docs.flightsimulator.com/html/Programming_Tools/SimVars/Aircraft_SimVars/Aircraft_Brake_Landing_Gear_Variables.htm) has related fields. Verify the older title and individual add-on aircraft before advertising compatibility.

### iRacing — pit service

Give a driver a dedicated pit screen while another device stays on radio and car controls. Start with **all tyres**, **no tyres**, **fuel to add** and **windscreen**. The existing [keyboard and in-game macro workflow](../docs/more-panels.md#example-for-iracing) is useful immediately. iRacing documents [binding the macros](https://support.iracing.com/support/solutions/articles/31000170165-pit-macros-chat-commands) and [checking fuel and tyre selections in its black boxes](https://support.iracing.com/support/solutions/articles/31000167257-black-box-screen-information).

- **New capability.** Read the service selections and requested fuel amount. Show fuel remaining separately. A [community catalogue of SDK fields](https://github.com/mpapenbr/goirsdk/blob/v0.6.0/variables.md) documents PitSvFlags, PitSvFuel and FuelLevel. A [published copy of the SDK header](https://github.com/vipoo/irsdk/blob/master/irsdk_defines.h) also lists specific pit commands. Verify these against the current local SDK and car before relying on direct commands.
- **Test the difference.** Select four tyres, then clear one in iRacing itself. The tablet must show the revised selection. Never label a selection as work completed. If the car lacks a channel, leave it unavailable.

## Other candidates

| Title | Useful panel | Why or when to choose it |
| --- | --- | --- |
| **X-Plane 12** | Radio tuning with active and standby values, or a gear lever with separate feedback | Strongest quick prototype on a Mac. The [built-in local web API](https://developer.x-plane.com/article/x-plane-web-api/) streams data from 12.1.1 and supports commands from 12.1.4. Connect on the simulator computer. Check aircraft-specific data and commands. |
| **DCS World** | F/A-18C landing panel with three green gear lamps and flap indicators | Strong match for a dedicated multi-tablet cockpit. The [community DCS-BIOS project](https://github.com/DCS-Skunkworks/dcs-bios) needs a separate installation. [The Hornet module](https://github.com/DCS-Skunkworks/dcs-bios/blob/main/Scripts/DCS-BIOS/lib/modules/aircraft_modules/FA-18C_hornet.lua) exposes those individual lights. Each aircraft needs its own mapping. |
| **Assetto Corsa Competizione** | GT endurance panel showing stint time and wet-tyre status beside the existing pit controls | [Kunos documents these shared-memory fields](https://assettocorsa.gg/1-0-8-is-out-now-on-steam/). Start with reading and keyboard controls. Check the installed version. Treat original Assetto Corsa and EVO separately. |
| **Le Mans Ultimate** | Show traction control and ABS levels between their minus and plus buttons | The [developer describes expanded shared memory](https://lemansultimate.com/le-mans-ultimate-releases-v1-3-update-with-final-elms-content-and-performance-updates/). A [community reader](https://github.com/TinyPedal/pyLMUSharedMemory/blob/master/lmu_data.py) identifies current levels. Verify availability per car. |
| **Euro Truck Simulator 2 and American Truck Simulator** | Lights, wipers, parking brake and fuel, split between a phone and a dashboard | A [driver already uses several tablets for flying and driving](https://steamcommunity.com/app/270880/discussions/0/4334230222054539082). Both are candidates for the [SCS telemetry SDK](https://modding.scssoft.com/wiki/Documentation/Engine/SDK/Telemetry). Plan for plug-in installation and separate game checks. |
| **EA Sports F1 25, including the 2026 Season Pack** | A second-screen race display | [EA publishes different UDP formats](https://forums.ea.com/blog/f1-games-game-info-hub-en/ea-sports%E2%84%A2-f1%C2%AE25-2026-season-pack-udp-specification/12187347). Identify the selected format before decoding. A feed alone cannot operate the game. |
| **Forza Motorsport (2023)** | Speed, gear and RPM on a spare phone | [Forza Data Out](https://support.forza.net/hc/en-us/articles/21742934024211-Forza-Motorsport-Data-Out-Documentation) is explicitly one way. Good for a dashboard demonstration, less useful for testing two-way switches. |

For racers who already run SimHub, assess an optional bridge before building many separate readers. The third-party [SimHub Property Server](https://github.com/pre-martin/SimHubPropertyServer/blob/main/doc/PropertyServer/PropertyServer.adoc) can stream selected values at up to 10 updates per second. That may suit indicators. It adds another installation, and a missing property must never be interpreted as zero. Keep standalone keyboard panels usable without it.

## What else would help even without telemetry?

1. **Save a whole rig.** Name tablets by position and remember the panel assigned to each after approved reconnection. Give the host a way to identify and revoke individual devices. A saved role should never make an expired session link valid again.
2. **Share one profile.** Include artwork and a readable shortcut checklist. Let users review and remap keys before enabling output. Today's export contains the whole workspace.
3. **Speed up building.** Add multi-select, align, distribute, group, lock background artwork and save reusable groups. Let users preview actual screen shapes before they mount their devices.
4. **Improve control feel.** Add rotary knobs with fine and coarse steps, three-position switches and optional hold-to-confirm for costly actions. Let profile authors tune press and repeat timing and distinguish left and right modifiers.
5. **Make failure obvious.** Show target focus and the last received touch independently of game feedback. Distinguish a pending command, a value confirmed by the game and an unavailable feed. Never silently resend a delayed toggle after reconnecting.

The strongest demonstration would use one physical input, one game and two tablets. Move a control outside Touchdown, watch both screens follow, then interrupt the data feed and see both screens mark the reading unavailable. This tests the value of integration before investing in a large gauge library.
