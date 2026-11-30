import { FormControl } from '@angular/forms';
import { LIMITES_PROPUESTA, largoRecortado, mensajeErrorCampo, mensajeErrorPropuesta, ordenarPropuestas } from './propuestas';

describe('largoRecortado (límites del formulario de propuestas)', () => {
  const titulo = largoRecortado(LIMITES_PROPUESTA.titulo.min, LIMITES_PROPUESTA.titulo.max);
  const texto = largoRecortado(LIMITES_PROPUESTA.descripcion.min, LIMITES_PROPUESTA.descripcion.max);
  const v = (fn: ReturnType<typeof largoRecortado>, valor: string) => fn(new FormControl(valor));

  it('título: 2 a 150 caracteres', () => {
    expect(v(titulo, '')).toEqual({ requerido: true });
    expect(v(titulo, 'A')).toEqual({ muyCorto: { min: 2, actual: 1 } });
    expect(v(titulo, 'Up')).toBeNull();
    expect(v(titulo, 'x'.repeat(150))).toBeNull();
    expect(v(titulo, 'x'.repeat(151))).toEqual({ muyLargo: { max: 150, actual: 151 } });
  });

  it('descripción y motivo: 10 a 1000 caracteres', () => {
    expect(v(texto, 'corta')).toEqual({ muyCorto: { min: 10, actual: 5 } });
    expect(v(texto, 'x'.repeat(10))).toBeNull();
    expect(v(texto, 'x'.repeat(1000))).toBeNull();
    expect(v(texto, 'x'.repeat(1001))).toEqual({ muyLargo: { max: 1000, actual: 1001 } });
  });

  it('no cuenta los espacios de los extremos', () => {
    expect(v(texto, '                    ')).toEqual({ requerido: true });
    expect(v(titulo, '   A   ')).toEqual({ muyCorto: { min: 2, actual: 1 } });
  });
});

describe('mensajeErrorCampo', () => {
  it('arma mensajes claros', () => {
    expect(mensajeErrorCampo({ requerido: true }, 'el título')).toBe('Completá el título.');
    expect(mensajeErrorCampo({ muyCorto: { min: 10, actual: 3 } }, 'la descripción')).toBe('La descripción tiene que tener al menos 10 caracteres.');
    expect(mensajeErrorCampo({ muyLargo: { max: 150, actual: 160 } }, 'el título')).toBe('El título puede tener hasta 150 caracteres (tiene 160).');
    expect(mensajeErrorCampo(null, 'el título')).toBeNull();
  });
});

describe('mensajeErrorPropuesta', () => {
  it('traduce el índice único (ya hay una pendiente)', () => {
    expect(mensajeErrorPropuesta({ code: '23505', message: 'duplicate key value violates unique constraint' })).toBe(
      'Ya tenés una propuesta pendiente. Cuando el cine la revise vas a poder enviar otra.'
    );
  });
  it('otros errores conservan el detalle', () => {
    expect(mensajeErrorPropuesta({ code: 'XX', message: 'falló' })).toBe('No pudimos enviar la propuesta: falló');
    expect(mensajeErrorPropuesta(null)).toBe('No pudimos enviar la propuesta. Probá de nuevo.');
  });
});

describe('ordenarPropuestas', () => {
  it('pendientes primero y, dentro de cada grupo, las más nuevas primero', () => {
    const r = ordenarPropuestas([
      { id: 'a', estado: 'aceptada' as const, creada_en: '2026-11-30T10:00:00Z' },
      { id: 'b', estado: 'pendiente' as const, creada_en: '2026-11-29T10:00:00Z' },
      { id: 'c', estado: 'rechazada' as const, creada_en: '2026-11-30T12:00:00Z' },
      { id: 'd', estado: 'pendiente' as const, creada_en: '2026-11-30T09:00:00Z' },
    ]);
    expect(r.map((x) => x.id)).toEqual(['d', 'b', 'c', 'a']);
  });
});
