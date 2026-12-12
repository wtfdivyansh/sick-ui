export type Task = {
  id: string;
  title: string;
  done: boolean;
  doneAt?: number;
};

export type StrikeEaseName = "linear" | "easeInOut" | "easeOut";
export type DoneSort = "completion" | "original";
export type AddPosition = "top" | "bottom";
export type ProgressStyle = "bar" | "segments";
export type ProgressPosition = "top" | "bottom";
export type ProgressSync = "onSettle" | "onCheck";
export type DeleteVisibility = "hover" | "always";
export type ThemeChoice = "light" | "dark" | "system";

/** Every timing / look value the card exposes. All of these are optional props. */
export type TaskListDials = {
  // Check sequence
  speed: number;
  fillDur: number;
  checkDur: number;
  hopDur: number;
  strikeSpeed: number;
  strikeMin: number;
  strikeMax: number;
  overlap: number;
  dotSize: number;
  dotColor: string;
  hopArc: number;
  flick: number;
  strikeThickness: number;
  strikePad: number;
  checkStroke: number;
  strikeEase: StrikeEaseName;
  undoDuration: number;
  showDot: boolean;
  sweepText: boolean;
  // Reorder
  moveDelay: number;
  reorderStiffness: number;
  reorderDamping: number;
  reorderMass: number;
  doneSort: DoneSort;
  showDoneDivider: boolean;
  addPosition: AddPosition;
  // Progress
  progressStyle: ProgressStyle;
  progressPosition: ProgressPosition;
  barHeight: number;
  progressSync: ProgressSync;
  progressStiffness: number;
  progressDamping: number;
  showPercent: boolean;
  // Layout
  cardWidth: number;
  radius: number;
  padding: number;
  rowHeight: number;
  checkboxSize: number;
  titleSize: number;
  deleteVisibility: DeleteVisibility;
  // Card motion
  heightStiffness: number;
  heightDamping: number;
  heightMass: number;
  exitDuration: number;
};

export const taskListDefaults: TaskListDials = {
  speed: 1,
  fillDur: 0.18,
  checkDur: 0.26,
  hopDur: 0.16,
  strikeSpeed: 900,
  strikeMin: 0.22,
  strikeMax: 0.6,
  overlap: 0.06,
  dotSize: 10,
  dotColor: "var(--tl-text)",
  hopArc: 10,
  flick: 6,
  strikeThickness: 1.5,
  strikePad: 3,
  checkStroke: 2,
  strikeEase: "easeInOut",
  undoDuration: 0.45,
  showDot: true,
  sweepText: true,

  moveDelay: 120,
  reorderStiffness: 260,
  reorderDamping: 26,
  reorderMass: 1,
  doneSort: "completion",
  showDoneDivider: false,
  addPosition: "top",

  progressStyle: "bar",
  progressPosition: "top",
  barHeight: 8,
  progressSync: "onSettle",
  progressStiffness: 180,
  progressDamping: 26,
  showPercent: true,

  cardWidth: 400,
  radius: 24,
  padding: 22,
  rowHeight: 46,
  checkboxSize: 22,
  titleSize: 15,
  deleteVisibility: "hover",

  heightStiffness: 260,
  heightDamping: 30,
  heightMass: 1,
  exitDuration: 0.18,
};

export type TaskListProps = Partial<TaskListDials> & {
  tasks?: Task[];
  defaultTasks?: Task[];
  onTasksChange?: (tasks: Task[]) => void;
  onToggle?: (task: Task, done: boolean) => void;
  onAdd?: (task: Task) => void;
  onDelete?: (task: Task) => void;
  onAllDone?: () => void;
  title?: string;
  labels?: Partial<TaskListLabels>;
  className?: string;
};

export type TaskListHandle = {
  addTask: (title: string) => void;
  completeAll: () => void;
  uncheckAll: () => void;
  clearCompleted: () => void;
  reset: () => void;
};

export type TaskListLabels = {
  addTask: string;
  newTaskTitle: string;
  newTaskPlaceholder: string;
  deleteTask: (title: string) => string;
  progress: string;
  progressValue: (done: number, total: number) => string;
  countLabel: (done: number, total: number) => string;
  allDone: string;
  empty: string;
  completedDivider: (count: number) => string;
  announceCompleted: (title: string, done: number, total: number) => string;
  announceNotDone: (title: string) => string;
  announceDeleted: (title: string) => string;
  announceAdded: string;
  announceAllDone: string;
};

export const defaultTaskListLabels: TaskListLabels = {
  addTask: "Add task",
  newTaskTitle: "New task title",
  newTaskPlaceholder: "New task",
  deleteTask: (title) => `Delete task: ${title}`,
  progress: "Task progress",
  progressValue: (done, total) => `${done} of ${total} tasks done`,
  countLabel: (done, total) => `${done} of ${total} done`,
  allDone: "All done",
  empty: "Nothing planned. Add a task.",
  completedDivider: (count) => `Completed · ${count}`,
  announceCompleted: (title, done, total) =>
    `${title} completed, ${done} of ${total} done`,
  announceNotDone: (title) => `${title} marked not done`,
  announceDeleted: (title) => `${title} deleted`,
  announceAdded: "Task added",
  announceAllDone: "All tasks done",
};
