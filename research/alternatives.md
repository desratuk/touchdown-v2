# Alternatives to Touchdown

Checked 26 December 2026 against public vendor sources. No product was installed or tested.

**Evidence labels**

- **[R]** I read the statement on the linked page.
- **[S]** Seen only in a search excerpt of the vendor's site. Confirm before relying on it.
- **Unknown** No public statement found. This does not mean the feature is missing.

## Summary

- MATRIC and GameGlass are the closest competitors. Both have visual editors, multi-device support, game data and sharing.
- Several tablets at once is not a gap by itself. Most products here support it in some form.
- I found no reviewed product that documents all of these together: no account, no internet, and one shareable setup that assigns a different screen to each tablet. That combination is the best opening, but it rests on missing documentation, not on tests.

## Matrix

| Product | No-code design | Several tablets at once | Game state | Offline | Sharing |
|---|---|---|---|---|---|
| **Touch Portal** | Yes. Grid pages, up to 110 buttons [R][tp-home] | Yes, paid upgrade. Each device has its own page. One primary; secondaries lose auto-navigation and edit sync [R][tp-multi] | Through third-party plug-ins, which need Pro. Lists MSFS, X-Plane, Elite Dangerous and others [R][tp-home] | Local network, or USB for Android with Windows [R][tp-usb]. No-internet use: **Unknown** | `.tpz` page files [R][tp-import] and a public page library [R][tp-home] |
| **MATRIC** | Yes. Free-form drag-and-drop, plus AI-generated decks [R][ma-home] | Yes. One premium purchase per platform covers unlimited devices [R][ma-price]. An older guide (v1.36, now offline) described rules that load a deck on a chosen device [S, no live link] | Variables and an integration API [R][ma-feat]. Two-way DCS needs DCS-BIOS and middleware [R][ma-flight] | Same local network required [R][ma-support]. No-internet use: **Unknown** | Community gallery [R][ma-feat]. Importable `.deck` files [R][ma-ai] |
| **Deckboard** | Yes, button boards [S][db-docs] | **Unknown** officially. A 2020 user review reports several USB devices, but no per-device profiles [R][db-play] | No official game-state feature found. Custom extensions are possible [R][db-play] | Local Wi-Fi [R][db-play]; USB on Android [S][db-docs]. No-internet use: **Unknown** | **Unknown** officially. One user review mentions data export [R][db-ios] |
| **GameGlass** | Yes. Drag-and-drop, 200+ components [R][gg-feat] | Yes. Basic and Pro both list unlimited devices, but Basic is capped at 2 panels. "Multiple panels at once" is sold as Pro [R][gg-price] | Live gauges [R][gg-feat]. Game telemetry is sold as Pro [R][gg-price] | Setup requires the same account on PC and device [R][gg-home]. Actions then stream locally, with a relay fallback [R][gg-net]. Use during an internet outage: **Unknown** | Friend codes, public publishing and remixing [R][gg-feat] |
| **SimHub** | Yes. WYSIWYG dashboard editor [R][sh-dash]; formulas available for advanced use | Browser access from tablets and phones [R][sh-web]. Different dashboards at once: **Unknown** officially. A third-party plugin does per-device switching [S][sh-plugin] | Strong. 100+ supported games [R][sh-home] | Same local network required [R][sh-web]. No-internet use: **Unknown** | `.simhubdash` export and import [R][sh-dash] |
| **Stream Deck Mobile** | Yes. Key grid, 6 keys free, up to 64 in Pro [R][el-mobile] | Multiple devices supported [S][el-start]. Several virtual devices, each with its own profiles [S][el-63] | Through plug-ins. No built-in game telemetry found | Wi-Fi required [R][el-mobile], same network [S][el-req]. No-internet use: **Unknown** | `.streamDeckProfile` export and Marketplace [R][el-pack]. Updates do not reach installed copies [R][el-pack] |
| **Air Manager / Air Player** (flight) | Partly. Drag-and-drop panel layout [R][am-manual]; new instruments use a scripting API [R][am-docs] | Yes. Air Player spreads panels across networked devices [S][ap-page] | Strong for flight. X-Plane, MSFS, FSX and Prepar3D [S][am-page] | **Yes for licensing.** No internet needed after activation [R][am-manual] | Submissions to a community store [R][am-manual] |
| **GlassOut** (flight, beta) | Partly. Crops and arranges real cockpit screens; not a general control builder [R][go-home] | Yes. Unlimited devices on the home network [R][go-home] | Streams live MSFS and X-Plane 12 screens. Touch works in MSFS [R][go-home] | Streams over the local network [R][go-home]. No-internet use: **Unknown** | **Unknown** |

## Opportunities for Touchdown

In priority order.

1. **Make the whole tablet setup the thing people build.**
   One project holds several named screens, such as "Left: engines" and "Right: radios". Each tablet scans a QR code and picks its screen. Avoid Touch Portal's primary and secondary split. Every tablet should behave the same.

2. **Promise "no account, no internet", and test it.**
   Only Air Manager clearly documents offline use, and only for licensing. Before making the claim, unplug the router's internet connection and test a cold start, first pairing, editing and reconnecting.

3. **Share a complete setup as one file.**
   Include every screen, the images and a readable list of required key bindings. Show that list on import so users can match it to their game. Start with files. A public gallery adds hosting and moderation, and MATRIC and GameGlass already have large ones.

4. **Be honest about state.**
   A switch that remembers its last tap can drift from the game. Mark controls as either "last pressed" or "confirmed by game". Get keyboard panels solid first, then add one game with a local data source. DCS through DCS-BIOS is a proven candidate, because MATRIC already uses it.

5. **Explain connection failures in the app.**
   [MATRIC][ma-support], [SimHub][sh-web] and [GameGlass][gg-signin] all document similar problems: firewalls, VPNs, guest Wi-Fi or isolated devices. A short check on the pairing screen would address a shared weak spot.

**Do not compete on:** number of integrations (Touch Portal, Stream Deck), racing telemetry (SimHub), realistic flight instruments (Air Manager), or cockpit streaming (GlassOut).

## Check before committing

- Run MATRIC and GameGlass with two tablets and the internet disconnected. This is the biggest unknown behind recommendations 1 and 2.
- Confirm whether MATRIC or GameGlass can share a multi-tablet setup as one item. A MATRIC community deck is titled ["3 Tablet DCS F-16 Comprehensive"][ma-3tab] [S], so users already want this. I could not read how it is packaged.
- Check in SimHub whether two tablets can show different dashboards without a plugin.

## Source limits

- Elgato's help site and the main Sim Innovations site refused automated reading. Claims from them are marked [S], and I could not confirm that those links open.
- MATRIC's old user guide and changelog now return 404. Confirm per-device decks in the current version.
- Deckboard's website and the MATRIC deck page load their content by script, so I could not read them directly.
- GameGlass's Basic and Pro tick marks were not readable as text. Only limits and wording stated in text are used here.
- SimHub's Dash Studio wiki page dates from 2018 and its web access page from 2023.

[tp-home]: https://www.touch-portal.com/
[tp-multi]: https://www.touch-portal.com/blog/post/tutorials/multiple-devices-upgrade-explained.php
[tp-usb]: https://www.touch-portal.com/faq.php?faqId=connect_through_usb
[tp-import]: https://www.touch-portal.com/blog/post/tutorials/import-touch-portal-page-guide.php
[ma-home]: https://matricapp.com/
[ma-feat]: https://matricapp.com/features.html
[ma-price]: https://matricapp.com/pricing.html
[ma-flight]: https://matricapp.com/flight-sim.html
[ma-support]: https://matricapp.com/support.html
[ma-ai]: https://matricapp.com/ai-deck-building.html
[ma-3tab]: https://community.matricapp.com/deck/646/3-tablet-dcs-f-16-comprehensive
[db-docs]: https://deckboard.app/docs
[db-play]: https://play.google.com/store/apps/details?id=com.rivafarabi.deckboard
[db-ios]: https://apps.apple.com/us/app/deckboard-pro-macropad-for-pc/id1586383431
[gg-home]: https://gameglass.gg/
[gg-feat]: https://gameglass.gg/features
[gg-price]: https://gameglass.gg/pricing
[gg-net]: https://support.gameglass.gg/en/articles/7231939-networking-protocols
[gg-signin]: https://support.gameglass.gg/en/articles/13267368-problems-or-errors-while-signing-in
[sh-home]: https://www.simhubdash.com/
[sh-dash]: https://github.com/SHWotever/SimHub/wiki/Dash-Studio
[sh-web]: https://github.com/SHWotever/SimHub/wiki/Troubleshoot-Dashstudio-Web-access
[sh-plugin]: https://github.com/DevilDogTG/SimHub.Plugins.WebDevices
[el-mobile]: https://www.elgato.com/us/en/s/stream-deck-mobile
[el-start]: https://help.elgato.com/hc/en-us/articles/16786832942221-Elgato-Stream-Deck-Mobile-2-0-Getting-Started
[el-63]: https://help.elgato.com/hc/en-us/articles/17119327229837-Elgato-Stream-Deck-6-3-Release-Notes
[el-req]: https://help.elgato.com/hc/en-us/articles/17162153663117-Elgato-Stream-Deck-Mobile-System-Requirements
[el-pack]: https://docs.elgato.com/stream-deck/profiles/packaging/
[am-page]: https://siminnovations.com/air-manager/
[am-manual]: https://docs.siminnovations.com/air_manager_5/user_manual/
[am-docs]: https://docs.siminnovations.com/
[ap-page]: https://siminnovations.com/air-player/
[go-home]: https://glassout.flyingart.dev/
