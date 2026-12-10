# Crema Labels

## Put it online (free, GitHub Pages)
1. New public repo, e.g. `Crema-Labels`.
2. Upload all files from this folder (not the folder itself).
3. Settings > Pages > Deploy from a branch > main / root.
4. Open the https link in Chrome.

## Install on Android
Chrome menu (or the Install button) > Install app.

## Pair the XP-58IIB
- Android: pair in phone Bluetooth settings first (PIN is usually 0000 or 1234). In the app tap Connect printer and pick it. Needs an up-to-date Chrome.
- Windows laptop: pair in Bluetooth settings, then Connect printer and pick its COM port. If two appear, try the other one.
- If that fails: try Bluetooth Low Energy, then RawBT (free Android app), or System print.
- USB on Windows usually fails while the printer driver is installed; use System print there.

## Barcodes
- Turn on under Extras > Barcode. Each printed copy gets a new Code 128 number, logged under Labels > Barcode log.
- Codes are used up when issued, even if the print fails, so they are never reused.
- Needs 1 label across (or Along the roll). Give the label at least 30 mm of length.
- Each device keeps its own log. Export CSV, or Back up then Restore on one device to combine.
- Clearing Chrome's site data erases the log. Back up regularly.

## Notes
- Printable width is 48 mm on 58 mm paper.
- Shelf lives in the templates are placeholders. Set your own for each ingredient and save to My labels.
- Labels are stored on each device. Use Back up / Restore to copy them.
- After editing files, bump VERSION in sw.js, then reopen the app twice.
