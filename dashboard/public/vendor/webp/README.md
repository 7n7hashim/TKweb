libwebp's encoder as WebAssembly, from `@jsquash/webp` 1.5.0 (Apache-2.0, see LICENSE), unmodified:
`codec/enc/webp_enc.js` and `webp_enc.wasm`. `app.js` loads it only in a browser whose own canvas
cannot write WebP (Safari, and every browser on an iPhone).
