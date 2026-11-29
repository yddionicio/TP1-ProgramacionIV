import { Directive, ElementRef, HostListener, Input } from '@angular/core';

@Directive({
  selector: 'img[appImgFallback]',
  standalone: true,
})
export class ImgFallbackDirective {
  @Input('appImgFallback') titulo: string = 'Película';

  private yaFallo = false;

  constructor(private el: ElementRef<HTMLImageElement>) {}

  @HostListener('error')
  onError() {
    if (this.yaFallo) return;
    this.yaFallo = true;

    const texto = encodeURIComponent(this.titulo || 'CineApp');
    // Generar un poster SVG estilizado con la paleta Obsidian Cyan
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">
        <defs>
          <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#151A23"/>
            <stop offset="100%" stop-color="#0B0E14"/>
          </linearGradient>
        </defs>
        <rect width="400" height="600" fill="url(#grad)" stroke="#26263A" stroke-width="2"/>
        <circle cx="200" cy="240" r="48" fill="#1E2532" stroke="#00E5FF" stroke-width="2"/>
        <polygon points="190,220 222,240 190,260" fill="#00E5FF"/>
        <text x="200" y="340" font-family="'Space Grotesk', sans-serif" font-size="20" font-weight="bold" fill="#FFFFFF" text-anchor="middle">
          ${decodeURIComponent(texto)}
        </text>
        <text x="200" y="375" font-family="'Plus Jakarta Sans', sans-serif" font-size="13" font-weight="600" fill="#00E5FF" text-anchor="middle" letter-spacing="1">
          CINEAPP
        </text>
      </svg>
    `.trim();

    this.el.nativeElement.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
}
