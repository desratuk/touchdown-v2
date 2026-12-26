# Flight sim users: touch panel evidence and priorities

Researched 2026-12-26 for touchdown-v2: a no-code Electron desktop builder that serves touch panels to several tablets and outputs keystrokes.

**How to read the evidence**
- **[Read]**: I opened the page and read the post.
- **[Excerpt]**: the site returned 403 to direct fetches (forum.dcs.world, forums.x-plane.org), so I only have search-engine excerpts. Open the link before quoting it. Thread attribution is probable, not confirmed.
- Vote and view counts are as of the research date.

## Summary

1. Demand is real, and strongest in MSFS. The "Touchscreen Support" request has 127 votes; two tablet/touch threads have about 13–15k views each.
2. Most pain comes from tablets acting as **Windows monitors** (spacedesk, Duet): lost focus, a moving cursor, double taps, and only one tablet getting real touch. A panel served to the tablet's own browser should avoid this whole class of problem, because the touch never reaches Windows. This is the product's main advantage. It is an inference and needs testing in each sim.
3. Keyboard output works in MSFS, but only while the sim has focus. Key timing matters.
4. Keyboard output cannot read sim state. Switch positions on the panel will drift from the cockpit. Say so in the UI; do not imply sync.
5. Setup difficulty is a recurring complaint about existing tools. "Scan, tap, it works" matters more than a large widget library.

## Evidence

### Cheap and spare tablets, often more than one
- "I think we at least need a solution for 2 or tablets!" The poster wanted €35 Kindle Fires as G3000/G5000 inputs. [Read, MSFS, 12.8k views](https://forums.flightsimulator.com/t/use-cheap-tablets-for-g3000-g5000-input-devices/309451)
- "a far more sensible approach would be to use a (fairly cheap) Android tablet as an interface. Or maybe more than one." [Read, MSFS](https://forums.flightsimulator.com/t/tablet-interface/319234)
- One user runs MATRIC "on two 8" tablets". Another keeps an Android tablet beside the stick for views, autopilot, lights and de-ice: "any set of keystrokes can be assigned to a button". [Read, MSFS](https://forums.flightsimulator.com/t/touch-portal-a-sim-pilots-best-friend/281238)
- A builder flanks two wired touch monitors with a 5th gen iPad and "an ancient Android tablet". [Read, MSFS, post 11](https://forums.flightsimulator.com/t/air-manager-air-player/487045)

### Multi-tablet touch breaks when tablets are monitors
- Three spacedesk tablets with Helios: after an update only one worked in the 3D cockpit; touching the others "only moves the cursor". [Read, Falcon BMS](https://forum.falcon-bms.com/topic/20797/help-spacedesk-helios-stop-working)
- "the first SpaceDesk screen you touch gets the true touch support, the next ones just act as mouse / cursor." The same user reported it fixed in January 2025. [Read, MSFS](https://forums.flightsimulator.com/t/spacedesk-now-supports-multi-touch-devices/696432)

### Focus and lost flight controls
- With the cursor over an undocked MSFS window, yoke, throttle and pedals stop responding. One user taxied off the taxiway because the brakes no longer worked. [Read, MSFS, 47 votes, bug-logged](https://forums.flightsimulator.com/t/all-controlls-disabled-while-mouse-hovers-over-undocked-gauges-panels/676639) and [an earlier report, 34 votes](https://forums.flightsimulator.com/t/focus-on-pop-out-window-disables-aircraft-controls/406499)
- In November 2026 one user found it fixed in the SU17 beta under DX11 but not DX12. Another could not confirm the fix. [Read, MSFS](https://forums.flightsimulator.com/t/focus-on-pop-out-window-disables-aircraft-controls-is-partially-fixed-using-dx11/780238)
- Touch-and-drag dials on a Windows touch monitor spun the cockpit camera instead. A reply says single taps "tend to be ok" but touch-and-move causes trouble. [Read, MSFS](https://forums.flightsimulator.com/t/msfs-taking-focus-from-air-manager-on-touch-screens/530207)
- A builder with a standalone (non-Windows) touch panel: "touching it will not move or focus the mouse (away from the sim) at all." This supports summary point 2. [Read, MSFS](https://forums.flightsimulator.com/t/diy-a-touchscreen-mini-panel/389519)

### Native touch is poor
- MSFS: "Currently touchscreen monitors do not allow proper touch input, either directly in the sim or with the pop out panels." [Read, 127 votes](https://forums.flightsimulator.com/t/touchscreen-support/284081). Pop-outs needing double taps: [Read, 14.5k views](https://forums.flightsimulator.com/t/touch-screen-issues-with-pop-out-panels/217825)
- X-Plane 12: users say touch is not recognised natively and falls back to mouse emulation. [Excerpt](https://forums.x-plane.org/forums/topic/348673-native-full-touchscreen-support-in-x-plane-12-lacking)
- X-Plane on a 27" touchscreen: "changing frequencies can be a chore and I usually opt to use the mouse for that." [Read, PilotEdge, 2016](https://forums.pilotedge.net/viewtopic.php?p=40889)

### Keystroke reliability
- A Touch Portal button sent 10 key presses to raise altitude 1,000 ft; the sim moved 100 ft. [Read, MSFS, post 10](https://forums.flightsimulator.com/t/touch-portal-a-sim-pilots-best-friend/281238)
- One developer could not get Python key presses into MSFS. Another uses Win32 `SendInput()` "without any issues at all", provided the sending app does not take focus. [Read, MSFS](https://forums.flightsimulator.com/t/can-i-send-key-commands-to-msfs-2020-not-using-the-sdk/711758)
- DCS: several users report needing separate key-down, pause and key-up steps. 50 ms is the usual figure for modifiers; another suggests 15–50 ms. Some posts are about ten years old. [Excerpt](https://forum.dcs.world/topic/102603-simulation-of-keystrokes/), [Excerpt](https://forum.dcs.world/topic/83483-dcsw-misreading-keyboard/)
- DCS: one touch registering as two presses, often blamed on Windows press-and-hold right-click. [Excerpt](https://forum.dcs.world/topic/202172-helios-filtering-repeated-clicks-from-terrible-touch-screen/)
- Windows: `SendInput` can only inject into apps at an equal or lower integrity level, and neither the return value nor `GetLastError` identifies that as the cause. Keys already held down can interfere. [Read, Microsoft](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)

### Switch state and aircraft profiles
- A BMS user recommends Helios over MATRIC because it is two-way: an autopilot switch that disengages itself also updates on the tablet. [Read, Falcon BMS](https://forum.falcon-bms.com/topic/20016/matric-android-app-to-create-panels-on-tablet-with-buttons-and-switches/4)
- A user wants the right Stream Deck profile per plane. The simple answer given: a home page of aircraft pictures, plus a "back" button on every profile. "This only takes a few minutes to setup and works great." They use one selector for MSFS and DCS. [Read, MSFS](https://forums.flightsimulator.com/t/anyone-figure-out-a-way-to-load-a-specific-stream-deck-profile-per-plane/692379)

### Setup friction
- "This would be more useful if setup was all slightly less impenetrable to a newcomer." The same user then lost the app in the system tray and got oversized fonts on the tablet. [Read, MSFS](https://forums.flightsimulator.com/t/tablet-interface/319234)
- An imported Touch Portal page did not appear because the tablet always opens "(main)". [Read, MSFS, posts 7–8](https://forums.flightsimulator.com/t/touch-portal-a-sim-pilots-best-friend/281238)

## Common workflow

1. Bind keys in the sim, or look up the defaults.
2. Build pages by task: autopilot, lights, radios, views, engine start.
3. Put one tablet each side of the stick or throttle, each showing a different page.
4. Pick the aircraft from a selector page, then change pages in flight.
5. Keep yoke, throttle and pedals on hardware. The tablet replaces mouse clicks and forgotten shortcuts, not flight axes.

## Feature priorities

### P0: needed for the product to work for simmers
| Feature | Why | Done when |
|---|---|---|
| Panel per device: each tablet opens its own panel and remembers it | Multi-tablet use | Three tablets show three panels and each returns to its own after a reload |
| Join by QR code or short URL, with a pairing step | Setup friction; the server can type on the PC | A new tablet joins without typing an IP address, and an unpaired device cannot send keys |
| Tap, hold and repeat, with adjustable press length and gap | Dropped or merged key presses | A 10-press macro gives 10 steps in each sim |
| Left/right modifiers and scan-code output | DCS bindings use them | RShift and LShift combinations bind separately in DCS |
| One output queue for all tablets | Two tablets pressing together could mix modifiers | Simultaneous chords from two tablets both arrive intact |
| Release keys on disconnect, page change or lost touch | A sleeping tablet could leave a key held | Turning Wi-Fi off mid-hold releases the key |
| Target-app status: "MSFS focused / not focused", plus an administrator mismatch hint | Keys silently go nowhere | The user can see why a press did nothing |

### P1: next
- **Aircraft selector and page links**, with a "home" button. Manual switching is enough; users already do this happily.
- **Encoder control made of two key bindings** (up/down, with optional fast step). Use large +/- zones first; rotary drag is hard on glass.
- **Two- and three-position switches that send a different key per position.** Label the position "last sent", not actual state, and allow correcting it without sending a key.
- **Starter panels** for autopilot, radios, lights and views, with the required bindings listed. Default keys differ by sim and user, so do not promise they work unmodified.
- **Import/export a panel as one file.** Community sharing is a visible part of MATRIC and Touch Portal use.
- **Support for old tablets.** Touch Portal advertises Android 5 and iOS 12, which sets expectations. Test on a real old iPad and Fire tablet before stating a minimum.

### Not now
- SimConnect, DCS-BIOS or X-Plane data links. They would provide true state and work without focus, but each is a separate integration. Revisit if users reject "last sent" switches.
- Streaming cockpit displays (PFD, MFD). Air Manager, spacedesk and pop-out tools cover this.
- Automatic aircraft detection. It needs a sim data link.
- Analogue axes. Keystrokes cannot represent them well.

## Limitations to tell users
- The sim must have focus. Opening a panel on a touch monitor attached to the gaming PC can take focus away; a separate tablet should not.
- Windows can block input to elevated programs. Prefer running the sim without elevation.
- No live switch state, warning lights or readouts.
- A cockpit control can only be used if the sim lets the user bind a key to it.
- Glass has no feel, so users must look down. Favour large targets and visible press feedback. VR users cannot see a tablet.
- Use a private network. A comparable project, DCS Tablet, warns that it has no password or approval step and that any viewer can operate the buttons. [Read](https://github.com/dcssimcoding/dcstablet)

## Test before committing
1. In MSFS, DCS and X-Plane, press panel buttons from two tablets while moving the joystick. Confirm no loss of focus or axes.
2. Find the shortest reliable press length and gap per sim. Start at 50 ms, which comes from old DCS user reports and is not a standard.
3. Measure tap-to-key delay on Wi-Fi with an old tablet. I found no reliable published numbers.

## Gaps in this research
- DCS and X-Plane evidence is thinner than MSFS because those forums could not be opened directly. Interview users there first.
- Falcon BMS threads are included because they use the same Helios and spacedesk setup as DCS. They are not DCS evidence.
- Forum posts over-represent people with problems and keen builders. Several are from 2020–2021, before later sim updates.
- Existing alternatives checked: [MATRIC](https://matricapp.com/), [Touch Portal](https://www.touch-portal.com/), [TouchDCS](https://github.com/charliefoxtwo/TouchDCS), [Helios](https://github.com/HeliosVirtualCockpit/Helios). This is not a full competitor review.
