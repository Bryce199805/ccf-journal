import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useStats } from '@/hooks/use-stats'
import { options, ranges, readAdvanced } from '@/lib/advanced'
import type { Advanced } from '@/api/types'

export function AdvancedFilters({ value, apply }: { value: Advanced; apply: (next: Advanced) => void }) {
  const { data } = useStats()
  const [error, setError] = useState('')
  const [ifReview, setIFReview] = useState(value.if_review ?? '')
  const selectClass = 'block h-11 w-full min-w-0 truncate rounded-md border border-input bg-background px-2 text-sm sm:h-9'
  const subjects = data?.subjects || []
  return <form id="advanced" className="space-y-3 rounded-lg border bg-card p-3 text-xs" onChange={() => setError('')} onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    for (const { min, max, name } of ranges) {
      if (form.get(min) && form.get(max) && Number(form.get(min)) > Number(form.get(max))) {
        setError(name + '下限不能高于上限')
        return
      }
    }
    apply(readAdvanced(form))
  }}>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {(['sci_type', 'oa', 'xinrui_zone'] as const).map((key, i) =>
        <label key={key} className="grid min-w-0 gap-1.5">{['收录索引', '开放获取', '新锐大类'][i]}
          <select name={key} defaultValue={value[key]} className={selectClass}>
            <option value="">不限</option>
            {Object.entries(options[key]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>)}
      <label className="grid min-w-0 gap-1.5">出版商
        <Input className="h-11 sm:h-9" name="publisher" maxLength={150} defaultValue={value.publisher} placeholder="输入名称或简称" />
      </label>
      <label className="grid min-w-0 gap-1.5 sm:col-span-2">JCR 分区依据
        <select name="subject" defaultValue={value.subject} className={selectClass}>
          <option value="">最高 JCR 分区</option>
          {value.subject && !subjects.includes(value.subject) && <option>{value.subject}</option>}
          {subjects.map(subject => <option key={subject}>{subject}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1.5">影响因子核对状态
        <select name="if_review" value={ifReview} onChange={event => setIFReview(event.target.value)} className={selectClass}>
          <option value="">不限</option>
          {Object.entries(options.if_review).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {ranges.map(({ name, min, max, limit, step }) => <fieldset key={min} className="min-w-0" disabled={min === 'min_if' && ifReview === 'missing'}>
        <legend className="mb-1.5">{name}</legend>
        <div className="flex items-center gap-2">
          {[min, max].map((key, i) => <Input key={key} className="h-11 sm:h-9" name={key} type="number" min={0} max={limit} step={step} aria-label={name + (i ? '上限' : '下限')} defaultValue={value[key]} placeholder={i ? '上限' : '下限'} />)}
        </div>
      </fieldset>)}
      <label className="grid min-w-0 gap-1.5">审稿周期上限（周）
        <Input className="h-11 sm:h-9" name="max_weeks" type="number" min="0.01" max="10000" step="any" defaultValue={value.max_weeks} placeholder="不限" />
      </label>
    </div>
    <p className="leading-relaxed text-muted-foreground">指定学科后，上方 JCR 条件按该学科的 JIF 分区匹配。审稿时长优先采用出版方数据，区间取上限，每月按 4.33 周估算。缺少对应数据的期刊不参与该项筛选。</p>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    <div className="flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={() => apply({})}>清空高级条件</Button>
      <Button type="submit">应用筛选</Button>
    </div>
  </form>
}
