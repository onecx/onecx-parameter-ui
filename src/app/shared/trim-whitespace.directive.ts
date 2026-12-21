import { Directive, EventEmitter, inject, Output } from '@angular/core'
import { NgControl } from '@angular/forms'

/**
 * Trims leading/trailing whitespace of text inputs - but only BLUR-WISE.
 *
 * While typing, the raw value (including internal whitespaces) is passed to
 * the form control untouched, so users can freely enter sentences. Only when
 * the input loses focus is the value trimmed before it is written to the model.
 *
 * Scoped to the elements the directive is applied to (attribute selector) -
 * it does NOT modify any global prototype (an earlier implementation patched
 * DefaultValueAccessor, which affected every text input of the whole
 * portal/shell and trimmed on every keystroke).
 *
 * Only string values are trimmed; non-string values (e.g. numbers of a
 * NumberValueAccessor) are passed through unchanged.
 */
@Directive({
  selector: 'input[appTrimWhitespace], textarea[appTrimWhitespace]',
  host: { '(blur)': 'onTrimBlur($event)' }
})
export class TrimWhitespaceDirective {
  /** Emits the trimmed value so the host element can sync its displayed value. */
  @Output() public trimmed = new EventEmitter<string>()

  private readonly ngControl = inject(NgControl, { self: true })

  public onTrimBlur(event: FocusEvent): void {
    const element = event.target as HTMLInputElement | HTMLTextAreaElement | null
    if (!element || typeof element.value !== 'string') return
    const trimmed = element.value.trim()
    if (trimmed !== element.value) {
      element.value = trimmed
      // write the trimmed value to the control - viewToModelUpdate() only emits
      // an event for the value accessor, it does NOT update the control value
      this.ngControl.control?.setValue(trimmed, { emitEvent: false })
      this.ngControl.viewToModelUpdate(trimmed)
      this.trimmed.emit(trimmed)
    }
  }
}
