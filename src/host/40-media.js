
    /* ---------- 视频背景的素材路由 ----------
       视频背景的四个片段与两段音乐体积远大于源码，不能塞进 client.js 的 bundle
       （base64 会把 14MB 再放大三分之一，而且首屏解码一次没意义）。所以由 Host
       以 HTTP 提供，页面按需拉取，浏览器自己处理缓冲、循环与 seek。

       只服务白名单里的六个文件，路径永远是 `media/<白名单键>`——这个路由没有
       办法读到别处，和音频上传路由的"只写自己的目录"是同一条边界。Range 必须
       支持：<video> 循环与 seek 会发 `Range: bytes=...`，不回 206 的话 A 段
       循环会被浏览器整段重下，或者干脆不循环。 */
    const MEDIA_ROUTE = '/theme-endfield/media';
    const MEDIA_FILES = {
      'video/A.mp4': 'video/mp4',
      'video/B.mp4': 'video/mp4',
      'video/B_rev.mp4': 'video/mp4',
      'video/C.mp4': 'video/mp4',
      'audio/loop.m4a': 'audio/mp4',
      'audio/rest.m4a': 'audio/mp4',
    };

    /**
     * Resolve one request to a file window. Pure apart from statting the file, so
     * the range maths can be asserted without a socket.
     *
     * @param url - the request URL (query string ignored).
     * @param rangeHeader - the request's Range header, if any.
     * @returns `{ status, file, type, start, end, total }`, or `{ status: 404 }`.
     */
    function resolveMediaRequest(url, rangeHeader) {
      /* Required locally: the host bundle is one module, but its fragments keep
         their own require scope (same convention as the audio install block). */
      const path = require('path');
      const fs = require('fs');
      const pathname = String(url || '').split('?')[0];
      if (!pathname.startsWith(MEDIA_ROUTE + '/')) return { status: 404 };
      const key = decodeURIComponent(pathname.slice((MEDIA_ROUTE + '/').length));
      const type = MEDIA_FILES[key];
      if (type === undefined) return { status: 404 };
      /* The whitelist key is also the path suffix; rejecting anything containing
         a separator keeps `..` from becoming a directory traversal even if a
         future key is added carelessly. */
      if (key.split('/').some((part) => part === '..' || part === '')) return { status: 404 };
      const file = path.join(__dirname, 'media', key);
      let total = 0;
      try { total = fs.statSync(file).size; } catch (error) { return { status: 404 }; }
      const header = String(rangeHeader || '').trim();
      const match = /^bytes=(\d*)-(\d*)$/.exec(header);
      if (match === null) return { status: 200, file, type, start: 0, end: total - 1, total };
      const hasStart = match[1] !== '';
      const hasEnd = match[2] !== '';
      if (!hasStart && !hasEnd) return { status: 416, file, type, total };
      let start;
      let end;
      if (!hasStart) {
        const suffix = Number.parseInt(match[2], 10);
        if (!Number.isFinite(suffix) || suffix <= 0) return { status: 416, file, type, total };
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = Number.parseInt(match[1], 10);
        end = hasEnd ? Number.parseInt(match[2], 10) : total - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
        return { status: 416, file, type, total };
      }
      return { status: 206, file, type, start, end: Math.min(end, total - 1), total };
    }

    /** Register the media route on whatever webServer the host has, if any. */
    function registerMediaBridge(ctx) {
      const install = (server) => {
        if (server === undefined || server === null || typeof server.register !== 'function') return;
        const handler = (req, res) => {
          const fs = require('fs');
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.writeHead(405, { 'content-type': 'text/plain' });
            res.end();
            return;
          }
          const resolved = resolveMediaRequest(req.url, req.headers && req.headers.range);
          if (resolved.status === 404) {
            res.writeHead(404, { 'content-type': 'text/plain' });
            res.end();
            return;
          }
          if (resolved.status === 416) {
            res.writeHead(416, { 'content-range': 'bytes */' + String(resolved.total) });
            res.end();
            return;
          }
          const headers = {
            'content-type': resolved.type,
            'content-length': String(resolved.end - resolved.start + 1),
            'accept-ranges': 'bytes',
            'cache-control': 'public, max-age=86400',
          };
          if (resolved.status === 206) {
            headers['content-range'] = 'bytes ' + String(resolved.start) + '-' + String(resolved.end) + '/' + String(resolved.total);
          }
          res.writeHead(resolved.status, headers);
          if (req.method === 'HEAD') { res.end(); return; }
          const stream = fs.createReadStream(resolved.file, { start: resolved.start, end: resolved.end });
          stream.on('error', () => { try { res.destroy(); } catch (error) { /* already gone */ } });
          stream.pipe(res);
        };
        try {
          server.register({ kind: 'prefix', path: MEDIA_ROUTE, handler });
        } catch (error) {
          /* A route that cannot register only costs the video background; the
             theme itself must keep working. */
        }
      };
      const direct = (() => { try { return ctx.get('webServer'); } catch (error) { return undefined; } })();
      if (direct !== undefined) install(direct);
      else if (typeof ctx.inject === 'function') {
        try { ctx.inject(['webServer'], (scope) => install(scope && scope.webServer)); } catch (error) { /* optional service */ }
      }
    }
