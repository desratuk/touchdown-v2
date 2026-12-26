[User guide](README.md) · Tutorial 3 of 3

# Broadcast and test your controls

First check the layout in **Preview**. Then run a **Simulation** broadcast to test the connection and key assignments. Finally, choose a running application and verify the result in the game.

## Test on one computer

You can try this without a tablet. Open the [Training Rig example](README.md#try-the-finished-example) or use the built-in Flight profile.

1. Click **Broadcast**. Under **Send keys to**, explicitly select **Simulation (no keys sent)**. Touchdown can preselect a running simulator, so check this field before starting.
2. For **Network**, choose **This computer only (127.0.0.1)**. Click **Start broadcast**.

   ![Broadcast settings for testing on a single computer with no real key presses](simulation.png)

3. In **Panel to open**, select **Pilot**. Click **Copy link** and paste it into a new browser tab. Open **Landing**. If you're using Flight instead, choose **Flight Deck**.
4. On the desktop, choose **Comms** or **Radio Stack** from **Panel to open**. Copy the new link into a second tab. Changing this selector changes the link for the next connection. It leaves the first tab alone.
5. Check **Connected devices** in Touchdown. You should have two rows. On the first tab, change pages. The second tab should stay on its original panel. Tap a control and look for its name and shortcut on the device and in the desktop list.
6. To test shared switches, use the dropdown beside the second device to put it on the first device's panel. Open the same page in both tabs. Tap **Gear** in one tab and check the other shows the same position. Two separate copies of a switch do not share a light.
7. Click **Stop broadcast**. Editing becomes available again, and both links expire. A disconnected browser may keep trying to reconnect. Close the old tabs or replace their addresses with the new links.

## Put a different panel on each device

**Use a trusted private network.** The session link gives access to the whole selected profile, including its images and controls. Traffic is unencrypted. Anyone able to use the link can operate the panel. Keep QR codes and links private, never forward the port, and stop the broadcast when finished.

1. Connect the computer and tablets to the same local network. A wired computer and Wi-Fi tablets can work together if devices can reach each other.
2. Start **Broadcast** in **Simulation** again. Choose the computer's network address for that network. The **This computer only** option cannot serve other devices.
3. Choose a panel, scan the QR code with the intended device and open the link in its browser. If the camera is unavailable, send **Copy link** privately to that device. Use **Let the device choose** to show the panel gallery instead.
4. Repeat for each screen. In a browser, tap the grid icon beside the panel name to see the device number and choose another panel. Match that number to the desktop device list. Switching the panel beside a connected device changes that screen alone.

Try the built-in **Flight** profile for this five-screen exercise. Each device needs just one browser tab.

| Screen | Panel | Try this |
| --- | --- | --- |
| Main tablet | Flight Deck | Switch between Flight, Ground and Views. |
| Wide display | Glareshield | Use the autopilot controls without leaving the main page. |
| Portrait phone | Approach Phone | Try the landing controls at arm's length. |
| Radio tablet | Radio Stack | Tap each side of a frequency rocker. Hold one side to repeat. |
| Upper tablet | Overhead | Operate a lighting switch and check its feedback. |

### Fit the screen

Rotate the device to match the panel. Tap the magnifying glass to enter adjustment mode. Touch controls are temporarily disabled so you can drag to pan and pinch to zoom. **Fit** shows the whole design, while **Fill** can crop the edges. Tap **Done** to resume input. Use the full-screen icon where supported. If the device sleeps, check its screen timeout settings. Browser wake lock may be unavailable on local HTTP.

If the labels are too small even in landscape, duplicate the panel in the editor, remove secondary controls and make the remaining ones larger. Move less frequent actions to a second page.

## Send real commands

1. Stop the simulation broadcast. Open the game's controls settings and find a harmless command, such as changing the camera. Check that pressing its key on your physical keyboard works.
2. Open **Shortcuts** in Touchdown. Select the camera row and record the same key. Review other assignments before using them.
3. Open **Broadcast**. In **Send keys to**, choose the running game. Click **Refresh** if you just opened it. On macOS, grant Accessibility permission to the application you're running when prompted. If you run from source, the application may be called Electron.
4. Choose the correct network, start broadcasting and scan the **new** code. Put the game window in front on the computer. Tap the camera button on a separate device. Check that the camera changes inside the game.
5. In a practice session, check a short tap, a hold and release, both rocker directions and a modifier combination. Confirm the game stops responding when you release a hold. Keep physical controls for tasks where a delayed release would matter.

A touch in the desktop list means the host received it. It does not prove the game accepted the key. Toggle lights start off each session and reflect activity on that control. A keyboard, joystick, in-game menu or automatic change can leave the light out of sync.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| QR code opens nothing | Make sure the broadcast is still running. Copy the current link into a browser on the host. If it works there, check the selected network address, guest Wi-Fi isolation, VPN routing and the application's private-network firewall permission. Keep the firewall enabled. |
| It says “Reconnecting” | Wake the host, check Wi-Fi and reopen the tab. A brief interruption may recover within the same broadcast. A restart, host lock or sleep ends the session. Start a new one and scan again. |
| I see the wrong panel | Open the grid icon on that device. Check its device number and change the matching row on the host. Only panels in the active profile are available. |
| Nothing happens after zooming | Tap **Done**. Adjustment mode disables touch input. |
| A control has no shortcut | Stop broadcasting. In **Shortcuts → Unassigned**, select the row and record a key. Check both sides of a rocker. Labels and standalone images are decorative. |
| Touchdown sees the tap but the game does nothing | Check the target isn't Simulation. Put the selected game in front, close chat and try the physical key. Select the game process instead of its launcher. After restarting the game, refresh the app list and select it again. |
| Only one program ignores input | Check macOS Accessibility permission or run the Windows game without elevation. Some titles require hardware input or restrict synthetic keys. Respect the game's rules. |
| A switch is lit when the game is off | Compare the real in-game state. If separate on and off commands exist, assign them explicitly. For a one-shot request, use **Button**. |
| A modifier affects another control | A held Shift, Ctrl, Alt or Command key can affect another simultaneous press, even from a different tablet. Release it before the next command. |
| I need to edit a live layout | Click **Stop broadcast**. Make the changes, check **Saved locally**, start a new broadcast and reconnect the devices. |

[Editor reference](editor.md) · [Back to the user guide](README.md)
