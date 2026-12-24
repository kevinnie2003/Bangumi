/**
 * 访问口令: 未设置 ACCESS_PASSWORD 时放行所有请求
 */
const COOKIE_NAME = 'bgm_pwa_auth'
const MAX_AGE = 60 * 60 * 24 * 365

async function sign(password) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const buffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('bgm-pwa-auth-v1'))
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('')
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function isAuthorized(request, env) {
  if (!env.ACCESS_PASSWORD) return true
  const cookie = request.headers.get('cookie') || ''
  const value = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`))?.[1] || ''
  return safeEqual(value, await sign(env.ACCESS_PASSWORD))
}

const page = message => `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Bangumi</title>
<style>
:root{color-scheme:light dark}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font:16px/1.5 -apple-system,"PingFang SC",sans-serif;background:Canvas;color:CanvasText}
form{width:280px;text-align:center}
input,button{width:100%;box-sizing:border-box;margin-top:12px;padding:12px;border-radius:10px;font:inherit}
input{border:1px solid rgba(128,128,128,.4);background:transparent;color:inherit}
button{border:0;background:#fe8a95;color:#fff}
p{color:#e5534b;min-height:24px;margin:8px 0 0}
</style>
</head>
<body>
<form method="post">
<h2>Bangumi</h2>
<input name="password" type="password" placeholder="访问口令" autocomplete="current-password" required autofocus>
<button>进入</button>
<p>${message}</p>
</form>
</body>
</html>`

const html = (body, status = 200) =>
  new Response(body, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"
    }
  })

/** 输入口令后返回的页面, 只接受本站路径 */
function targetOf(request) {
  const to = new URL(request.url).searchParams.get('to') || ''
  return /^\/(?:[\w-]+\/)*$/.test(to) ? to : '/'
}

export async function handleAuth(request, env) {
  const Location = targetOf(request)
  if (!env.ACCESS_PASSWORD) {
    return new Response(null, { status: 303, headers: { Location } })
  }
  if (request.method !== 'POST') return html(page(''))

  const form = await request.formData()
  const expected = await sign(env.ACCESS_PASSWORD)
  if (!safeEqual(await sign(String(form.get('password') || ' ')), expected)) {
    return html(page('口令错误'), 401)
  }
  return new Response(null, {
    status: 303,
    headers: {
      Location,
      'Set-Cookie': `${COOKIE_NAME}=${expected}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Strict`
    }
  })
}
