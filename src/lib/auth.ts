/** Small helpers for the sign-in screens. */

export const MIN_PASSWORD = 6

/** The path the "reset password" email link comes back to. */
export const RESET_PATH = '/reset-password'

/** True when this page load came from a reset-password email link. */
export function cameFromResetLink(loc: { pathname: string; hash: string } = window.location): boolean {
  return loc.pathname === RESET_PATH || loc.hash.includes('type=recovery')
}

/** Error text from a link Supabase rejected (e.g. expired), if any, read from the URL hash. */
export function linkErrorFromHash(hash: string = window.location.hash): string | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  if (!p.get('error') && !p.get('error_code')) return null
  return p.get('error_code') === 'otp_expired' ? '这个链接已经过期或用过了，请再发一次。' : '这个链接打不开了，请再发一次。'
}

/** Turns Supabase auth errors into plain Chinese. */
export function authErrorText(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return '邮箱或密码不对。可以点眼睛看看密码有没有打错，或者用「忘记密码」重设。'
  if (m.includes('email not confirmed')) return '这个邮箱还没确认。去邮箱点一下确认链接，或者下面重新发一封。'
  if (m.includes('already registered') || m.includes('already been registered')) return '这个邮箱已经注册过了，直接登录就好。'
  if (m.includes('should be different')) return '新密码不能和旧密码一样。'
  if (m.includes('password should be') || m.includes('weak password')) return `密码太简单了，至少 ${MIN_PASSWORD} 位。`
  if (m.includes('rate limit') || m.includes('security purposes') || m.includes('too many')) return '发得太频繁了，等一会儿再试。'
  if (m.includes('session missing') || m.includes('session_not_found') || m.includes('jwt')) return '登录状态过期了，请重新打开邮件里的链接，或者重新登录。'
  if (m.includes('invalid email') || m.includes('unable to validate email')) return '邮箱格式好像不对。'
  if (m.includes('failed to fetch') || m.includes('network')) return '连不上网络，检查一下再试。'
  return message
}
