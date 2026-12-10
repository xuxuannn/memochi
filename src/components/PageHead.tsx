import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { IconBack } from './Icons'

export function PageHead({ title, back, right, small }: { title: string; back?: string | true; right?: ReactNode; small?: boolean }) {
  const nav = useNavigate()
  return (
    <div className="head">
      {back && (
        <button type="button" className="back" aria-label="返回" onClick={() => (back === true ? nav(-1) : nav(back))}>
          <IconBack />
        </button>
      )}
      <h1 className={small || back ? 'sm' : ''}>{title}</h1>
      {right}
    </div>
  )
}
