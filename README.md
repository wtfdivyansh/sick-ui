# Sick UI

20 free React components for Tailwind CSS 4. Install individual components with the shadcn CLI and edit the source in your project.

## Try Rolling Switch

Start in a React 19 project with [shadcn initialized](https://ui.shadcn.com/docs/installation), TypeScript and a working UI alias in `components.json`. Use the class-based dark variant for dark mode.

```sh
npx shadcn@4.23.0 add https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/rolling-switch.json
```

With the default `@/components/ui` alias, render the switch like this.

```tsx
import RollingSwitch from "@/components/ui/sick-ui/components/lib/rolling-switch"

export default function Demo() {
  return <RollingSwitch />
}
```

The CLI adds the source and its dependencies. Some items also add Tailwind variables to your stylesheet. Use `--dry-run` to preview changes. When adding a second item, keep any shared helpers you have customized or review the diff before replacing them.

## Install by name

Merge this entry into the existing `registries` field of your project's `components.json`.

```json
{
  "registries": {
    "@sick": "https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/{name}.json"
  }
}
```

```sh
npx shadcn@4.23.0 add @sick/signature-pad
```

For reproducible installs, replace `main` in the URL with a reviewed commit SHA.

## Components

Each name links to its entry file. The JSON link is the install URL.

| Component | Install name | Registry |
| --- | --- | --- |
| [Book Meeting](src/components/lib/book-meeting/book-meeting.tsx) | `@sick/book-meeting` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/book-meeting.json) |
| [Clamped Slider](src/components/lib/clamped-slider/ClampedSlider.tsx) | `@sick/clamped-slider` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/clamped-slider.json) |
| [Contributors Leaderboard](src/components/lib/contributors/contributors.tsx) | `@sick/contributors` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/contributors.json) |
| [Copy Link](src/components/lib/copy-link/CopyLink.tsx) | `@sick/copy-link` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/copy-link.json) |
| [Dither Carousel](src/components/lib/dither-carousel/DitherCarousel.tsx) | `@sick/dither-carousel` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/dither-carousel.json) |
| [Feedback Score](src/components/lib/feedback-score/feedback-score.tsx) | `@sick/feedback-score` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/feedback-score.json) |
| [File Explorer](src/components/lib/file-explorer/file-explorer.tsx) | `@sick/file-explorer` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/file-explorer.json) |
| [Gooey Download](src/components/lib/gooey-download/GooeyDownload.tsx) | `@sick/gooey-download` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/gooey-download.json) |
| [Knob Slider](src/components/lib/knob-slider.tsx) | `@sick/knob-slider` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/knob-slider.json) |
| [Music Pill](src/components/lib/music-pill/music-pill.tsx) | `@sick/music-pill` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/music-pill.json) |
| [OTP Input](src/components/lib/otpinput/OtpInput.tsx) | `@sick/otpinput` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/otpinput.json) |
| [Post Composer](src/components/lib/post-composer/PostComposer.tsx) | `@sick/post-composer` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/post-composer.json) |
| [Radial Carousel](src/components/lib/radial-corousel.tsx) | `@sick/radial-carousel` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/radial-carousel.json) |
| [Rolling Sidebar](src/components/lib/rolling-sidebar.tsx) | `@sick/rolling-sidebar` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/rolling-sidebar.json) |
| [Rolling Switch](src/components/lib/rolling-switch.tsx) | `@sick/rolling-switch` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/rolling-switch.json) |
| [Signature Pad](src/components/lib/signature-pad/SignaturePad.tsx) | `@sick/signature-pad` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/signature-pad.json) |
| [Spotlight Search](src/components/lib/spotlight-search/SpotlightSearch.tsx) | `@sick/spotlight-search` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/spotlight-search.json) |
| [Task List](src/components/lib/task-list/TaskList.tsx) | `@sick/task-list` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/task-list.json) |
| [Ink Nav](src/components/lib/thread-nav/thread-nav.tsx) | `@sick/thread-nav` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/thread-nav.json) |
| [Verify Pill](src/components/lib/morph-shell/verify-pill/verify-pill.tsx) | `@sick/verify-pill` | [JSON](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/verify-pill.json) |

## Assets

Radial Carousel uses the [sample prints](assets/silk-prints) hosted here. Replace the URLs in the installed `lib/silk-images.ts` to use local assets.

## Development

Use Node.js 24. Run `npm ci` followed by `npm run check` to validate TypeScript, build the registry and check each item's files and imports. The registry is distributed as static JSON. The npm package is marked private to prevent accidental npm publishing.

See [Contributing](CONTRIBUTING.md) for the release checklist.

## License

[MIT](LICENSE). Third-party packages and external services retain their own licenses and terms.
