// Lock-screen text. Never says what the reminder is about: no amounts,
// categories, periods or titles — the app shows the details once opened.
export type NotifyKind = 'event' | 'course' | 'todo' | 'recurring' | 'generic'

const BODY: Record<NotifyKind, string> = {
  event: '你有一个日程快到了',
  course: '你有一节课快开始了',
  todo: '你有一个待办快到期',
  recurring: '今天有一笔固定记录',
  generic: '你有一条提醒',
}

export function notifyText(kind: NotifyKind): { title: string; body: string } {
  return { title: 'Memochi', body: BODY[kind] ?? BODY.generic }
}
