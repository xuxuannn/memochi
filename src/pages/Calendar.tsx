import { PageHead } from '../components/PageHead'

export function Calendar() {
  return (
    <div className="page">
      <PageHead title="日历" />
      <div className="card empty" style={{ lineHeight: 1.7 }}>
        日历、课表和待办在下一批做。<br />这一版先把记账做好。
      </div>
    </div>
  )
}
