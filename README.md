# Financial Register Finder

A free browser extension. It finds the company behind a crypto or payment website and opens the official register where you can check its license.

Page with help, privacy policy and the list of registers: https://prifinance.com/registration/register-finder/

## What it does

- Finds company names, registration numbers and license numbers in the text of the open page
- Finds the regulators named there and links to 66 official registers
- Looks in the terms of use and other legal pages of the same site when you ask it to
- Reads the [license file](https://prifinance.com/registration/licenses-file/) of a site, if there is one

It does not rate firms. A copycat site can repeat the name and the number of a real firm, so compare the website in the register with the one you are on.

## Install from the files

1. Press Code, then Download ZIP, and unpack the file.
2. Open the list of extensions in your browser (Edge, Opera, Chrome or another browser built on Chromium).
3. Switch on developer mode, choose "Load unpacked" and select the folder.

## Privacy

The extension works only after you press its button and only on the open page. It connects to no server except the site you are on. It has no analytics and stores nothing.

Permissions: `activeTab` to read the open page after you press the button, `scripting` to run the code that reads it.

## Files

| File | What it is |
| --- | --- |
| `finder.js` | Finds names, numbers and regulators in plain text |
| `registers.js` | The list of registers and how each regulator is named on websites |
| `licensefile.js` | Checks a license file |
| `popup.html`, `popup.css`, `popup.js` | The window of the extension |

A register has moved or a regulator is missing? Open an issue or write to info.en@prifinance.com.

## License

MIT. Made by [Prifinance](https://prifinance.com/).
