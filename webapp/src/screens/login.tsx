import { useEffect, useRef, useState } from 'preact/hooks'
import { pop } from '../lib/router'
import { LoginFlow, me } from '../lib/session'
import { readLocal, writeLocal } from '../lib/store'
import { Header } from '../ui/common'
import { toast } from '../ui/overlay'
import { Scroll } from '../ui/scroll'

export function Login() {
  const flow = useRef(new LoginFlow())
  const [email, setEmail] = useState(() => readLocal<string>('login-email') || '')
  const [password, setPassword] = useState('')
  const [captcha, setCaptcha] = useState('')
  const [image, setImage] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const loadCaptcha = async () => {
    setIsLoading(true)
    setCaptcha('')
    try {
      const next = await flow.current.start()
      setImage(current => {
        if (current) URL.revokeObjectURL(current)
        return next
      })
    } catch (reason) {
      setError((reason as Error).message)
    }
    setIsLoading(false)
  }

  useEffect(() => {
    loadCaptcha()
  }, [])

  const handleSubmit = async (event: Event) => {
    event.preventDefault()
    if (isSubmitting || !email || !password || !captcha) return
    ;(document.activeElement as HTMLElement | null)?.blur()
    setError('')
    setIsSubmitting(true)
    writeLocal('login-email', email.trim())
    try {
      await flow.current.submit(email.trim(), password, captcha.trim())
      toast(`欢迎回来, ${me.value?.nickname}`)
      pop()
    } catch (reason) {
      setError((reason as Error).message)
      setIsSubmitting(false)
      loadCaptcha()
    }
  }

  return (
    <div class='screen'>
      <Header title='登录' />
      <Scroll>
        <form class='login' onSubmit={handleSubmit}>
          <p class='sub'>使用 Bangumi 番组计划的账号登录</p>
          <input
            class='field'
            type='email'
            name='email'
            autocomplete='username'
            placeholder='邮箱'
            value={email}
            onInput={event => setEmail(event.currentTarget.value)}
          />
          <input
            class='field'
            type='password'
            name='password'
            autocomplete='current-password'
            placeholder='密码'
            value={password}
            onInput={event => setPassword(event.currentTarget.value)}
          />
          <div class='row gap'>
            <input
              class='field grow'
              name='captcha'
              autocomplete='off'
              autocapitalize='off'
              autocorrect='off'
              spellcheck={false}
              placeholder='验证码'
              value={captcha}
              onInput={event => setCaptcha(event.currentTarget.value)}
            />
            <button
              type='button'
              class='captcha'
              aria-label='更换验证码'
              disabled={isLoading}
              onClick={loadCaptcha}
            >
              {isLoading || !image ? <span class='spinner' /> : <img src={image} alt='验证码' />}
            </button>
          </div>
          {error && <p class='login-error'>{error}</p>}
          <button
            type='submit'
            class='button button-main button-wide'
            disabled={isSubmitting || isLoading || !email || !password || !captcha}
          >
            {isSubmitting ? '登录中…' : '登录'}
          </button>
          <p class='sub small'>
            密码只用于向 bgm.tv 登录, 不会保存。登录状态保存在这台设备上,
            请求经你自己部署的转发服务发往 bgm.tv。
          </p>
        </form>
      </Scroll>
    </div>
  )
}
