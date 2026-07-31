const http = require('http');
const fs = require('fs');
const path = require('path');

const port = process.env.PORT || 3000;
const host = '127.0.0.1';
const indexPath = path.join(__dirname, 'index.html');

const otpStore = new Map();

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1e6) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'GET' && url.pathname === '/') {
    fs.readFile(indexPath, 'utf8', (err, html) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end('Failed to load page');
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/send-otp') {
    try {
      const { email } = await readBody(req);

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        sendJson(res, 400, { ok: false, message: 'Please provide a valid email address.' });
        return;
      }

      const otp = generateOtp();
      otpStore.set(email.trim().toLowerCase(), otp);

      sendJson(res, 200, {
        ok: true,
        message: `OTP sent to ${email}.`,
        otp,
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, message: 'Invalid JSON payload.' });
    }
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/verify-otp') {
    try {
      const { email, otp } = await readBody(req);

      if (!email || !otp) {
        sendJson(res, 400, { ok: false, message: 'Email and OTP are required.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const savedOtp = otpStore.get(normalizedEmail);

      if (!savedOtp) {
        sendJson(res, 404, { ok: false, message: 'No OTP was requested for this email.' });
        return;
      }

      if (String(otp) === String(savedOtp)) {
        otpStore.delete(normalizedEmail);
        sendJson(res, 200, { ok: true, message: 'Email verified successfully. You are now logged in.' });
      } else {
        sendJson(res, 401, { ok: false, message: 'The verification code is incorrect.' });
      }
    } catch (error) {
      sendJson(res, 400, { ok: false, message: 'Invalid JSON payload.' });
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, message: 'Route not found.' }));
});

server.listen(port, host, () => {
  console.log(`OTP backend running at http://${host}:${port}`);
});
