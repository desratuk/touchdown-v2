[User guide](README.md) · Reference

# Desktop editor

![The Flight preset with panels, controls and layers on the left, the editable canvas in the middle and properties on the right](editor.png)

## Find your way around

| Area | What you can do |
| --- | --- |
| Top left | Pick a profile. Use the pencil to rename it or **+** to create a profile with one blank panel and page. |
| **Panels** | Choose the screen layout to edit. The number beside each panel is its page count. Use **+** to add a panel to this profile. |
| Tabs above the canvas | Switch pages, rename the active tab with its pencil, duplicate the page with the overlapping squares, or add a blank page with **+**. |
| **Controls** | Drag a type onto the panel or click to add it near the middle. Repeated clicks can stack items. |
| **Layers** | Select an item by name, even if another item covers it. |
| **Properties** | Edit the selected item's label, behavior, keys, appearance and layout. Scroll for lower sections. The header has duplicate and delete buttons. |
| Below the canvas | Click the dimensions to open panel settings. Toggle **Snap**, zoom in or out, or use **Fit** to reset the editor view. |
| Top right | Check save status, undo or redo, audit **Shortcuts**, try **Preview**, or **Broadcast** the selected profile. |
| Bottom left | **Import** adds profiles from a file. **Export** saves a copy of all profiles. |

To delete a profile or page, use its pencil and then the trash icon. To delete a panel, open **Panel settings → Delete panel**. The last remaining profile, panel in a profile, or page in a panel cannot be removed. Create a replacement first. Use **Undo** immediately if you remove the wrong item.

## Choose a behavior

| Behavior | Set these fields | What happens on the device |
| --- | --- | --- |
| **Button** | Shortcut | One short press per tap, even if you keep touching it. Good for a camera or a menu. |
| **Hold** | Shortcut | Keys remain down until release. Useful for push-to-talk. Sliding your finger off still holds the key until you lift it. |
| **Toggle** | Turning on, optional Turning off | Sends one short press per change and remembers its last position. If the off field is empty, both directions use the on shortcut. It does not hold a key down continuously. |
| **Rocker** | Minus side and Plus side | A tap sends one step. Holding a side starts repeating after 0.4 seconds. Assign each direction separately. |
| **Label** | Text, color, optional icon | A short label makes a heading. At 88 design units high or taller, it creates a titled section behind the controls. Moving the section leaves the controls in place. |
| **Image** | Choose image | Displays artwork. To make the picture trigger a key, change its behavior to Button, Hold or Toggle and assign a shortcut. |

Changing **Behavior** lets you reuse an existing control. Check the new key fields afterwards, especially when changing between one and two actions.

## Assign and check keys

- **Record a combination.** Click a key field. Hold the modifiers, press the main key once, then let go. For Shift alone, press and release Shift. Click away to cancel recording.
- **Use the on-screen keyboard.** Click the keyboard icon beside a field. Click keys to include or remove them. The selected keys form one simultaneous combination of up to eight keys. Close the picker with ×. Use the × next to the shortcut field to clear the whole binding.
- **Match physical keys.** The number row and numeric keypad have separate keys. Left and right modifiers share a binding. If the displayed punctuation differs from your keyboard layout, record the physical key you use in the game and test it.
- **Find a binding.** Open **Shortcuts**. Search by label, panel, page or key. **Reused** shows the same combination assigned more than once. **Unassigned** finds missing keys. A toggle with one valid on command and a blank off command is complete. Select a result to edit it.
- **Use game macros.** Touchdown sends a key combination. For a sequence that the game supports as a macro, create it in the game first and bind its activation key in Touchdown. See the [iRacing example](more-panels.md#example-for-iracing).

## Design for touch

1. **Pick the shape first.** Click the dimensions below the canvas. Choose a width and height between 320 and 2400 each. For example, try 1000 × 640 for a landscape tablet or 420 × 800 for a phone. Changing dimensions scales the positions and sizes on every page of that panel. Use **Duplicate panel** first if you want both shapes.
2. **Arrange the controls.** Drag an item to move it. Drag the bottom-right handle to resize. **Snap** aligns dragging and resizing to an eight-unit grid. For exact values, use **Layout**. X and Y measure the top-left position, W and H the size. The minimum is 32 × 32. Growing an item near an edge can move it inward.
3. **Check the shape.** A tall rocker stacks + above −. A wide rocker places them side by side. Small controls can hide labels or icons. Leave gaps between actions and give frequently used controls more room. Test on the smallest intended screen at your normal seating distance.
4. **Adjust layers.** Select a covered item from **Layers**. **Forward** and **Back** move the selected item one place at a time. Labels render behind the interactive controls. Avoid putting a decorative image over a button's touch area.
5. **Style the panel.** Change the background in panel settings. Select a control and choose a swatch, use the color picker or type a six-digit hex value such as `#5ce5bc`. Use text and symbols as well as color. Search **Icon** by name. Clear the search to see the **No icon** option.
6. **Bring in artwork.** Use PNG, JPEG or WebP up to 5 MiB per file. Choose a picture in the control's **Image** section to replace its icon. **Remove** brings the icon back. Dropping a file onto the canvas makes a separate image layer. See the [image button exercise](more-panels.md#make-a-custom-image-button).

## Keyboard shortcuts in the editor

Click the canvas item first and leave any text or number field. On Mac, use Command where the table shows Ctrl.

| Action | Keys |
| --- | --- |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z |
| Duplicate selected control | Ctrl+D |
| Nudge by one unit | Arrow keys |
| Nudge by eight units | Shift + arrow keys |
| Delete selected control | Backspace or Delete |
| Clear selection | Escape |

## Save, back up and share

Edits save on the computer. Finish editing a field by clicking outside it, then check **Saved locally**. If the window is narrow and the status is hidden, widen it. Undo retains up to 50 edits in the current session. Closing the app clears that history.

- **Make a backup.** Click **Export**, choose a filename such as `Rig-before-resize.json` and save it somewhere separate. The file contains every profile, shortcut and embedded picture. It does not include live switch positions, connected devices or a broadcast link.
- **Move to another computer.** Copy the JSON file. In Touchdown on the other computer, click **Import** and choose the file. Select the imported profile and verify its shortcuts and local target app.
- **Restore a previous layout.** Import adds independent copies, even if the names match. Rename the imported profile with the pencil, check it in Preview and only then decide which copy to keep. A mistaken import can be undone in one step.
- **Share carefully.** Review all profiles and artwork before sending an export to someone. There is no single-panel export. Only import files from trusted sources, then check **Shortcuts** before targeting a real app.
- **Recover from a size error.** The complete saved workspace is limited to 32 MiB. Embedded pictures take more space than their original files. Undo a large import or replace oversized pictures with smaller versions until the save succeeds. Importing the same file repeatedly consumes space.

[Start a panel from scratch](first-panel.md) · [Connection and input troubleshooting](broadcast.md#troubleshooting)
