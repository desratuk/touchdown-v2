[User guide](README.md) · Tutorial 2 of 3

# Build a multi-screen setup

Start with the [landing panel](first-panel.md). You'll keep common controls in the same place across two pages, put the radio on a second screen and learn how to adapt a racing preset. You can also [import the finished flight example](README.md#try-the-finished-example) and follow along without recreating it.

## Keep Brakes and View within reach

The pilot needs **Flaps** on approach and **Taxi lights** on the ground. Both pages need **Brakes** and **View**. Duplicating a page keeps those two controls exactly where your hand expects them.

1. Open **Pilot → Landing**. Click the overlapping squares beside the page tabs, labelled **Duplicate page** when you hover. The new tab opens.
2. Click the pencil on the new tab, rename it **Ground** and save. The **+** beside these tabs creates a blank page instead.
3. Select **Approach** in **Layers** and change the label to **Taxi**.
4. Select **Gear** and rename it **Taxi lights**. Click **Turning on**, hold Shift, tap L and release Shift. Leave **Turning off** empty. Change the icon to *flashlight*.
5. Select **Flaps** and change its label to **Trim**. Record J under **Minus side** and K under **Plus side**. Choose the *arrow up down* icon.
6. Leave **Brakes** and **View** alone. Switch between the two tabs to check the top row changes and the bottom row stays in place.

**Copies are independent.** If you rebind Brakes on one page, change the other copy too. A copied toggle also has its own light. For a single shared switch across tablets, have both devices view the same control on the same page.

## Make a portrait radio panel

![Comms panel with Transmit, Frequency and Swap arranged vertically and the Frequency rocker selected](comms.png)

1. Stay in the same profile. Click **+** beside **Panels** on the left and name the new panel **Comms**.
2. Click the dimensions below the canvas. Change the width to **400** and the height to **600**. Rename the first page **Radio** with its pencil.
3. Add the following items. All four use **X = 24** and **W = 352**. Set W and H before X and Y. Scroll down in **Properties** to find **Layout**.

| Type | Label | Keys | Color and icon | H | Y |
| --- | --- | --- | --- | ---: | ---: |
| Label | Radio | None | White, no icon | 48 | 16 |
| Hold | Transmit | T | Mint, *mic* | 176 | 80 |
| Rocker | Frequency | − sends the minus key, + sends the equals key | Amber, *radio* | 136 | 280 |
| Button | Swap | X | White, *arrow left right* | 136 | 440 |

Use the two keys immediately to the right of 0 on a US keyboard for this exercise. The + symbol on the rocker simply identifies the increase side. Bind whatever key your simulator uses to increase frequency.

Click **Preview**. Hold **Transmit** and let go. It should light only while you are pressing it. Check both sides of **Frequency**, then **Swap**. This keyboard-only example sends tuning commands. For live COM 1 values, try the **Radio** page in either [flight template](games.md).
Click **Edit panel**, then **Shortcuts**. Choose **Reused**. In the completed example, Brakes and View appear on both pages by design. Choose **Unassigned** to catch empty fields, including one missing side of a rocker.

![Shortcut list with the same Brakes and View bindings flagged on Landing and Ground](shortcuts.png)

You now have a tablet layout and a phone layout in one profile. [Test them in two browser tabs](broadcast.md#test-on-one-computer) before setting up your devices.

## Adapt the racing preset for a pit stop

This exercise uses the built-in **Racing** profile. It is separate from the downloadable flight example.

1. Choose **Racing → Race Control**. Click the dimensions, then **Duplicate panel**. Open the copy's settings and rename it **Pit Wall**. You can now experiment while keeping the original intact.
2. Select **Pit Stop**. The bottom row contains **Open**, **Up**, **Down**, **Less**, **More** and **Confirm**. Look up the pit menu bindings in your game. Record each one in the corresponding control's **Shortcut** field.
3. Assign **Fuel Load** to your game's decrease and increase commands. A rocker repeats when held. If you need exactly one step per tap, use two **Button** controls instead.
4. Match **Tyres** to the action your game offers. If the same key alternates between requesting and cancelling tyres, keep **Toggle**. If it always requests tyres, change **Behavior** to **Button** and recheck the shortcut. This avoids a light that suggests a second tap cancelled the request.
5. During a **Demo** broadcast, open **Pit Wall → Pit Stop** on a tablet and **Button Box → Drive** on a phone. Check the phone stays on Drive when the tablet changes pages.
6. For a live session, test in practice while stationary. Open the game's pit menu and verify each change there. The **Reused** filter may flag many keys shared with the original panel you duplicated.

### Example for iRacing

You can use the game's own [pit macros](https://support.iracing.com/support/solutions/articles/31000170165-pit-macros-chat-commands) with Touchdown today. In iRacing, configure a macro containing `#t$` to request all tyres and bind it to an unused key. In Touchdown, set the **Tyres** control to **Button** and assign that same key. In a practice session, check the tyre selections in the game after one tap. The macro text lives in iRacing. Touchdown sends the key you assigned to it.

## Make a custom image button

Try this on **View** in the flight example or **Open** on the pit panel.

1. Select the existing button. Under **Appearance → Image**, click **Choose image** and select a small PNG, JPEG or WebP. A transparent PNG works well for a white symbol on a dark button.
2. Keep a short text label. Preview the control and verify the shortcut is unchanged.
3. Use **Replace** to try another picture or **Remove** to reveal the original icon again.

Dragging a picture file onto the canvas creates a separate decorative **Image** layer. To make that layer interactive, select it in **Layers**, change **Behavior** to **Button**, give it a label and assign a shortcut. To keep artwork behind controls, use **Back** in **Layout** and check that all buttons respond in Preview.

[Continue to broadcasting and testing →](broadcast.md)
