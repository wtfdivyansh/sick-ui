# Sick UI

20 animated React components that move like real objects. Install one with the shadcn CLI and the source is yours to change.

<table>
  <tr>
    <td width="33%" align="center"><a href="src/components/lib/rolling-switch.tsx"><img src="assets/previews/rolling-switch.gif" width="100%" alt="Rolling Switch in use"></a><br>Rolling Switch</td>
    <td width="33%" align="center"><a href="src/components/lib/knob-slider.tsx"><img src="assets/previews/knob-slider.gif" width="100%" alt="Knob Slider in use"></a><br>Knob Slider</td>
    <td width="33%" align="center"><a href="src/components/lib/morph-shell/verify-pill/verify-pill.tsx"><img src="assets/previews/verify-pill.gif" width="100%" alt="Verify Pill in use"></a><br>Verify Pill</td>
  </tr>
  <tr>
    <td width="33%" align="center"><a href="src/components/lib/task-list/TaskList.tsx"><img src="assets/previews/task-list.gif" width="100%" alt="Task List in use"></a><br>Task List</td>
    <td width="33%" align="center"><a href="src/components/lib/book-meeting/book-meeting.tsx"><img src="assets/previews/book-meeting.gif" width="100%" alt="Book Meeting in use"></a><br>Book Meeting</td>
    <td width="33%" align="center"><a href="src/components/lib/contributors/contributors.tsx"><img src="assets/previews/contributors.gif" width="100%" alt="Contributors Leaderboard in use"></a><br>Contributors Leaderboard</td>
  </tr>
</table>

## Install

You need a React 19 project with TypeScript, Tailwind CSS 4 and [shadcn](https://ui.shadcn.com/docs/installation) set up.

Add one component:

```sh
npx shadcn@4.23.0 add https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/rolling-switch.json
```

To install by name instead, add Sick UI to `components.json`, next to any registries you already have:

```json
{
  "registries": {
    "@sick": "https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/{name}.json"
  }
}
```

```sh
npx shadcn@4.23.0 add @sick/rolling-switch
```

The CLI also installs the packages a component needs. Some components add Tailwind variables to your stylesheet. Add `--dry-run` to see the changes first.

## Import it

Files land in `sick-ui` inside your shadcn `ui` folder:

```tsx
import RollingSwitch from "@/components/ui/sick-ui/components/lib/rolling-switch"

export default function Demo() {
  return <RollingSwitch />
}
```

For any other component, open its source link below. Replace `src/` in that path with `@/components/ui/sick-ui/` and drop the file extension. The last column shows whether to use the default import or a named one.

Dark mode follows the `.dark` class on a parent element.

## Components

| Component | What it does | Install name | Import |
| --- | --- | --- | --- |
| [Book Meeting](src/components/lib/book-meeting/book-meeting.tsx) | Pick a day, time and Google Meet in one card | `book-meeting` | `BookMeeting` |
| [Clamped Slider](src/components/lib/clamped-slider/ClampedSlider.tsx) | A pill that stretches along its track | `clamped-slider` | default |
| [Contributors Leaderboard](src/components/lib/contributors/contributors.tsx) | Ranks contributors, with a head-to-head view | `contributors` | `Contributors` |
| [Copy Link](src/components/lib/copy-link/CopyLink.tsx) | The copy button becomes a cursor and selects the link | `copy-link` | `CopyLink` |
| [Dither Carousel](src/components/lib/dither-carousel/DitherCarousel.tsx) | Slides change with a dithered wipe | `dither-carousel` | default |
| [Feedback Score](src/components/lib/feedback-score/feedback-score.tsx) | A 1 to 5 rating with a face that reacts | `feedback-score` | default |
| [File Explorer](src/components/lib/file-explorer/file-explorer.tsx) | Folders fly between the list and the breadcrumbs | `file-explorer` | `FileExplorer` |
| [Gooey Download](src/components/lib/gooey-download/GooeyDownload.tsx) | A button that splits into progress and cancel | `gooey-download` | `GooeyDownload` |
| [Ink Nav](src/components/lib/thread-nav/thread-nav.tsx) | Navigation with the active link circled in ink | `thread-nav` | `InkNav` |
| [Knob Slider](src/components/lib/knob-slider.tsx) | A rotary dial with rolling digits | `knob-slider` | default |
| [Music Pill](src/components/lib/music-pill/music-pill.tsx) | A music player that pours between covers | `music-pill` | `MusicPill` |
| [OTP Input](src/components/lib/otpinput/OtpInput.tsx) | Code cells that spread, merge and verify | `otpinput` | default |
| [Post Composer](src/components/lib/post-composer/PostComposer.tsx) | A button that unfolds into a post editor | `post-composer` | default |
| [Radial Carousel](src/components/lib/radial-corousel.tsx) | A ring of images you can spin | `radial-carousel` | `RadialCorousel` |
| [Rolling Sidebar](src/components/lib/rolling-sidebar.tsx) | A ball rolls to the active section | `rolling-sidebar` | default |
| [Rolling Switch](src/components/lib/rolling-switch.tsx) | A switch whose knob rolls across the track | `rolling-switch` | default |
| [Signature Pad](src/components/lib/signature-pad/SignaturePad.tsx) | A button that opens into an ink pad | `signature-pad` | default |
| [Spotlight Search](src/components/lib/spotlight-search/SpotlightSearch.tsx) | Search with category shortcuts | `spotlight-search` | `SpotlightSearch` |
| [Task List](src/components/lib/task-list/TaskList.tsx) | Tasks crossed out with a pen stroke | `task-list` | `TaskList` |
| [Verify Pill](src/components/lib/morph-shell/verify-pill/verify-pill.tsx) | A pill that opens into a code, then a check | `verify-pill` | `VerifyPill` |

Props are typed at the top of each source file. Some components need your data, such as `songs` for Music Pill.

## Update a component

Run the same `add` command again. The CLI asks before it replaces a file you have changed. Components share some helpers, so check the diff if you have edited one.

To stay on one version, replace `main` in the URL with a commit SHA. Changes are listed in the [changelog](CHANGELOG.md).

## Use it with AI

Claude Code, Cursor, VS Code, Codex and OpenCode can browse and install these components through shadcn's MCP server. See [the setup guide](MCP.md).

## Contribute

Found a bug or have an idea? [Open an issue](https://github.com/wtfdivyansh/sick-ui/issues). To send a fix, start with the [contributing guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md).

## License

[Apache 2.0 with the Commons Clause](LICENSE). In short:

- **You can** use and change the components in personal, client and commercial products, including paid ones.
- **You can't** sell the components themselves, such as in a UI kit, component library or template whose value comes mainly from them.
- **If you share the source,** include the license and its notices, and say which files you changed.

This makes Sick UI source-available rather than open source. The license text is what counts; this is only a summary. Versions you received under MIT stay under MIT.

Code from other projects keeps its own license. See the [third-party notices](THIRD_PARTY_NOTICES.md).
