import { Component, Input, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Review } from '../../../../core/models/review.model';

@Component({
  selector: 'app-review-list',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './review-list.component.html',
  styleUrl: './review-list.component.scss',
})
export class ReviewList {
  @Input({ required: true }) resenas: any[] = [];

  promedio = computed(() => {
    if (!this.resenas || this.resenas.length === 0) return 0;
    return this.resenas.reduce((acc, r) => acc + (r.puntuacion || 0), 0) / this.resenas.length;
  });
}
