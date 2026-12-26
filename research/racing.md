# Sim racing: tablet button box research

Researched 2026-12-26 for a local, no-code desktop builder that sends keyboard input from several phones and tablets.

## Summary

- Sim racers already split jobs across devices: one screen for information, another for buttons. Multi-tablet is existing behaviour, not a speculative feature.
- The most repeated problems are setup and reliability: a device that won't connect, buttons that do nothing, and key mappings that are hard to assign or tell apart.
- The best first templates are iRacing pit stops and ACC car controls. Both work with keyboard input alone.
- The main objection to tablets is having to look at them. Big, well-separated buttons and few pages matter more than visual detail.
- Without telemetry we can't show the game's real state. Use commands that set a value rather than toggle it, and never imply a toggle's state is known.

## What people do and ask for

### 1. Several devices, each with one job

- One driver keeps a [phone behind the wheel for the dash and an iPad at the side](https://apps.apple.com/us/app/dashpanel/id1441894380?see-all=reviews) for other data (2020 review).
- A tablet user wanted to [add a second tablet as a dedicated button box](https://www.simhubdash.com/community-2/simhub-support/multiple-android-devices-via-usb-tether/) (2020).
- A truck sim player uses [tablets for a dashboard and a button box](https://steamcommunity.com/app/270880/discussions/0/837250226423166048/). Another suggests [one device for dials and one for buttons](https://steamcommunity.com/app/270880/discussions/0/3182358960694575244/) (2022).

**Design:** give each device a name and its own dashboard. Remember the assignment after a reconnect. Show all devices and their connection state in one place.

### 2. Connecting is the first failure

- One of two Android 14 devices on the same Wi-Fi [showed a blank page](https://github.com/SHWotever/SimHub/issues/2003) (2025). It was later fixed, but the cause wasn't posted.
- A retired network engineer had working iPads but [couldn't connect a cheap Android tablet](https://www.simhubdash.com/community-2/simhub-support/tablet-to-simhub-one-device-wont-connect/) (2022).
- One user [typed the wrong port](https://github.com/SHWotever/SimHub/issues/1880). In the same issue, SimHub's developer says a dash that opens on the PC but not the tablet is almost always the firewall or a "Public" network profile.
- With two devices, one stayed on "searching" because of [duplicate device entries](https://github.com/SHWotever/SimHub/issues/1465) (2023).
- USB tethering a second tablet made the PC [use that tablet's internet connection](https://www.simhubdash.com/community-2/simhub-support/multiple-android-devices-via-usb-tether/).

**Design:** pair by QR code, with no typed address. If no device arrives, name the likely causes: firewall, public network, guest Wi-Fi, VPN. Prevent duplicate device entries.

### 3. Buttons that silently do nothing

- iRacing pit buttons failed because [T wasn't bound to text chat](https://www.simhubdash.com/community-2/dashboard-templates/iracing-pit-stop-tactics-da/) (2024).
- After an update, buttons [worked in the PC preview but not on phones or tablets](https://github.com/SHWotever/SimHub/issues/1259) (2023).
- One user spent [more than a year](https://www.simhubdash.com/community-2/simhub-support/unable-to-create-screen-buttons/) trying to get on-screen buttons working (2021).
- Another reviewer's buttons [stopped working after about two months](https://apps.apple.com/us/app/sim-dashboard/id1672925903?see-all=reviews) (2025).

**Design:** add a test mode that uses the real path from tablet to PC and shows "touch received", "key sent" and "target app in front". Show a pressed state on touch and a clear error if sending fails. "Key sent" must not claim that the game acted on it.

### 4. Key mapping is confusing

- A user kept [external notes to remember what each mapping did](https://github.com/SHWotever/SimHub/issues/2321) and asked for labels (August 2026).
- Two users [couldn't record a key at all](https://www.simhubdash.com/community-2/simhub-support/problem-assigning-key-for-simple-button/) (2023).
- A Le Mans Ultimate player couldn't find left and right Alt because they were [listed under Windows internal names](https://github.com/SHWotever/SimHub/issues/2138) (2025).
- Per-game key profiles were requested in [2022 and again in 2024](https://www.simhubdash.com/community-2/simhub-support/controls-and-events-profile-per-game/). A [2025 request](https://www.simhubdash.com/community-2/simhub/keyboard-emulation-on-a-per-game-basis/) adds that global mappings stay active in Windows with no game running.

**Design:** action name first ("Pit limiter"), key second. Offer key recording and a searchable list. Tie each dashboard to a target app and block input when that app isn't in front.

### 5. Looking away costs time

- One player prefers physical controls because [moving your eyes loses time](https://steamcommunity.com/app/270880/discussions/0/3182358960694575244/). A reply says button boxes have the same problem when buttons are close together and similar in shape (2022).
- The same thread values tablets for flexibility and multiple pages. A reviewer calls the tablet route [much cheaper than a button box](https://apps.apple.com/us/app/sim-dashboard/id1672925903?see-all=reviews) (2025).
- A pit dashboard's author suggested [big touch areas](https://www.simhubdash.com/community-2/dashboard-templates/iracing-pit-stop-tactics-da/) over small indicators (2023).
- On an old tablet, one user had to [tap around to find the hidden page menu](https://github.com/SHWotever/SimHub/issues/1015) (2022).

**Design:** default to a few large buttons with clear gaps, grouped by task. Keep page controls visible and in the same place. Position tablets as suited to pit, setup and occasional controls, not split-second driving inputs.

### 6. Lag and old hardware

- A user reported Wi-Fi delay across several Android devices and [asked for wired USB](https://www.simhubdash.com/community-2/simhub-support/can-use-a-smartphone-or-tablet-with-a-wired-usb-connection/) (2024).
- Newer phones stuttered more than older ones in [one user's tests](https://github.com/SHWotever/SimHub/issues/1894) (2025). SimHub's developer reproduced it, suspected Wi-Fi power saving, and cut the keep-alive interval from 4 seconds to 30 ms.
- Charts on hidden pages [slowed a Samsung Tab A](https://github.com/SHWotever/SimHub/issues/760) until SimHub unloaded them (2021).

**Design:** render only the current page. Measure touch-to-key delay on real devices before choosing a keep-alive interval, since the SimHub case was about screen updates rather than touches.

### 7. Building layouts

- A reviewer of a mobile dash app wants [grouped widgets, reusable groups, and a web editor that sends designs to the device](https://apps.apple.com/us/app/sim-dashboard/id1672925903?see-all=reviews) (2025). This directly supports a desktop builder.
- Other reviews on that page report 20 minutes spent finding the sign-in, and scaling options that cut content off on iOS.
- A legally blind player wants to [build a dashboard they can read](https://steamcommunity.com/app/270880/discussions/0/510701054096125768) without an Android emulator (2025).
- Players lost options when [an app was discontinued or didn't support their device](https://steamcommunity.com/app/270880/discussions/0/2965021152091500237/) (2020).

**Design:** no account, browser-based tablets, previews at the real device size, large text, copy and paste of button groups, and dashboards saved as local files.

## Workflows to ship as templates

### iRacing pit stop

iRacing has [15 macros that can be bound to any key](https://support.iracing.com/support/solutions/articles/31000170165-pit-macros-chat-commands). The user pastes a macro into iRacing once and binds a key; the tablet button sends that key.

| Button | Macro |
| --- | --- |
| Clear all | `#clear$` |
| All tyres | `#t$` |
| No tyres | `#cleartires$` |
| Add 50 L | `#fuel 50l$` |
| Windscreen | `#ws$` |
| Fast repair | `#fr$` |

- The final `$` sends the command. Without it, the text waits in the chat box.
- A `!` prefix toggles an option. Avoid it, because the tablet can't show the result.
- Fuel amounts need to be editable: one dashboard author had to [split fuel buttons for road and oval](https://www.simhubdash.com/community-2/dashboard-templates/iracing-pit-stop-tactics-da/).
- Add a second group for [black boxes](https://support.iracing.com/support/solutions/articles/31000167257-black-box-screen-information): F3 relative, F4 fuel, F5 tyres, F7 pit adjustments, F8 in-car adjustments.

### ACC side panel

A [community ACC design](https://www.stryder-it.de/simdashboard/designs/view?id=2bsm) gives a ready-made scope of 17 actions: ignition, starter, lights, rain light, wipers, two indicators, and up/down for TC, TCC, engine map, ABS and brake bias.

- 13 of the 17 use Ctrl or Shift, so key combinations must be reliable.
- These are that author's bindings and may not match ACC's defaults. Setup needs a "check these keys in your game" step.
- An ACC player gives [Insert as the default MFD key](https://steamcommunity.com/app/805550/discussions/0/3500920360364844970/) (2020).

## Priorities

**P0: needed for a credible racing release**

1. QR pairing, named devices, automatic reconnect and useful connection errors.
2. Reliable taps, holds and key combinations. Release every held key if a tablet disconnects.
3. End-to-end test mode and a visible pressed state.
4. Named actions, key recording plus a key list, and a target app per dashboard.
5. Large-button defaults with fixed page controls.
6. Editable iRacing pit and ACC templates with a key-check step.

**P1: next**

1. Device-size previews and reusable button groups.
2. Import and export of dashboard files.
3. Delay measurement and testing on an older Android tablet.
4. A documented USB tethering route, if testing shows it helps.

**Not now:** telemetry gauges, a public template marketplace, accounts, gyro steering, controller emulation. Telemetry is popular, but it is a different product and SimHub already covers it. Reconsider controller emulation if testers find games that ignore keyboard input.

## Checks against the current code

Implementation notes following the initial research.

- **Physical keys.** Insert and the numpad are now supported. Left and right modifiers are still combined, which affects Le Mans Ultimate.
- **Blocked input may go unnoticed:** the Windows code treats a zero result from `SendInput` as blocked. Microsoft says [neither the return value nor GetLastError identifies a block caused by app privilege levels](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput). If the game runs as administrator and Touchdown doesn't, warn the user.
- **Keeping screens awake:** the browser [Screen Wake Lock API](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) needs HTTPS, which a plain local address lacks. Plan for a setup instruction or another method.

## Evidence limits

- This is a small set of public posts, not a survey. It shows that problems exist, not how common they are. Many posts are from 2020 to 2023, and some SimHub issues have since been fixed.
- Several tablet examples come from truck sim players. Their device setups are relevant, but their driving demands are lower.
- Reddit, Overtake.gg and GTPlanet blocked automated reading, and iRacing's own forum wasn't covered. They are the largest gap.
- Unopened leads, seen only as search excerpts: [MATRIC on an old Android tablet](https://www.overtake.gg/threads/a-virtual-button-box-for-android-that-works.182426/), [button boxes in VR](https://overtake.gg/threads/button-boxes-useful-or-an-unnecessary-indulgence.201136/page-6), and [an ACC button box sending single key presses instead of holds](https://www.gtplanet.net/forum/threads/button-box-won%E2%80%99t-work-with-acc.394350).
- I found no first-person reports about screen sleep or stuck keys. Those recommendations are engineering judgement.
- Replies from one SimHub forum account were excluded because they looked like spam.

**Next step:** ask three to five iRacing or ACC players to pair two devices and run a pit stop with the template. Record setup time, missed presses and touch-to-key delay.
