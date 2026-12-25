# Bangumi Web

An unofficial web client for [Bangumi (bgm.tv)](https://bgm.tv), designed for phones.

The interface and features follow the mobile app [czy0729/Bangumi](https://github.com/czy0729/Bangumi), rewritten from scratch with Preact. This is a personal project and is not affiliated with bgm.tv or the original author. The app itself is in Chinese.

![Discovery, subject, browse and word cloud](./webapp/docs/preview.webp)

## Use

Browsers do not let a web page send signed-in requests to bgm.tv, so everyone deploys their own copy with a small forwarding Worker. The Cloudflare free plan is enough.

1. Fork this repository and follow the [deployment guide](./pwa/README.md) (Chinese), including the access password.
2. Open your address on your phone and sign in. You can also add it to the Home Screen.

Sign-in data stays on the phone. The password is not stored.

## Develop

```bash
cd webapp
npm install
npm run dev
```

Requests also need the forwarding server running locally, see [webapp/README.md](./webapp/README.md) (Chinese).

`webapp/` is the web version and `pwa/` holds the Worker. Everything else is the source of the original React Native app, kept for reference and not used by the web version.

## License

[MIT](./LICENSE). The original app is copyright [czy0729](https://github.com/czy0729).
