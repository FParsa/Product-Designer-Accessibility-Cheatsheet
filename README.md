# Accessibility Reference for product designers

A small web app for reviewing interfaces for accessibility. It has three working tools and the standards behind them, set out for designers rather than for auditors.

![Contrast checker](docs/contrast-checker.png)

## Tools

- **Contrast checker.** Tests a text and surface pair against WCAG 2.x AA, AAA, the 3:1 UI rule and APCA Bronze, at the text size you pick. When a pair fails, it suggests the nearest text colour that passes, keeping the same hue. The URL keeps the pair, so you can paste a link into a review comment.
- **Vision simulator.** Shows a sample status card, or your own screenshot, under eight vision conditions. Colour vision uses the Machado, Oliveira and Fernandes (2009) matrices, applied in linear RGB. Screenshots stay in the browser and are never uploaded.
- **Review checklist.** 28 checks to run before handoff, grouped and tagged with WCAG success criteria. Progress is saved in the browser, and you can copy the list as Markdown into a ticket or pull request.

## Reference

WCAG principles, levels and versions · APCA and the Lc ladder · regional law (Canada, Australia, UK, EU) · the standards compared · redlined UI patterns · people and needs · ARIA patterns with live demos · keyboard · voice · motion and interaction · cognition · numbers to know.

![Redlined UI patterns](docs/on-real-ui.png)

## Design decisions

- **Type.** Atkinson Hyperlegible Next and Mono, from the Braille Institute. They were drawn so that similar letters are easy to tell apart, which suits a tool about legibility.
- **Colour.** One graphite ramp and a single magenta accent, taken from the colour of redline markup. Pass and fail always show a symbol and a word as well as a colour.
- **Live numbers.** Every ratio and Lc value on the page is calculated in the browser from the real formulas (WCAG 2.x relative luminance, and APCA 0.0.98G-4g). None are typed in by hand.
- **Accessible itself.** Skip link, landmarks, visible focus, full keyboard operation, a live region that reads out checker results, reduced-motion support, and every text pair meets at least AA.

## Run it

Open `index.html` in a browser. There is no build step and nothing to install; only the fonts load from Google Fonts.

To publish it, turn on GitHub Pages in **Settings → Pages**, choose **Deploy from a branch**, then select `main` and `/ (root)`.

## Sources

[WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [APCA](https://git.apcacontrast.com/documentation/APCA_in_a_Nutshell) · [Machado et al. 2009](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html) · [IAAP CPACC](https://www.accessibilityassociation.org/s/certified-professional)

This is a summary of public standards as of December 2026, written for design review. It is not legal advice; check legal scope with counsel.
