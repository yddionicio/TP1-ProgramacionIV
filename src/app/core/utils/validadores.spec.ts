import { FormControl, FormGroup } from '@angular/forms';
import {
  contrasenasCoincidentesValidador,
  fechaNacimientoValidador,
  partesFecha,
  passwordPoliticaValidador,
} from './validadores';

const conFecha = (valor: string) => fechaNacimientoValidador(new FormGroup({ fechaNacimiento: new FormControl(valor) }));

describe('partesFecha (DD/MM/AAAA)', () => {
  it('separa día, mes y año', () => {
    expect(partesFecha('07/03/2008')).toEqual({ dia: 7, mes: 3, anio: 2008 });
    expect(partesFecha(' 31/12/1999 ')).toEqual({ dia: 31, mes: 12, anio: 1999 });
  });

  it('null si no respeta el formato', () => {
    expect(partesFecha('7/3/2008')).toBeNull();
    expect(partesFecha('2008-03-07')).toBeNull();
    expect(partesFecha('07/03/08')).toBeNull();
    expect(partesFecha(null)).toBeNull();
  });
});

describe('fechaNacimientoValidador', () => {
  it('acepta una fecha real y pasada', () => {
    expect(conFecha('15/06/1990')).toBeNull();
    expect(conFecha('29/02/2004')).toBeNull(); // bisiesto
  });

  it('acepta menores (la edad se controla al comprar, no al registrarse)', () => {
    const anio = new Date().getFullYear() - 10;
    expect(conFecha(`01/01/${anio}`)).toBeNull();
  });

  it('marca fecha incompleta, formato y fecha inexistente', () => {
    expect(conFecha('')).toEqual({ fechaIncompleta: true });
    expect(conFecha('1990-06-15')).toEqual({ fechaFormato: true });
    expect(conFecha('31/02/2000')).toEqual({ fechaInvalida: true });
    expect(conFecha('29/02/2003')).toEqual({ fechaInvalida: true }); // no bisiesto
    expect(conFecha('10/13/2000')).toEqual({ fechaInvalida: true });
  });

  it('rechaza fechas futuras y años anteriores a 1900', () => {
    const anio = new Date().getFullYear() + 1;
    expect(conFecha(`01/01/${anio}`)).toEqual({ fechaFutura: true });
    expect(conFecha('01/01/1899')).toEqual({ anioInvalido: true });
  });
});

describe('passwordPoliticaValidador', () => {
  const validar = (v: string) => passwordPoliticaValidador(new FormControl(v));

  it('pide 8 caracteres o más', () => {
    expect(validar('Ab1')).toEqual({ minlength: { requiredLength: 8, actualLength: 3 } });
  });

  it('pide al menos una mayúscula y un número', () => {
    expect(validar('abcdefg1')).toEqual({ passwordDebil: true });
    expect(validar('Abcdefgh')).toEqual({ passwordDebil: true });
    expect(validar('Abcdefg1')).toBeNull();
  });

  it('vacío lo deja a Validators.required', () => {
    expect(validar('')).toBeNull();
  });
});

describe('contrasenasCoincidentesValidador', () => {
  const grupo = (a: string, b: string) =>
    contrasenasCoincidentesValidador(new FormGroup({ password: new FormControl(a), confirmarPassword: new FormControl(b) }));

  it('error solo si las dos están escritas y son distintas', () => {
    expect(grupo('Abcdefg1', 'Abcdefg2')).toEqual({ noCoinciden: true });
    expect(grupo('Abcdefg1', 'Abcdefg1')).toBeNull();
    expect(grupo('Abcdefg1', '')).toBeNull();
  });
});
