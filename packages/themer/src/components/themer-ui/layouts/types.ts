export interface ThemerLayoutProps {
  onClose: () => void
  /** The Themer UI's layer (`config.zIndex`, else Z_INDEX.sidebar). */
  zIndex: number
}
