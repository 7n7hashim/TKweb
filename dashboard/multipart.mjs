/* Minimal multipart/form-data parser — enough for the dashboard's photo uploads, and no
   dependency. Works on the raw body Buffer; returns { fields, files }, each file
   { name, filename, type, data }. Rejects nothing: size is capped by the caller. */

const CRLF = Buffer.from('\r\n');

export function parseMultipart(body, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) throw new Error('no multipart boundary');
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());

  const fields = {};
  const files = [];
  let i = body.indexOf(boundary);
  if (i < 0) throw new Error('boundary not found in body');

  while (i >= 0) {
    i += boundary.length;
    if (body[i] === 0x2d && body[i + 1] === 0x2d) break;      // closing "--"
    i += 2;                                                     // the CRLF after the boundary
    const headEnd = body.indexOf(Buffer.from('\r\n\r\n'), i);
    if (headEnd < 0) break;
    const head = body.slice(i, headEnd).toString('utf8');
    const next = body.indexOf(boundary, headEnd);
    const end = next < 0 ? body.length : next - CRLF.length;
    const data = body.slice(headEnd + 4, end);

    const name = (/name="([^"]*)"/i.exec(head) || [])[1];
    const filename = (/filename="([^"]*)"/i.exec(head) || [])[1];
    const type = (/Content-Type:\s*([^\r\n]+)/i.exec(head) || [])[1];

    if (name) {
      if (filename !== undefined) {
        if (filename) files.push({ name, filename, type: (type || '').trim(), data });
      } else {
        fields[name] = data.toString('utf8');
      }
    }
    i = next;
  }
  return { fields, files };
}
