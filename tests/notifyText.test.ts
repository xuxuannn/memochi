import { notifyText, type NotifyKind } from '../src/lib/notifyText'

const kinds: NotifyKind[] = ['event', 'course', 'todo', 'recurring', 'generic']

it('every notification is titled Memochi', () => {
  for (const k of kinds) expect(notifyText(k).title).toBe('Memochi')
})

it('bodies never show amounts, currencies, periods or other private details', () => {
  for (const k of kinds) {
    const { body } = notifyText(k)
    expect(body).not.toMatch(/\d/)
    expect(body).not.toMatch(/经|RM|¥|￥|\$|元|块/)
  }
})

it('event and todo only say that something is coming up', () => {
  expect(notifyText('event').body).toBe('你有一个日程快到了')
  expect(notifyText('todo').body).toBe('你有一个待办快到期')
})

it('an unknown kind falls back to a neutral line', () => {
  expect(notifyText('whatever' as NotifyKind).body).toBe('你有一条提醒')
})
