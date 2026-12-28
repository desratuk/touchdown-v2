[User guide](README.md) · Dashboard workshop

# Build a live cockpit or race dashboard

A control can **send an action** and **show a reading**. The first asks the game to do something. The second tells you what happened, including changes made with a joystick or the controls in the game.

Try either project below with **Preview**. All readings in the screenshots are examples. You'll only need a running simulator for the [final connection check](#connect-your-dashboard).

## Follow a landing gear change

Open **Templates → X-Plane 12 → Add as new profile**. This gives you a copy to experiment with. Choose **Flight Deck → Fly** and select **Gear**.

![The Gear toggle has separate lower and raise commands and follows the gear handle reading](gear.png)

1. Look under **Actions**. **Turning on** sends **Lower gear** and **Turning off** sends **Raise gear**. Each action asks for a specific position.
2. Under **Live data**, look at **Status from**. The toggle follows **Gear handle down**. A pilot can move the handle before the wheels finish travelling.
3. Select the **Extension** readout. Its **Value to show** is **Gear extension**. Leave the unit as a percentage.
4. Click **Preview** and tap **Gear**. The demo moves the handle and wheels together. Under **Test a value**, select **Gear extension**, click **Set** and enter **45**. The readout should show 45 and the **Gear Down** lamp should be dark. Try **100**, then **Unavailable**.
5. Click **Reset** and open **Engine & gear**. Set just **Left gear extension** to **50**. Watch the left lamp go dark while the others stay lit. Each lamp uses its own reading.

![Engine and gear page with an RPM gauge, three gear lamps, extension readout and lever](engine.png)

The lamps light at 99% extension. They show travel only. A dash means the simulator hasn't supplied a usable reading. Some aircraft have no retractable gear or use their own systems. Always check indications in the simulator.

### Add the instruments to your own design

Return to **Edit panel**. Shift-click the three lamps and the readout in **Layers**, then click the bookmark with a plus beside **Layers**. Save the selection as **Gear indicators**. Open another page in the same profile, click **Saved parts** and choose **Gear indicators**. Drag the selected instruments into place. Each copy keeps its readings and can be edited independently.

On **Fly**, try the **HDG SEL** rotary in Preview. Tap either side for one step or drag the knob up and down. The knob changes the selected heading. The large **Heading** dial shows the aircraft's magnetic heading. On **Radio**, try **Swap** and watch the two COM 1 frequencies trade places.

### Aircraft-specific pages

Create or rename two pages on one panel, for example **Trainer** and **Airliner**. With X-Plane or Microsoft Flight Simulator selected as the profile data source, open **Rules**.

1. Click **Add rule**. Choose **Aircraft name**, enter **172** after **contains**, and choose **Trainer**.
2. Add a second rule for **A320** and **Airliner**. Click **Save rules**.
3. In **Preview**, click each rule in the right sidebar to test its destination. During a live broadcast use the aircraft name shown on the desktop to refine the text. Capital letters don't matter.

Put specific matches before broad ones. If several match at once, the first wins. A rule opens a page on this panel. It never sends a command. You can still choose a different tab by hand. Give each screen its own rules if you want several panels to adapt to the same aircraft.

## Build a race dash from scratch

The **iRacing** template below shows a complete race dashboard. In this exercise you'll build a smaller two-page version with your own fuel warning. You can [download the finished exercise](race-workshop.json) and choose **Import → Add as new profile** to compare it with your own.

![Race Engineer running with demo data, engine speed, current gear and driving controls](racing-tablet.png)

1. Click **+** beside the profile name. Name the new profile **My race dash**, click **Create** and choose **iRacing** under **Profile data source**. In **Panel settings**, name the panel **Driver**. Use the pencil on the first page tab to rename it **Race**.
2. Drag a **Gauge** onto the left of the canvas. Label it **RPM**. Under **Live data → Value to show**, choose **Engine speed**. Set **Minimum** to **0** and **Maximum** to **9000**, or use your car's range. Drag the corner handle until the dial is easy to read.
3. Drag a **Readout** beside it. Label it **Speed** and set **Value to show** to **Speed**. Add a second readout for **Current gear**.
4. Add a **Lamp** called **Low fuel**. Click **Add visual rule** under **Live data**. Set **When** to **Fuel remaining**, **is below**, **10**. Choose **Flash it** under **Then**. This reading is a percentage. Use **Fuel quantity** if you prefer litres.
5. Click **Preview**. Under **Test a value**, choose **Fuel remaining → Set**. Try **11**, **10**, then **9**. Only 9 should trigger the warning. Select **Unavailable** to see how the dashboard behaves when data stops. Click **Reset**, then **Edit panel**.

![My race dash with a tachometer, two readouts and a Low fuel rule set to flash below 10 percent](workshop.png)

To match the example exactly, enter the following numbers under **Layout** on a **1000 × 640** panel. Set the width and height first.

| Control | W | H | X | Y | Color |
| --- | ---: | ---: | ---: | ---: | --- |
| Low fuel | 952 | 104 | 24 | 24 | Amber |
| RPM | 464 | 464 | 24 | 152 | Red |
| Speed | 464 | 220 | 512 | 152 | Blue |
| Gear | 464 | 220 | 512 | 396 | White |

### Open pit controls automatically

1. Click **+** beside the page tabs and create **Pit Stop**. Add a **Readout** for **Requested fuel**, a **Lamp** with **Status from → Change left front**, and a **Timer** for the stop. The first two show what the crew has been asked to do. The stopwatch starts when you tap it.
2. Click **Rules → Add rule**. Set **On pit road = 1** and choose **Pit Stop**. Add **On pit road = 0** with **Race** as the destination. Click **Save rules**.

![The two page rules open Pit Stop on entry and Race on exit](rules.png)

3. In **Preview**, choose **On pit road** under **Test a value**. Click **On** to enter and **Off** to leave. Try selecting a page manually between changes. A rule acts when its condition becomes true. If you're holding a control, the page waits for you to let go.
4. Try the **iRacing** template's **Pit Stop** page to see a complete set of controls. A quick tap on **Clear All** cancels. Hold until it confirms to perform the action in the demo. To build your own guarded control, drag **Guarded**, assign a shortcut, then set **Hold to confirm**.

![Pit Stop with tyre selections, fuel requests, service controls and a stopwatch](pit.png)

The example shortcuts need [matching in-game assignments](games.md#iracing) for live use. A sent shortcut alone cannot tell you whether a service request was accepted.

## Fit a phone as well as a tablet

In **Preview**, choose a phone, then click **Rotate**. If controls look too small, create another panel in the same profile, set its dimensions to **420 × 800** and copy just the essential controls onto it. Use **Ctrl+C** and **Ctrl+V**, or **Command+C** and **Command+V** on a Mac. Group and resize the selection together. The original panel stays intact.

![A portrait phone layout with approach instruments and large touch controls](phone.png)

## Connect your dashboard

First try **Broadcast → Demo** on [two browser tabs or several devices](broadcast.md). For live readings, start the game and follow the [game setup steps](games.md#2-check-live-readings-with-controls-off) with keyboard output and direct commands off. Cross-check the instruments against the simulator. Enable one kind of control at a time, then test a harmless action in a practice session.

To share your finished layout, click **Export → This panel** or **This profile**. The [editor reference](editor.md#save-back-up-and-share) covers artwork, fonts and saved parts.
