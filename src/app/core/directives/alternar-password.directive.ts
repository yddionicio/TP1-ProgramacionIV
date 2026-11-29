import { Directive, HostListener, Input } from '@angular/core';

@Directive({
  selector: 'button[appAlternarPassword]',
  standalone: true,
  exportAs: 'alternarPassword',
})
export class AlternarPasswordDirective {
  @Input('appAlternarPassword') inputElement!: HTMLInputElement;

  visible = false;

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent) {
    event.preventDefault();
    this.visible = !this.visible;
    if (this.inputElement) {
      this.inputElement.type = this.visible ? 'text' : 'password';
    }
  }
}
