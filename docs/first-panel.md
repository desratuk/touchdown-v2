[User guide](README.md) · Tutorial 1 of 3

# Build a landing panel

Make a landscape panel with a gear switch, a two-way flaps rocker, a brake you hold down and a camera button. You can complete this exercise without a game or tablet. Allow about 10 minutes.

![The finished Pilot panel with Flaps selected and both shortcut fields visible](pilot.png)

## 1. Start with a blank panel

1. At the top left, click **+** beside the profile name and pencil. This is the **New profile** button. Enter **Training Rig** and click **Create**. If you imported the finished example, name yours **My Rig** so you can tell them apart.
2. You already have **Panel 1** and **Page 1**. Click the dimensions at the bottom left of the canvas to open **Panel settings**.
3. Change **Panel name** to **Pilot**, **Width** to **600** and **Height** to **400**. Click outside each field to apply it. Leave the dark background as it is.
4. Click the pencil on the active **Page 1** tab. Enter **Landing** and click **Save**.

The bottom bar should now show **600 × 400**. These numbers set the shape of your design. The tablet will scale it to the available space.

## 2. Build the gear switch

1. Drag **Toggle** from **Components** onto the upper left of the panel. A mint outline shows which item is selected. If you lose the selection, click the item or its name in **Layers**.
2. In **Properties**, change **Label** to **Gear** and press Enter.
3. Under **Actions**, click the **Turning on** field and press **G**. Leave **Turning off** empty so both directions send G. This suits a game with one command for raising and lowering the gear.
4. Under **Appearance**, choose **Mint**. Open **Icon**, search for *plane landing* and select the matching symbol.
5. Scroll down to **Layout**. Set **W** to **264**, **H** to **128**, **X** to **24** and **Y** to **80**. X measures from the left edge and Y from the top. Apply each value by clicking outside the field.

If your game has separate commands for gear up and gear down, put the second shortcut in **Turning off**. The switch starts off at the beginning of a broadcast. Its light tracks your taps, so check the actual gear position in the simulator.

## 3. Add the other controls

Drag each item onto the canvas and edit it in **Properties**. For a quick layout, drag the mint corner handle to resize. To match the example exactly, use the table below. Set width and height before position so the whole control fits.

| Drag this | Label | Keys | Color | Icon to search for |
| --- | --- | --- | --- | --- |
| Rocker | Flaps | **Minus side** F6, **Plus side** F7 | Amber | chevrons up down |
| Hold | Brakes | **Shortcut** period (.) | Red | octagon |
| Button | View | **Shortcut** V | White | camera |
| Label | Approach | None | White | No icon |

| Item | W | H | X | Y |
| --- | ---: | ---: | ---: | ---: |
| Approach | 552 | 48 | 24 | 16 |
| Gear | 264 | 128 | 24 | 80 |
| Flaps | 264 | 128 | 312 | 80 |
| Brakes | 264 | 144 | 24 | 232 |
| View | 264 | 144 | 312 | 232 |

**If F6 changes the computer's volume or brightness**, click the keyboard icon next to the shortcut field. Select F6 on the on-screen keyboard and close the picker. Repeat for F7. The small × beside a binding clears it.

## 4. Check your work

Click **Preview**. This only exercises the layout on your computer. Look at the right sidebar for the shortcut each control would use.

| Try this | Expected result |
| --- | --- |
| Click Gear twice | The lever changes position on each click. Both clicks show G. |
| Click the − and + halves of Flaps | The sidebar shows F6 and F7 respectively. Click the halves themselves, below the title. |
| Hold Brakes, then release | The button lights while pressed and goes dark on release. |
| Click View | The sidebar shows V. |
| Click Approach | The heading sends nothing. |

Click **Edit panel**. Open **Shortcuts** and select **Unassigned**. There should be no matching controls in this profile. If a row appears, select it to jump to the control and set its missing key.

Wait for **Saved locally**. To keep a separate backup, click **Export → Entire workspace → Export** and save the JSON file. To export just the tutorial, choose **This profile**.

Next, [add a second page and a phone panel](more-panels.md) or [try your first panel on a tablet](broadcast.md).
