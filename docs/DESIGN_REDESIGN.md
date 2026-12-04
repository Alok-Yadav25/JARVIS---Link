# Video dashboard redesign

Implemented locally on 26 November 2026. No deployment was performed. Existing free-host build configuration remains available in DEPLOY.md.

## Reference and result

The supplied `voice assistant.mp4` is 1800 × 1350 at 60 fps, approximately 10.28 seconds. Home, voice, and chat were inspected at multiple frames. The reconstruction uses a 390 × 844 inner phone layout, dark device frame, orange/red textured gradients, rounded cards/composers, measured spacing, and the visible reference copy. The molten orb uses a compact silent 60 fps crop of the user-supplied video (approximately 130 KB), with a poster fallback and reduced-motion pause.

![Reconstructed three-screen layout](screenshots/redesign-all.png)

[Animation recording](demo/redesigned-reference.webm) · [Home](screenshots/redesign-home.png) · [Voice](screenshots/redesign-voice.png) · [Chat](screenshots/redesign-chat.png) · [Live mobile](screenshots/redesign-mobile.png) · [Source video overview](design-reference/video-overview.jpg)

## Use

Run the normal local setup from README.md. The root page is the working assistant. The top-right menu opens Devices, Activity, Settings, pairing, and the reference preview. Close chat returns to the home controls. Emergency stop remains available in the live application.

Open `http://127.0.0.1:5173/?showcase=1` for the reference preview. All screens, individual screen selectors, and Play video layout reproduce the triptych, camera zoom/transitions, and progressive chat reveal. Live assistant exits the preview. All sample content is separated from command history and does not submit commands.

## Live behavior and deliberate differences

- The exact visible model label, **Opus 4.8**, and **AlphaRaptor.sh** conversation appear in the labeled reference preview. Live mode displays **Groq**, the provider implemented by the existing backend, and actual tool responses. The preview does not add trading, autonomous deployment, or a new model integration.
- Home suggestion cards prefill text; the user submits explicitly. Pairing and approvals continue to use the existing encrypted workflow.
- Live headers use a subtle backing and live user bubbles use deeper orange so text remains readable. Utility screens retain dark and daylight options in the new warm palette.
- Live layouts fill the viewport on phones, tablets, laptops and desktops; simulated phone hardware is confined to the reference preview. Native mobile browsers use their own status bar and safe areas. Short and landscape screens receive smaller cards and repositioned voice controls to prevent overlap.
- Reduced motion pauses the orb and removes camera transitions. The app shell cache version is updated; same-origin orb media can be cached, while commands, audio and results are excluded.

## Fidelity limits

This is a close reconstruction, not a verified pixel-for-pixel copy. The original editable design, exact font files, complete logo vectors and animation project were not supplied. The logo and backgrounds are recreated in SVG/CSS; system font rendering and the looping orb segment can differ from the compressed reference. The third suggestion card is clipped in the source; its full wording was inferred as “Audit DeFi protocols.” The visible reference wording is otherwise preserved.

## Validation

The browser suite covers the real encrypted pair → command → deny → panic → revoke sequence, desktop/mobile navigation, offline honesty, all three reference views, automatic scene changes without submitted commands, reduced-motion playback, and automated WCAG A/AA checks for the live home, voice, chat, utility and approval screens. These automated checks do not replace physical-phone, screen-reader or Windows hardware validation. Current run counts are recorded in validation.json.

## Recommendations

For closer pixel matching, provide the original font and design/animation files. Before deployment, test the app on the intended phone with actual microphone permissions and a paired Windows laptop. Keep the reference conversation labeled; replacing real status with the video's sample deployment confirmation would misrepresent execution.

## Responsive follow-up

The warm gradients, grain texture, rounded panels, orb video, input controls, and view transitions now use each device’s full browser window. The live application no longer scales a 390 px phone mockup on laptops and desktops. The measured reference preview is preserved separately.

- Phones retain the original stacked layout.
- Portrait tablets use larger cards and an inset composer.
- Laptops and desktops place the headline/prompts beside the composer, center the voice experience, and use wider conversation feeds and settings grids.
- Shallow landscape windows rearrange voice content and controls; notifications stay clear of the microphone.
- Changing the window size preserves drafts, conversation state, and orb playback. Reduced motion remains supported.

[Phone](screenshots/responsive-phone.png) · [Tablet](screenshots/responsive-tablet.png) · [Laptop](screenshots/responsive-laptop.png) · [Desktop](screenshots/responsive-desktop.png) · [Desktop voice](screenshots/responsive-desktop-voice.png) · [Desktop chat](screenshots/responsive-desktop-chat.png)

Responsive browser checks cover 320 × 568, 390 × 844, 568 × 320, 844 × 390, 768 × 1024, 1024 × 600, 1366 × 768 and 1920 × 1080. They verify viewport fit, separate controls, usable settings/chat, and ongoing animation during resizing. These are emulated Chromium viewports; physical-device checks remain outstanding. No deployment was performed.

## Modern typography follow-up

The live application now uses self-hosted Manrope variable headings and Inter variable body text, more balanced spacing, the actual JARVIS Link name, and practical Groq task ideas. These user-requested changes supersede the earlier live font/copy reconstruction. The labeled video reference preview keeps its original copy and system typography. Font license files ship with the app under public/fonts.
