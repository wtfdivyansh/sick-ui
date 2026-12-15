# Sick UI

40 animated React components that move like real objects. Install one with the shadcn CLI and the source is yours to change.

<table>
  <tr>
    <td width="33%" align="center"><a href="src/components/lib/rolling-switch.tsx"><img src="assets/previews/rolling-switch.gif" width="100%" alt="Rolling Switch in use"></a><br>Rolling Switch</td>
    <td width="33%" align="center"><a href="src/components/lib/knob-slider.tsx"><img src="assets/previews/knob-slider.gif" width="100%" alt="Rotary Knob in use"></a><br>Rotary Knob</td>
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

The CLI also installs the packages a component needs. Some components add Tailwind variables and a few shared styles to your stylesheet. Add `--dry-run` to see the changes first.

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
| [Pill Slider](src/components/lib/clamped-slider/ClampedSlider.tsx) | A pill that stretches along its track. Inspired by [@nitishkmrk](https://x.com/nitishkmrk) | `clamped-slider` | default |
| [Contributors Leaderboard](src/components/lib/contributors/contributors.tsx) | Ranks contributors, with a head-to-head view | `contributors` | `Contributors` |
| [Copy Link](src/components/lib/copy-link/CopyLink.tsx) | The copy button becomes a cursor and selects the link | `copy-link` | `CopyLink` |
| [Dither Carousel](src/components/lib/dither-carousel/DitherCarousel.tsx) | Slides change with a dithered wipe | `dither-carousel` | default |
| [Dither Mute Button](src/components/lib/dither-mute-button/dither-mute-button.tsx) | A key drawn in dots that stays down while muted | `dither-mute-button` | `DitherMuteButton` |
| [Feedback Score](src/components/lib/feedback-score/feedback-score.tsx) | A 1 to 5 rating with a face that reacts | `feedback-score` | default |
| [File Explorer](src/components/lib/file-explorer/file-explorer.tsx) | Folders fly between the list and the breadcrumbs | `file-explorer` | `FileExplorer` |
| [Gooey Save](src/components/lib/gooey-download/GooeyDownload.tsx) | A button that splits into progress and cancel | `gooey-download` | `GooeyDownload` |
| [Ink Nav](src/components/lib/thread-nav/thread-nav.tsx) | Navigation with the active link circled in ink | `thread-nav` | `InkNav` |
| [Rotary Knob](src/components/lib/knob-slider.tsx) | A rotary dial with rolling digits. Inspired by [@nitishkmrk](https://x.com/nitishkmrk) | `knob-slider` | default |
| [Music Pill](src/components/lib/music-pill/music-pill.tsx) | A music player that pours between covers | `music-pill` | `MusicPill` |
| [Post Composer](src/components/lib/post-composer/PostComposer.tsx) | A button that unfolds into a post editor | `post-composer` | default |
| [Rolling Sidebar](src/components/lib/rolling-sidebar.tsx) | A ball rolls to the active section | `rolling-sidebar` | default |
| [Rolling Switch](src/components/lib/rolling-switch.tsx) | A switch whose knob rolls across the track | `rolling-switch` | default |
| [Signature Pad](src/components/lib/signature-pad/SignaturePad.tsx) | A button that opens into an ink pad, with a hold to verify | `signature-pad` | default |
| [Spotlight Search](src/components/lib/spotlight-search/SpotlightSearch.tsx) | Search with category shortcuts | `spotlight-search` | `SpotlightSearch` |
| [Stargazers](src/components/lib/stargazers/stargazers.tsx) | Everyone who starred a repo bursts out of a golden star | `stargazers` | `Stargazers` |
| [Task List](src/components/lib/task-list/TaskList.tsx) | Tasks crossed out with a pen stroke | `task-list` | `TaskList` |
| [Verify Pill](src/components/lib/morph-shell/verify-pill/verify-pill.tsx) | A pill that opens into a code, then a check | `verify-pill` | `VerifyPill` |

### Micro-interactions

Everyday controls, each with one physical movement.

| Component | What it does | Install name | Import |
| --- | --- | --- | --- |
| [Bulk Table](src/components/lib/micro/bulk-table/bulk-table.tsx) | A table whose selection stretches like a rubber sheet | `bulk-table` | `BulkTable` |
| [Cradle Avatars](src/components/lib/micro/cradle-avatars/cradle-avatars.tsx) | An avatar group that knocks like a Newton's cradle | `cradle-avatars` | `CradleAvatars` |
| [Domino Rating](src/components/lib/micro/domino-rating/domino-rating.tsx) | Stars that tip into each other like dominoes | `domino-rating` | `DominoRating` |
| [Drop Accordion](src/components/lib/micro/drop-accordion/drop-accordion.tsx) | Rows with weight that drop to uncover the answer | `drop-accordion` | `DropAccordion` |
| [Dive Tabs](src/components/lib/micro/duck-tabs/duck-tabs.tsx) | A pill that ducks under and comes up at the next tab | `duck-tabs` | `DuckTabs` |
| [Flood Button](src/components/lib/micro/flood-button/flood-button.tsx) | A follow button that floods from where you pressed | `flood-button` | `FloodButton` |
| [Folder Breadcrumb](src/components/lib/micro/folder-breadcrumb/folder-breadcrumb.tsx) | A path shown as a stack of folders | `folder-breadcrumb` | `FolderBreadcrumb` |
| [Homing Select](src/components/lib/micro/homing-select/homing-select.tsx) | The row you choose flies up and becomes the button | `homing-select` | `HomingSelect` |
| [Spring Tooltip](src/components/lib/micro/jack-tooltip/jack-tooltip.tsx) | A tooltip that springs out of its button | `jack-tooltip` | `JackTooltip` |
| [Magnet Dropzone](src/components/lib/micro/magnet-dropzone/magnet-dropzone.tsx) | A drop area that reaches for your files | `magnet-dropzone` | `MagnetDropzone` |
| [Rubber Splitter](src/components/lib/micro/rubber-splitter/rubber-splitter.tsx) | Two panes with a divider that bends and twangs | `rubber-splitter` | `RubberSplitter` |
| [Slip Switch](src/components/lib/micro/slip-switch/slip-switch.tsx) | A switch whose track slides past the knob | `slip-switch` | `SlipSwitch` |
| [Stretch Pagination](src/components/lib/micro/stretch-pagination/stretch-pagination.tsx) | A page marker that stretches to the next number | `stretch-pagination` | `StretchPagination` |
| [Tape Progress](src/components/lib/micro/tape-progress/tape-progress.tsx) | A progress bar that pulls out like a tape measure | `tape-progress` | `TapeProgress` |
| [Tear-off Calendar](src/components/lib/micro/tear-calendar/tear-calendar.tsx) | A date picker whose months tear off | `tear-calendar` | `TearCalendar` |
| [Thread Checkbox](src/components/lib/micro/thread-checkbox/thread-checkbox.tsx) | The outline unwinds and becomes the tick | `thread-checkbox` | `ThreadCheckbox` |
| [Toast Pile](src/components/lib/micro/toast-pile/toast-pile.tsx) | Toasts that pile up and can be flicked away | `toast-pile` | `ToastPile` |
| [Toss Radio](src/components/lib/micro/toss-radio/toss-radio.tsx) | One dot, thrown to the option you choose | `toss-radio` | `TossRadio` |
| [Trapdoor Field](src/components/lib/micro/trapdoor-field/trapdoor-field.tsx) | Clear it and the letters fall through the floor | `trapdoor-field` | `TrapdoorField` |
| [Water Number Field](src/components/lib/micro/water-number/water-number.tsx) | A number field that fills with water | `water-number` | `WaterNumber` |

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
