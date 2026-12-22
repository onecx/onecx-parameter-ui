import { Directive, ElementRef, inject } from '@angular/core'

@Directive({
  selector: '[appTooltipOnOverflow]',
  exportAs: 'appTooltipOnOverflow',
  host: {
    '(mouseenter)': 'checkOverflow()',
    '(mouseleave)': 'clearOverflow()'
  }
})
export class TooltipOnOverflowDirective {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef)
  public isOverflowing = false

  public checkOverflow(): void {
    const element = this.element.nativeElement
    this.isOverflowing = element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth
  }

  public clearOverflow(): void {
    this.isOverflowing = false
  }
}
