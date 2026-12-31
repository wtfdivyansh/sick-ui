# Changelog

Notable changes to Sick UI. Newest first.

## Unreleased

### Removed

- OTP Input and Radial Carousel. Copies you already have keep the license they came with.

### Changed

- Signature Pad: you now hold the button to verify, and it traces your signature in green as you hold. It also has undo and close buttons, and clearing blows the ink away as dust.
- **License:** new versions use Apache 2.0 with the Commons Clause instead of MIT. You can still use the components in personal, client and commercial products. You can't sell the components themselves. Copies you received under MIT stay under MIT.
- Sounds now come from `@anaarsonist/ruido` instead of `cuelume`.
- Shorter descriptions for every component.
- Clearer names: Knob Slider is now Rotary Knob, Clamped Slider is now Pill Slider, Duck Tabs is now Dive Tabs, Jack-in-the-box Tooltip is now Spring Tooltip, Water Number is now Water Number Field, Gooey Download is now Gooey Save. Install commands and exports are the same.
- Light mode uses a softer grey for trays and toolbars.
- Gooey Download is drawn as one crisp shape, and its button stretches with the liquid.
- **README:** rewritten, with previews, every component's export and a plain summary of the license.

### Fixed

- Bulk Table's rolling numbers no longer stop partway when their speed changes.
- Clamped Slider draws at the right size when it first loads.
- Book Meeting, Contributors Leaderboard and File Explorer fit narrow phone screens.
- Gooey Download and Spotlight Search show up on white pages.
- Task List's new task field has no outline around it.
- Tear-off Calendar builds in new Next.js apps that use Cache Components.
- Components built on ui-sdk install the version of `@ui-sdk/core` they were made with, so a newer one can't break them.

### Added

- Dither Mute Button.
- Stargazers.
- 20 micro-interactions: Bulk Table, Cradle Avatars, Domino Rating, Drop Accordion, Duck Tabs, Flood Button, Folder Breadcrumb, Homing Select, Jack-in-the-box Tooltip, Magnet Dropzone, Rubber Splitter, Slip Switch, Stretch Pagination, Tape Progress, Tear-off Calendar, Thread Checkbox, Toast Pile, Toss Radio, Trapdoor Field and Water Number.
- Third-party notices for Motion Primitives and Radix Colors.
- MCP guide, code of conduct, changelog and instructions for coding agents.

## 0.1.0 - 2026-12-12

### Added

- The first 20 components: Book Meeting, Clamped Slider, Contributors Leaderboard, Copy Link, Dither Carousel, Feedback Score, File Explorer, Gooey Download, Ink Nav, Knob Slider, Music Pill, OTP Input, Post Composer, Radial Carousel, Rolling Sidebar, Rolling Switch, Signature Pad, Spotlight Search, Task List and Verify Pill.
- A shadcn registry with an install URL for each component.
