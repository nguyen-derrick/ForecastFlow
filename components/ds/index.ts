/**
 * Lens Design System — public surface
 *
 * Identical in ChurnLens and ForecastFlow. Import from "@/components/ds"
 * everywhere; never reach into the individual files from app code.
 */

export { Panel, PanelHeader, PanelDivider } from "./panel";
export { StatusBadge, DeltaChip, Tag, type Tone } from "./badge";
export { StatTile, HeroFigure, Sparkline, type StatTileProps } from "./stat-tile";
export {
  Button,
  Segmented,
  LabeledSlider,
  Field,
  inputClass,
  textareaClass,
} from "./controls";
export {
  ChartFrame,
  TooltipCard,
  ChartEmpty,
  ChartSkeleton,
  type SeriesDef,
  type TableView,
} from "./chart-frame";
export * from "./icons";
