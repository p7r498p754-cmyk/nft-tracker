import html from './index.html';
import app from './app.js.txt';
import snapshot from './market.json';

const routes = new Map([
  ['/', ['text/html', html]],
  ['/app.js', ['text/javascript', app]],
  ['/market.json', ['application/json', JSON.stringify(snapshot)]],
]);
export default {
  fetch(request) {
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    const route = routes.get(new URL(request.url).pathname);
    if (!route) return new Response(null,{status:404});
    return new Response(request.method==='HEAD'?null:route[1], {headers:{
      'Content-Type':route[0]+'; charset=utf-8',
      'Cache-Control':'public, max-age=60',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src https://cdn.changes.tg https://nft.fragment.com; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"
    }});
  }
};
