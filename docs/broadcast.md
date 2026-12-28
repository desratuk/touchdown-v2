[User guide](README.md) · Tutorial 3 of 3

# Broadcast and test your controls

Broadcasting opens your panels in a browser on this computer, a phone or a tablet. Start with **Demo**, which sends nothing to any app. Move on to live readings and real controls when the layout works.

## Test on one computer

You can do this without a tablet or a game. Open the [Training Rig example](README.md#try-the-finished-example) or use the built-in **Flight** profile.

1. Click **Broadcast** and select **Demo**. The summary should begin with **Nothing is sent**.
2. Under **Network**, choose **This computer only (127.0.0.1)**. Click **Start demo**.

   ![Broadcast settings for testing on one computer without sending key presses](simulation.png)

3. In **Panel to open**, choose **Pilot**, or **Flight Deck** if you're using Flight. Click **Copy link** and paste it into a new browser tab.
4. Back in Touchdown, choose **Comms** or **Radio Stack**. Copy the new link into a second tab. The first tab keeps its panel.
5. Look at **Connected devices**. You should see two rows. Tap a control in one tab. Its name and shortcut appear briefly in the browser and under **Last tap** on the desktop, marked **(not sent)**.
6. Use the panel menu in the second row to give both tabs the same panel. Open a page with **Gear** in both tabs, then tap it in one. The switch should move in both.
7. Click **Stop broadcast**. You can edit again and the links stop working. Close the old tabs.

## Put a different panel on each device

Use a private network you trust. [Privacy and network access](#privacy-and-network-access) explains why.

1. Connect the computer and your devices to the same local network. The computer can use a cable while the devices use Wi-Fi.
2. Start another demo. Under **Network**, choose the computer's address on that network.
3. Choose a panel and scan the QR code with the device that should show it. You can also send it the link privately. **Let the device choose** opens a list of panels.
4. Change **Panel to open** before connecting the next device. Repeat for each screen.

### Try five screens

Use the built-in **Flight** profile. If you have fewer devices, use extra browser tabs on them.

| Screen | Panel | Try this |
| --- | --- | --- |
| Main tablet | Flight Deck | Switch between Flight, Ground and Views. |
| Wide display | Glareshield | Tap the autopilot controls while the main tablet stays on its own page. |
| Portrait phone | Approach Phone | Tap **Gear** and check that the two panels keep separate Gear lights. |
| Radio tablet | Radio Stack | Tap each side of a frequency rocker, then hold one side to repeat. |
| Upper tablet | Overhead | Tap a lighting switch and check its light. |

Each panel has its own copy of **Gear** in this profile. Without a live reading, separate copies don't share a light.

### Manage connected devices

Each device has a row in **Connected devices** on the desktop.

- **Identify** uses the bell icon. It shows the device's name and panel on its screen for four seconds. Use it when you can't tell which row is which.
- **Rename** by clicking the name. Type up to 48 characters and press **Enter**. **Escape** cancels.
- **Assign a panel** from the menu in the row. That screen changes straight away and the others stay as they are. You can also tap the grid icon on the device and choose a panel there.
- **Disconnect** uses the unplug icon. It releases anything the device is holding and closes its connection. The current link still works, so someone can tap **Try again** and rejoin. Stop the broadcast to end access for everyone.

### Bring devices back to their last panel

Tick **Reopen a device's last panel** before scanning. The QR code and copied link both change to include this choice. A returning device opens the panel and page it used last, and a new device opens the one in **Panel to open**.

You need to scan the new code after each new broadcast. Touchdown remembers names and panels separately for each profile. It treats a device as new if you

- use a different browser or a private window
- clear the browser's site data
- choose a different network address on the computer.

Tabs in the same browser share one saved identity. Only the first connected tab uses it, so give each remembered screen its own device.

## Use the touch controls

| Control | What to do |
| --- | --- |
| Button or toggle | Tap once. |
| Hold | Keep your finger down. Lift it to release the shortcut. |
| Rocker | Tap either side. Hold a side to repeat. |
| Rotary or slider | Drag up to increase or down to decrease. You can also tap or hold either side. |
| Three-position switch | Tap the position you want. |
| Guarded button | Hold until it lights up. Lift early or slide off to cancel. |
| Stopwatch | Tap to start or pause. Use reset to clear it. |

With a keyboard connected to the device, use **Tab** to reach a control and **Space** or **Enter** to press it. Arrow keys adjust a rotary or slider.

### Fit the screen

Rotate the device to match the panel. Tap the magnifying glass to drag and zoom. Controls are off while you do this. **Fit** shows the whole panel, and **Fill** may crop its edges. Tap **Done** to turn the controls back on.

The browser remembers the zoom for each panel in portrait and landscape. If the screen goes dark during use, change the device's auto-lock setting. If labels are still too small, move some controls to another page in the editor.

## Check live readings safely

This needs a profile with a live data source. The built-in **Flight** and **Racing** profiles only use the keyboard. Choose a game template and follow its setup in the [game guide](games.md).

1. Start the game and load a flight or get in the car.
2. Click **Broadcast** and select **Live**.
3. Set **Send keys to** to **No keyboard output**. Leave **Send commands straight to…** unticked if it appears.
4. Check that the summary begins with **Display only**. Click **Start live broadcast** and scan the new code.
5. Compare the panel with the game.

Taps on game controls send nothing in this setup. The device shows a message explaining that output is off. Stopwatches still work because they run inside Touchdown.

## Send real controls

Keyboard shortcuts and direct commands have separate settings. You can use either one or both.

| Output | Turn it on | What it needs |
| --- | --- | --- |
| Keyboard shortcuts | Choose the game under **Send keys to** | The same shortcut in the game, with the game window in front |
| Direct commands | Tick **Send commands straight to…** | X-Plane or Microsoft Flight Simulator, live data and a command on the control |

If you choose a game under **Send keys to**, its window must also be in front for direct commands. With **No keyboard output**, direct commands work whichever window is in front.

### Test your first shortcut

1. Stop the current broadcast. Find a harmless action in the game, such as changing the camera. Check that its shortcut works on your physical keyboard.
2. Open **Shortcuts** in Touchdown and record the same key for your control. Check the other sample shortcuts before using them.
3. Click **Broadcast**, select **Live** and choose the running game under **Send keys to**. Click **Refresh** if it's missing.
4. Read the summary. It should name the right game. Start the broadcast and scan the new code on a separate device.
5. Click the game window, then tap the control on the device. Check the result in the game.
6. Test the other controls one at a time in a practice session. Include both sides of each rocker, and check that every **Hold** stops when you lift your finger.

On a Mac, keyboard shortcuts need Accessibility permission. If macOS asks, allow **Touchdown** in **System Settings**, then start again. It may be listed as **Electron** if you run from source.

Use a separate device for this test. Clicking a panel in a browser on the same computer puts the browser in front, which pauses the keys.

Check **Mode** and the summary every time you start. While Touchdown stays open, it remembers your last mode and game for the current profile.

## Read the connection status

The desktop shows three statuses during a broadcast.

| Status | What it tells you |
| --- | --- |
| Data | Whether demo or live readings are arriving. |
| Keyboard | Which app receives keys. **Keys paused** means you need to click that app's window. |
| Commands | Whether direct commands are on, paused or off. |

A device shows **Demo**, **Live**, **Waiting** or **No data** when the broadcast has readings. Tap the status for details. A live keyboard-only profile has no data status. A dash (**—**) means that reading is unavailable.

**Last tap** shows the last action Touchdown carried out for that device. **(not sent)** means it was a demo. If a tap fails, the reason appears on the device and **Last tap** stays the same. A shortcut listed there was sent, but only the game can show whether it worked.

Toggles without a live reading start off in each broadcast and follow your taps. Using the real switch can leave their lights wrong.

### If a device loses its connection

The device shows **Reconnecting**, turns its controls off and keeps trying. Touchdown releases its held keys when it detects the lost connection. The panel returns by itself if the same broadcast is still running. An unnamed device may come back with a new number.

Switching to another app on the device also releases held controls. Locking the computer or letting it sleep ends the broadcast. Start again and scan the new code.

## Privacy and network access

- **The link gives access.** Anyone on the network who has it can see the whole profile, including its images and live readings, and use its controls. Keep the link and QR code private.
- **The connection is unencrypted.** Avoid public and guest networks.
- **Keep it local.** Touchdown uses port 41789 on the address you choose. If a firewall asks, allow private networks only. Never forward this port on your router.
- **Links last for one broadcast.** Stopping it disconnects everyone. The next broadcast has a new link.
- **Device names and last panels stay on the computer.** They are saved separately and are left out of exported profiles. Each browser stores a random device ID and its zoom settings.

## Troubleshooting

| What you see | What to try |
| --- | --- |
| The QR code opens nothing | Check that the broadcast is running and that you chose the right network address. Open the copied link on the computer. If it works there, check for guest Wi-Fi, a VPN or a firewall blocking the device. |
| The broadcast won't start and mentions **EADDRINUSE** or port 41789 | Another program is using the port. Close any other copy of Touchdown and try again. |
| **Reconnecting** | Check that the computer is awake, the broadcast is running and the device is on the same network. Tap **Try again**. |
| **Not connected** | The link is old or the device was disconnected. Scan the current code. |
| The wrong panel opens | Tap the grid icon on the device, or change the panel in its desktop row. Untick **Reopen a device's last panel** if you want the panel in the QR code. |
| A device forgot its name or panel | Use the same browser, profile and network address. Close other Touchdown tabs in that browser, tick **Reopen a device's last panel** and scan again. |
| Nothing responds after zooming | Tap **Done**. |
| **No keyboard output** is missing | The profile has no live data source. Use **Demo** to test it without sending keys. |
| **No data** or dashes | Tap the status for the reason, then check the [game guide](games.md#troubleshooting). |
| **Keyboard output is off for this broadcast** | Stop, then choose the game under **Send keys to**. |
| **Direct simulator actions are off** | Stop, then tick **Send commands straight to…**. |
| **The target app is not in front** or **Keys paused** | Click the game window. Use the panel on a separate device. |
| **No shortcut assigned to…** | Stop broadcasting. Open **Shortcuts → Unassigned** and record a key. Check both sides of a rocker. |
| **Last tap** changes but the game does nothing | Check that it doesn't say **(not sent)**. Try the shortcut on your physical keyboard, then check that you chose the game instead of its launcher. |
| Keys stopped after the game restarted | Stop the broadcast. Start it again and choose the running game. |
| Keys never reach the game | On a Mac, check Accessibility permission. On Windows, close a game running as administrator and reopen it normally. Some games may ignore keys sent by another app. |
| A light doesn't match the game | Check the real switch. A toggle without a live reading only follows taps. |
| A shortcut behaves oddly during a hold | A held Shift, Ctrl, Alt or Command key can affect other shortcuts, even from another device. Release it first. |
| You can't edit the panel | Click **Stop broadcast**. Make your changes, start again and scan the new code. |

[Game setup](games.md) · [Editor reference](editor.md) · [Back to the user guide](README.md)
