import { Notificacion, agregarNotificacion, contarNoLeidas, horaRelativa, urlInterna, destinoNotificacion } from './notificaciones';

const n = (id: string, creada_en: string, leida = false): Notificacion => ({
  id, usuario_id: 'u1', tipo: 'propuesta', titulo: 't' + id, mensaje: 'm', url: null, datos: null, leida, creada_en,
});

describe('contarNoLeidas', () => {
  it('cuenta solo las que no están leídas', () => {
    expect(contarNoLeidas([])).toBe(0);
    expect(contarNoLeidas([n('a', '2026-11-30T10:00:00Z'), n('b', '2026-11-30T09:00:00Z', true), n('c', '2026-11-30T08:00:00Z')])).toBe(2);
  });
});

describe('agregarNotificacion', () => {
  const lista = [n('b', '2026-11-30T09:00:00Z'), n('a', '2026-11-30T08:00:00Z')];

  it('pone la nueva primero', () => {
    expect(agregarNotificacion(lista, n('c', '2026-11-30T10:00:00Z')).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });

  it('no duplica si ya estaba (Realtime después de una recarga) y respeta el orden por fecha', () => {
    const r = agregarNotificacion(lista, n('b', '2026-11-30T09:00:00Z'));
    expect(r.map((x) => x.id)).toEqual(['b', 'a']);
  });

  it('recorta a las más nuevas', () => {
    expect(agregarNotificacion(lista, n('c', '2026-11-30T10:00:00Z'), 2).map((x) => x.id)).toEqual(['c', 'b']);
  });
});

describe('horaRelativa', () => {
  const ahora = new Date('2026-11-30T15:00:00Z');
  it('textos cortos según el tiempo transcurrido', () => {
    expect(horaRelativa('2026-11-30T14:59:30Z', ahora)).toBe('recién');
    expect(horaRelativa('2026-11-30T14:55:00Z', ahora)).toBe('hace 5 min');
    expect(horaRelativa('2026-11-30T12:00:00Z', ahora)).toBe('hace 3 h');
    expect(horaRelativa('2026-11-29T14:00:00Z', ahora)).toBe('ayer');
    expect(horaRelativa('2026-11-26T15:00:00Z', ahora)).toBe('hace 4 días');
  });

  it('más de una semana: la fecha en hora de Buenos Aires', () => {
    expect(horaRelativa('2026-11-01T02:00:00Z', ahora)).toBe('31/10/2026');
  });

  it('fecha futura (reloj atrasado) cuenta como recién; fecha inválida, vacío', () => {
    expect(horaRelativa('2026-11-30T16:00:00Z', ahora)).toBe('recién');
    expect(horaRelativa('no', ahora)).toBe('');
  });
});

describe('urlInterna', () => {
  it('solo acepta rutas de la app', () => {
    expect(urlInterna('/perfil?tab=propuestas')).toBe('/perfil?tab=propuestas');
    expect(urlInterna('https://otro.sitio')).toBeNull();
    expect(urlInterna('//otro.sitio')).toBeNull();
    expect(urlInterna(null)).toBeNull();
  });

  it('función cancelada con compra lleva a la reubicación; sin compra, a su url', () => {
    const compra = '26bc189a-82e2-422a-a02c-a092efb36191';
    expect(destinoNotificacion({ tipo: 'funcion_cancelada', url: '/perfil?tab=entradas', datos: { compra_id: compra } })).toBe(`/compra/reubicar/${compra}`);
    expect(destinoNotificacion({ tipo: 'funcion_cancelada', url: '/perfil?tab=entradas', datos: { compra_id: '../x' } })).toBe('/perfil?tab=entradas');
    expect(destinoNotificacion({ tipo: 'propuesta', url: '/perfil', datos: { compra_id: compra } })).toBe('/perfil');
  });
});
