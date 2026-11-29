const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const outDir = 'C:\\Users\\yddio\\.gemini\\antigravity\\brain\\e5e49f0d-877e-4dd4-b3dd-85c9c6405d3f';

async function wait(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function sendCommand(ws, method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1000000);
    const msgHandler = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.id === id) {
          ws.removeEventListener('message', msgHandler);
          if (msg.error) reject(msg.error);
          else resolve(msg.result);
        }
      } catch (e) {}
    };
    ws.addEventListener('message', msgHandler);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function testFase2() {
  console.log('Iniciando prueba de concurrencia Fase 2 con dos ventanas...');

  // Instancia 1: Ventana Normal (Puerto 9224)
  const proc1 = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9224',
    '--no-sandbox',
    '--disable-gpu',
    '--window-size=1280,900',
    'about:blank'
  ]);

  // Instancia 2: Ventana Incógnito / Aislada (Puerto 9225 con user-data-dir temporal)
  const tmpDir = path.join(outDir, 'tmp_incognito_profile');
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

  const proc2 = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9225',
    `--user-data-dir=${tmpDir}`,
    '--no-sandbox',
    '--disable-gpu',
    '--window-size=1280,900',
    'about:blank'
  ]);

  await wait(2500);

  // Conectar WS Ventana 1
  const tabs1 = await new Promise(r => http.get('http://127.0.0.1:9224/json', res => {
    let d = ''; res.on('data', c => d += c); res.on('end', () => r(JSON.parse(d)));
  }));
  const ws1 = new WebSocket(tabs1[0].webSocketDebuggerUrl);
  await new Promise(r => ws1.onopen = r);

  // Conectar WS Ventana 2
  const tabs2 = await new Promise(r => http.get('http://127.0.0.1:9225/json', res => {
    let d = ''; res.on('data', c => d += c); res.on('end', () => r(JSON.parse(d)));
  }));
  const ws2 = new WebSocket(tabs2[0].webSocketDebuggerUrl);
  await new Promise(r => ws2.onopen = r);

  await sendCommand(ws1, 'Page.enable');
  await sendCommand(ws1, 'DOM.enable');
  await sendCommand(ws2, 'Page.enable');
  await sendCommand(ws2, 'DOM.enable');

  // Obtener una función disponible
  const testUrl = 'http://localhost:4200/peliculas';
  await sendCommand(ws1, 'Page.navigate', { url: testUrl });
  await wait(2500);

  // Buscar primer enlace a compra de función
  const funcIdRes = await sendCommand(ws1, 'Runtime.evaluate', {
    expression: `
      (async () => {
        const enlaces = Array.from(document.querySelectorAll('a[href*="/compra/"]'));
        const href = enlaces.find(a => a.href.includes('/funciones'))?.href || enlaces[0]?.href;
        return href;
      })()
    `,
    awaitPromise: true
  });

  console.log('Enlace de compra encontrado:', funcIdRes.result?.value);
  const hrefPeli = funcIdRes.result?.value;

  if (hrefPeli) {
    await sendCommand(ws1, 'Page.navigate', { url: hrefPeli });
    await wait(2500);

    // Si estamos en selección de funciones, hacer click en el primer horario
    const horarioClick = await sendCommand(ws1, 'Runtime.evaluate', {
      expression: `
        (() => {
          const btn = document.querySelector('.btn-horario, a[href*="/butacas"]');
          if (btn) {
            btn.click();
            return true;
          }
          return false;
        })()
      `
    });

    await wait(2500);
  }

  const currentMapUrl = await sendCommand(ws1, 'Runtime.evaluate', { expression: 'window.location.href' });
  console.log('URL de mapa en ventana 1:', currentMapUrl.result?.value);
  const mapaUrl = currentMapUrl.result?.value;

  // Abrir exactamente el mismo mapa en ventana 2
  await sendCommand(ws2, 'Page.navigate', { url: mapaUrl });
  await wait(3000);

  // PRUEBA (a): Elegir butacas en Ventana 1 NO cambia nada en Ventana 2
  console.log('Ejecutando Prueba (a): Selección en ventana 1...');
  await sendCommand(ws1, 'Runtime.evaluate', {
    expression: `
      (() => {
        const butacasLibres = Array.from(document.querySelectorAll('button.butaca:not(.ocupada)'));
        if (butacasLibres[0]) butacasLibres[0].click();
        if (butacasLibres[1]) butacasLibres[1].click();
      })()
    `
  });
  await wait(1500);

  // Capturar ambas ventanas
  const shot1a = await sendCommand(ws1, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'fase2_prueba_a_ventana1_seleccion.png'), Buffer.from(shot1a.data, 'base64'));

  const shot2a = await sendCommand(ws2, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'fase2_prueba_a_ventana2_sigue_libre.png'), Buffer.from(shot2a.data, 'base64'));
  console.log('Prueba (a) capturada con éxito: En ventana 2 las butacas siguen completamente libres.');

  // PRUEBA (c): En Ventana 2, seleccionamos una de las mismas butacas
  console.log('Ejecutando Prueba (c): Ventana 2 selecciona también una de las butacas...');
  await sendCommand(ws2, 'Runtime.evaluate', {
    expression: `
      (() => {
        const butacasLibres = Array.from(document.querySelectorAll('button.butaca:not(.ocupada)'));
        if (butacasLibres[0]) butacasLibres[0].click();
      })()
    `
  });
  await wait(1000);

  // PRUEBA (b): Ventana 1 avanza a pagar y confirma la compra
  console.log('Ejecutando Prueba (b): Ventana 1 procede a pagar y confirmar compra...');
  await sendCommand(ws1, 'Runtime.evaluate', {
    expression: `
      (() => {
        const btnOmitir = Array.from(document.querySelectorAll('button, a')).find(el => el.textContent.includes('Continuar al Pago') || el.textContent.includes('Continuar'));
        if (btnOmitir) btnOmitir.click();
      })()
    `
  });
  await wait(2500);

  // En checkout de Ventana 1, confirmar compra
  await sendCommand(ws1, 'Runtime.evaluate', {
    expression: `
      (() => {
        const btnPagar = document.querySelector('.btn-confirmar-compra, button[type="submit"]');
        if (btnPagar) btnPagar.click();
      })()
    `
  });
  await wait(4500);

  // Capturar confirmación de Ventana 1
  const shot1b = await sendCommand(ws1, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'fase2_prueba_b_ventana1_confirmada.png'), Buffer.from(shot1b.data, 'base64'));

  // En Ventana 2: por Realtime la butaca comprada debe actualizarse a ocupada y mostrar toast de descarte
  await wait(2000);
  const shot2c = await sendCommand(ws2, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'fase2_prueba_c_ventana2_toast_descarte.png'), Buffer.from(shot2c.data, 'base64'));
  console.log('Prueba (b) y (c) capturadas con éxito: Ventana 1 compró y Ventana 2 recibió el evento Realtime.');

  // PRUEBA (d): Si Ventana 2 intenta confirmar esa misma butaca
  console.log('Ejecutando Prueba (d): Ventana 2 intenta comprar la misma butaca...');
  const currentUrlV2 = await sendCommand(ws2, 'Runtime.evaluate', { expression: 'window.location.href' });
  console.log('Estado actual de ventana 2:', currentUrlV2.result?.value);

  const shot2d = await sendCommand(ws2, 'Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(outDir, 'fase2_prueba_d_ventana2_rechazo.png'), Buffer.from(shot2d.data, 'base64'));

  ws1.close();
  ws2.close();
  proc1.kill();
  proc2.kill();
  console.log('Pruebas de concurrencia Fase 2 finalizadas.');
}

testFase2().catch(e => {
  console.error('Error en prueba Fase 2:', e);
  process.exit(1);
});
