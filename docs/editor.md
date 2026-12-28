[User guide](README.md) · Reference

# Desktop editor

![The desktop editor with panels, components and layers on the left, the canvas in the middle and properties on the right](editor.png)

New to Touchdown? Start with the [cockpit walkthrough](cockpit.md) and come back here to look things up.

## Find your way around

| Area | What you can do |
| --- | --- |
| Top left | Pick a profile. Use the pencil to rename it or **+** to create one with a blank panel and page. |
| **Profile data source** | Choose the simulator this profile works with. |
| **Panels** | Choose the screen layout to edit. The number beside each panel is its page count. **+** adds a panel. |
| **Components** | Drag one onto the panel, or click to add it near the middle. Repeated clicks stack items. |
| **Layers** | Select an item by name, even if another item covers it. The two bookmark icons save and insert [reusable parts](#save-parts-to-reuse). |
| Bottom left | **Import** adds profiles or a panel from a file. **Export** saves a file to share or keep. |
| Tabs above the canvas | Switch pages, rename the active one with its pencil, duplicate it with the overlapping squares, or add a page with **+**. **Rules** sets automatic page changes. |
| Below the canvas | Click the dimensions to open **Panel settings**. Toggle **Snap**, zoom, or use **Fit** to reset the view. |
| **Properties** | Edit whatever is selected. Scroll for lower sections. With nothing selected, this area shows **Panel settings**. |
| Top right | Open the offline guide with **?**, undo or redo, browse **Templates**, check **Shortcuts**, try **Preview** or start a **Broadcast**. |

To delete a profile or page, use its pencil and then the trash icon. To delete a panel, open **Panel settings → Delete panel**. You cannot remove the last profile, the last panel in a profile or the last page in a panel. Use **Undo** if you remove the wrong item.

## Choose a data source

**Profile data source** decides which live readings and direct commands you can pick. It applies to every panel in the profile.

| Source | Live readings | Direct commands |
| --- | :---: | :---: |
| Keyboard only | No | No |
| X-Plane 12 | Yes | Yes |
| Microsoft Flight Simulator | Yes | Yes |
| iRacing | Yes | No |
| SimHub | Yes | No |

The canvas shows sample data while you edit. Live readings arrive when you start a live broadcast. See [Connect a simulator](games.md) for setup and the full list of readings.

If you change the source later, your existing choices stay in place. Any that the new source lacks are marked **Unavailable**, so check each control.

## Choose a component

To change a control's type, select it and open **Behavior**. Check its actions and live data afterwards, because settings the new type cannot use are removed.

| Component | What it does |
| --- | --- |
| **Button** | Sends one short press per tap, even if you keep touching it. |
| **Hold** | Keeps a shortcut pressed until you lift your finger, which suits push-to-talk. A direct command runs once per touch. |
| **Toggle** | Sends one short press each time you switch it. If **Turning off** is empty, both directions use **Turning on**. |
| **Rocker** | Sends one step per tap on either side. Repeats after 0.4 seconds if held. |
| **Rotary** | Tap a side to step, hold it to repeat, or drag up and down on the knob. |
| **Slider** | Tap an end to step, hold it to repeat, or drag up and down on the track. |
| **Switch** | Selects one of three positions. Each has its own action. |
| **Guarded** | Acts once after you hold it for the set time. Letting go early cancels it. |
| **Gauge** | Shows a live reading on a dial. |
| **Readout** | Shows a live reading as digits. |
| **Lamp** | Lights up from a live reading or a visual rule. |
| **Timer** | Runs a stopwatch with start, pause and reset. |
| **Label** | Adds a heading. At 88 units high or taller, it becomes a titled section behind the controls. Moving it leaves the controls in place. |
| **Image** | Shows your own artwork. To make a picture work as a control, change its behavior to **Button**, **Hold**, **Toggle** or **Guarded**. |

### Details worth knowing

- **Rotary and slider** send steps. Without a live reading, they cannot show the real position. Link **Value to show** if your source has a matching reading.
- **Switch** remembers the last position you tapped. Moving the switch in the game does not update it. Left, centre and right become down, centre and up when the switch is tall.
- **Guarded** has a **Hold to confirm** slider from 0.35 to 3 seconds. The default is 0.9 seconds.
- **Timer** needs no shortcut or data source. Every device showing the same timer shares its time. The time clears when the broadcast stops.
- **Toggle** without a live reading remembers your last tap. With **Status from** set, it follows the simulator and needs live data to respond.

## Set up actions

Controls that act have an **Actions** section. Toggles, rockers, rotaries, sliders and switches have a separate action for each direction or position.

### Direct command or keyboard shortcut

For X-Plane and Flight Simulator, each action has a menu where you can choose **Keyboard shortcut** or one of the **Simulator commands**.

- A **shortcut** presses keys on the computer. The game needs the same keys assigned and must be the window in front.
- A **direct command** goes straight to the simulator and needs no key assignment. It replaces any shortcut on that action. If the command fails, no shortcut is sent.

You can mix both on one panel. For iRacing, SimHub and **Keyboard only**, all actions use shortcuts.

### Record and check shortcuts

- **Record a combination.** Click the shortcut field, hold the modifiers and press the main key once. To use Shift alone, press and release Shift. Click away to cancel.
- **Pick keys on screen.** Click the keyboard icon and choose up to eight keys. They are pressed together. Close the picker with **×**. The **×** beside the shortcut field clears the whole shortcut.
- **Match physical keys.** The number row and numeric keypad are separate. Left and right modifiers count as the same key. If the punctuation shown differs from your keyboard, record the physical key you use in the game.
- **Find an action.** Open **Shortcuts** and search by label, panel, page or key. **Reused** finds actions assigned more than once. **Unassigned** finds missing ones. Select a row to edit it.
- **Use game macros.** For a sequence of actions, create a macro in the game and bind its key in Touchdown. See the [iRacing example](more-panels.md#example-for-iracing).

## Show live data

Choose a data source for the profile, then open **Live data** on a control.

- **Value to show** appears on gauges, readouts, rotaries and sliders. You can change the unit text and decimals. Gauges and sliders also have a minimum and maximum. Changing the unit text does not convert the value.
- **Status from** appears on lamps, buttons, holds, toggles, switches and guarded controls. The control lights when the reading is above 0. Gear extension readings light from 99% and indicate travel only.

A dash means no reading is available.

### Change how a control looks

A **visual rule** changes one control when a reading meets a condition.

1. Select the control and click **Add visual rule** under **Live data**.
2. Under **When**, choose a reading and set the condition.
3. Under **Then**, choose **Light it up**, **Flash it** or **Hide it**.

Each control can have one visual rule. If a rule hides a control during a press, Touchdown releases held keys and cancels any pending hold-to-confirm action. If a lamp's rule lights or flashes it, that rule replaces **Status from**.

### Change pages automatically

**Page rules** open a page when a reading meets a condition. You need a data source and at least two pages.

1. Click **Rules** above the canvas, then **Add rule**.
2. Choose the reading, condition and page to open. For on and off readings, use 1 for on and 0 for off.
3. Use the up arrow to move a rule earlier. If several become true together, the first one wins.
4. Click **Save rules**.

Each panel can have up to 16 page rules. A rule acts when its condition becomes true, so you can still change pages by hand. If you are holding a control, the page waits until you let go. Add a second rule if you want to return to the first page afterwards.

**Match an aircraft.** With X-Plane or Flight Simulator, choose **Aircraft name** and type part of the name, such as `172`. Capital letters do not matter. The page opens when a matching aircraft loads or when you open the panel without a specific page in your link. **Broadcast** shows the current aircraft's name.

## Style a panel

Click the dimensions below the canvas to open **Panel settings**.

- **Theme.** Choose **Graphite**, **Night** or **Paper**. This also resets the background color, so choose the theme first. **Night** dims the control colors.
- **Lettering.** Choose **Inter**, **Monospace**, **Condensed** or **Serif**. Use **Import font** to add a WOFF2 file up to 2 MB. The font is included when you export, so only use one you have permission to share. **Remove custom font** brings the choices back.
- **Background.** Pick a color or add a **Background image**. The image appears on every page of the panel.

For one control, use **Appearance** to set its color, icon or image. Type a six-digit color such as `#5ce5bc` for an exact match. Search **Icon** by name, or clear the search to find **No icon**. A control's image replaces its icon.

Images can be PNG, JPEG or WebP, up to 5 MB each. Dropping a file onto the canvas adds it as a separate image. See the [image button exercise](more-panels.md#make-a-custom-image-button).

### Put touch zones over artwork

Use this when your background image already shows the buttons.

1. Add the picture with **Background image**.
2. Place a **Button**, **Hold**, **Toggle** or **Guarded** control over a button in the picture.
3. Give it a clear label. You can find it by that name in **Layers**, and screen readers announce it.
4. Set its action, then tick **Invisible touch zone** under **Appearance**.

The dashed outline shows only in the editor. On the device, the zone glows while it is pressed or lit.

## Arrange controls

### Set the size

Set the panel's width and height between 320 and 2400. Try 1000 × 640 for a landscape tablet or 420 × 800 for a portrait phone. Resizing scales the controls on every page, so use **Duplicate panel** first if you want to keep both shapes.

Drag a control to move it, or drag its bottom-right handle to resize it. **Snap** uses an eight-unit grid. For exact numbers, use **Layout**. The smallest control is 32 × 32. Small controls can hide their labels or icons, so test on your smallest screen.

### Select several controls

Shift-click controls on the canvas or in **Layers**. You can then move, resize, duplicate or delete them together.

- **Align** lines up the left, right, top or bottom edges, or the centres.
- **Distribute** makes even gaps **Across** or **Down**. Select at least three controls and leave enough room between the outer two.
- **Group** makes one click select them all. Alt-click to select a single member. **Ungroup** separates them.

### Copy, lock and layer

- **Copy** with Ctrl+C and paste with Ctrl+V. You can paste onto another page, panel or profile. A selection too large for the panel shrinks to fit. Copies are independent of the original.
- **Lock** with the padlock in **Properties**. This prevents moving, editing and deleting in the editor. The control still works on your devices. Copies start unlocked.
- **Layer** with **Forward** and **Back** under **Layout**. Labels stay behind other controls. An image in front of a button blocks its touches.

### Save parts to reuse

The two bookmark icons beside **Layers** work together.

1. Select one or more controls and click the bookmark with a **plus** (**Save selection as a reusable part**). Name the part.
2. Go to any page and click the **book with a bookmark** (**Saved parts**). Click the part's name to insert it.

Each insert is an independent copy. Changing it leaves the saved part and other copies alone. Use the pencil in **Saved parts** to rename or delete a part. If a part came from another data source, check its actions and readings after inserting it.

## Try it in Preview

Click **Preview** to use the panel with example data. Nothing is sent to a game. Click **Edit panel** to return.

| Section | What it does |
| --- | --- |
| **Last action** | Shows the shortcut or command for the control you just used. |
| **Device** | Shows the panel at a typical iPad, iPad mini, iPhone, Android tablet or Android phone size. **Rotate** turns the device. **Fit** fills the editor. |
| **Demo data** | Pauses or resumes the changing example values. |
| **Test a value** | Choose a reading, then keep **Demo**, set your own value or choose **Unavailable**. **Reset** returns every reading to the demo. |
| **Rules** | Lists the panel's page rules and the current page's visual rules. Select one to trigger it. |

Preview cannot check your game's key assignments or connection. Use [Broadcast and test](broadcast.md) for that.

## Keyboard shortcuts in the editor

Click the canvas first so you are not typing in a field. On a Mac, use Command instead of Ctrl and Option instead of Alt.

| Action | Keys |
| --- | --- |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z |
| Select everything on the page | Ctrl+A |
| Add or remove from the selection | Shift-click |
| Select one member of a group | Alt-click |
| Copy / paste | Ctrl+C / Ctrl+V |
| Duplicate | Ctrl+D |
| Group / ungroup | Ctrl+G / Ctrl+Shift+G |
| Move by one unit | Arrow keys |
| Move by eight units | Shift + arrow keys |
| Delete | Backspace or Delete |
| Clear the selection | Escape |

## Save, back up and share

Edits save on the computer. Click outside a field to finish editing it, then check for **Saved locally**. Widen the window if you cannot see the status. Undo keeps up to 50 changes, or fewer in a very large workspace. Closing the app clears that history.

### Export

Click **Export** and choose what to include.

| Choice | Use it to |
| --- | --- |
| **This panel** | Share the open panel with all its pages. |
| **This profile** | Share all the panels in the open profile. |
| **Entire workspace** | Back up every profile and your saved parts. |

The file includes layouts, actions, images and fonts. Check that you are happy to share all of them. Connected devices, broadcast links and current switch positions are left out.

### Import

1. Click **Import** and choose a Touchdown file. Only open files from people you trust.
2. Choose a profile on the left and look through its panels.
3. Choose how to add it.
   - **Add panel to…** adds the panel on show to your open profile. Both must use the same data source.
   - **Add as new profile** or **Add this profile** adds the chosen profile.
   - **Add all profiles** appears when the file has more than one. It also adds any saved parts. With a single profile, **Add as new profile** also imports its saved parts.
4. Open **Shortcuts** and check the actions against your own game before using them.

Your existing profiles stay as they are. Importing the same file twice creates two copies. **Templates** uses the same steps with ready-made panels.

### If the workspace is too large

The workspace can hold up to 32 MB, including images and fonts. If a change would exceed that, Touchdown cancels it. Use smaller images, or export a profile you no longer need and then delete it.

[Cockpit walkthrough](cockpit.md) · [Connect a simulator](games.md) · [Start a panel from scratch](first-panel.md) · [Connection and input troubleshooting](broadcast.md#troubleshooting)
