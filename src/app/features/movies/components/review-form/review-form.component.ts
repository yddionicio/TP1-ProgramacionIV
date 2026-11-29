import { Component, EventEmitter, Output, Input, inject } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';

@Component({
  selector: 'app-review-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './review-form.component.html',
  styleUrl: './review-form.component.scss',
})
export class ReviewForm {
  private fb = inject(FormBuilder);

  @Input() enviando = false;
  @Input() estaAutenticado = false;
  @Output() enviar = new EventEmitter<{ puntuacion: number; comentario: string }>();

  form = this.fb.group({
    puntuacion: [0, [Validators.required, Validators.min(1), Validators.max(5)]],
    comentario: ['', [Validators.required, Validators.maxLength(300)]],
  });

  elegirPuntuacion(valor: number) {
    this.form.patchValue({ puntuacion: valor });
  }

  onSubmit() {
    if (this.form.invalid) return;
    this.enviar.emit(this.form.getRawValue() as { puntuacion: number; comentario: string });
    this.form.reset({ puntuacion: 0, comentario: '' });
  }

  caracteresRestantes(): number {
    const longitud = this.form.value.comentario?.length ?? 0;
    return 300 - longitud;
  }
}
