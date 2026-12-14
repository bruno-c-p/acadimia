import PullToRefresh from './PullToRefresh'
import RecordToast from './RecordToast'
import UpdateBanner from './UpdateBanner'

/** Everything that floats over the screens and is never part of first paint. */
export default function Overlays() {
  return (
    <>
      <UpdateBanner />
      <RecordToast />
      <PullToRefresh />
    </>
  )
}
