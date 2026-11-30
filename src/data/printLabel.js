// Prints just the asset label (QR code with the tag underneath), sized for a
// 2 x 2 in sticker, through a hidden iframe so the rest of the page isn't printed.
export function printAssetLabel(tag, svg) {
  if (!svg) return;
  const qr = svg.cloneNode(true);
  qr.setAttribute('width', '100%');
  qr.setAttribute('height', '100%');

  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);

  const doc = frame.contentDocument;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Asset label</title><style>
    @page { size: 2in 2in; margin: 0; }
    html, body { margin: 0; }
    .label { width: 2in; height: 2in; box-sizing: border-box; padding: 0.12in; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.06in; font-family: Arial, Helvetica, sans-serif; }
    .qr { width: 1.45in; height: 1.45in; }
    .tag { font-size: 13pt; font-weight: 700; letter-spacing: 0.5px; }
  </style></head><body><div class="label"><div class="qr">${new XMLSerializer().serializeToString(qr)}</div><div class="tag"></div></div></body></html>`);
  doc.close();
  doc.querySelector('.tag').textContent = tag;

  const cleanup = () => setTimeout(() => frame.remove(), 500);
  frame.contentWindow.addEventListener('afterprint', cleanup);
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(cleanup, 60000);
  }, 100);
}
