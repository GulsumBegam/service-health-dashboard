const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const routes = {
  '/api/services': require('./api/services'),
  '/api/summary': require('./api/summary'),
  '/api/daily': require('./api/daily')
};
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function createServer() {
  return http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const route = routes[pathname.replace(/\.js$/, '')];
  if (route) return route(req, res);

  const publicRoot = path.resolve(root, 'public');
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(publicRoot, relative);
  const fromPublicRoot = path.relative(publicRoot, file);
  if (fromPublicRoot.startsWith('..') || path.isAbsolute(fromPublicRoot)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.readFile(file, (error, content) => {
    if (error) return res.writeHead(404).end('Not found');
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(content);
  });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => console.log(`Service dashboard: http://localhost:${port}`));
}

module.exports = { createServer };
