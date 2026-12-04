# Validation screenshots

This directory retains images used by the project documentation. Unlinked mobile, navigation, landing, history and Help captures are written to Playwright's ignored `test-results/` output instead. They remain available as CI artifacts without being committed to the source repository. Obsolete intermediate design captures have been removed.

`cloud-desktop.png` and `cloud-phone.png` show cloud onboarding in the orange/black theme. Browser tests use a disposable local account database and mocked Groq transport; screenshots are not evidence of live Groq calls or deployed accounts.

History and chat examples in validation screenshots use explicit test fixtures. Pairing is exercised with a disposable real loopback laptop agent. Reference-preview images reconstruct the supplied video and contain illustrative conversations, not executed tasks.

`workspace-desktop.png` and `workspace-phone.png` show the guided setup/file browser in its truthful offline state. Actual file access and AI setup confirmation are tested against a disposable local laptop agent, not represented by prefilled production UI.

`spoken-reply-phone.png` shows a fixture answer with speech playback controls and the speaking indicator. Speech synthesis is mocked for the screenshot; it does not demonstrate actual device audio quality.

The `responsive-desktop.png`, `responsive-laptop.png`, `responsive-tablet.png`, and `responsive-phone.png` images now show the requested centered assistant layout, with the composer below the heading and the suggestion cards underneath.

`account-phone.png` and `account-desktop.png` show the account/setup form with email examples, password guidance and setup progress. The examples are not working shared credentials. Footer credit links to Alok Yadav's supplied GitHub profile.
