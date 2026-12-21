import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms'
import { By } from '@angular/platform-browser'

import { TrimWhitespaceDirective } from './trim-whitespace.directive'

@Component({
  template: `<form [formGroup]="form">
    <input type="text" formControlName="name" appTrimWhitespace />
    <textarea formControlName="description" appTrimWhitespace></textarea>
    <input type="text" formControlName="untouched" />
  </form>`,
  imports: [ReactiveFormsModule, TrimWhitespaceDirective]
})
class TestHostComponent {
  form = new FormGroup({
    name: new FormControl(''),
    description: new FormControl(''),
    untouched: new FormControl('')
  })
}

describe('TrimWhitespaceDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>
  let host: TestHostComponent

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [TestHostComponent] })
    fixture = TestBed.createComponent(TestHostComponent)
    host = fixture.componentInstance
    fixture.detectChanges()
  })

  function typeAndBlur(selector: string, value: string): void {
    const element = fixture.debugElement.query(By.css(selector))
    element.nativeElement.value = value
    element.nativeElement.dispatchEvent(new Event('input'))
    element.nativeElement.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
    fixture.detectChanges()
  }

  it('should keep whitespaces while typing', () => {
    const element = fixture.debugElement.query(By.css('input[formcontrolname="name"], input[formControlName="name"]'))
    element.nativeElement.value = '  a b  '
    element.nativeElement.dispatchEvent(new Event('input'))

    expect(host.form.controls['name'].value).toBe('  a b  ')
  })

  it('should trim input on blur and update the model', () => {
    typeAndBlur('input[formControlName="name"]', '  trimmed  ')

    expect(host.form.controls['name'].value).toBe('trimmed')
    expect(fixture.debugElement.query(By.css('input[formControlName="name"]')).nativeElement.value).toBe('trimmed')
  })

  it('should trim textarea on blur', () => {
    typeAndBlur('textarea[formControlName="description"]', '  a sentence  ')

    expect(host.form.controls['description'].value).toBe('a sentence')
  })

  it('should leave already trimmed values untouched', () => {
    typeAndBlur('input[formControlName="name"]', 'trimmed')

    expect(host.form.controls['name'].value).toBe('trimmed')
  })

  it('should not affect inputs without the directive', () => {
    const element = fixture.debugElement.query(By.css('input[formControlName="untouched"]'))
    element.nativeElement.value = '  untouched  '
    element.nativeElement.dispatchEvent(new Event('input'))
    element.nativeElement.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
    fixture.detectChanges()

    expect(host.form.controls['untouched'].value).toBe('  untouched  ')
  })

  it('should ignore blur events without a string target value', () => {
    const directive = fixture.debugElement
      .query(By.css('input[formControlName="name"]'))
      .injector.get(TrimWhitespaceDirective)

    // event without target (defensive guard)
    directive.onTrimBlur({ target: null } as unknown as FocusEvent)

    expect(host.form.controls['name'].value).toBe('')
  })
})
