import { Component } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'

import { TooltipModule } from 'primeng/tooltip'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { TooltipOnOverflowDirective } from './tooltip-on-overflow.directive'

@Component({
  imports: [TooltipModule, TooltipOnOverflowDirective],
  template: `
    <div #overflow="appTooltipOnOverflow" appTooltipOnOverflow [pTooltip]="overflow.isOverflowing ? text : ''">
      {{ text }}
    </div>
  `,
  styles: `
    div {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      overflow-wrap: anywhere;
      width: 100px;
    }
  `
})
class TestHostComponent {
  public text = 'A long parameter value '.repeat(20)
}

describe('TooltipOnOverflowDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>
  let cell: HTMLElement

  function initTestComponent(): void {
    fixture = TestBed.createComponent(TestHostComponent)
    document.body.appendChild(fixture.nativeElement)
    fixture.detectChanges()
    cell = fixture.nativeElement.querySelector('div')
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideTranslateTestingService({
          de: require('/src/assets/i18n/de.json'),
          en: require('/src/assets/i18n/en.json')
        })
      ]
    })
    initTestComponent()
  })

  afterEach(() => {
    fixture.destroy()
    fixture.nativeElement.remove()
  })

  it('should show the full text when two lines are truncated', () => {
    expect(cell.scrollHeight).toBeGreaterThan(cell.clientHeight)

    cell.dispatchEvent(new Event('mouseenter'))
    fixture.detectChanges()

    expect(document.querySelector('.p-tooltip-text')?.textContent).toBe(fixture.componentInstance.text)
  })

  it('should show the full text when it overflows horizontally', () => {
    spyOnProperty(cell, 'scrollHeight', 'get').and.returnValue(20)
    spyOnProperty(cell, 'clientHeight', 'get').and.returnValue(20)
    spyOnProperty(cell, 'scrollWidth', 'get').and.returnValue(200)
    spyOnProperty(cell, 'clientWidth', 'get').and.returnValue(100)

    cell.dispatchEvent(new Event('mouseenter'))
    fixture.detectChanges()

    expect(document.querySelector('.p-tooltip-text')?.textContent).toBe(fixture.componentInstance.text)
  })

  it('should not show a tooltip when text fits after resizing', () => {
    cell.dispatchEvent(new Event('mouseenter'))
    fixture.detectChanges()
    cell.dispatchEvent(new Event('mouseleave'))
    fixture.detectChanges()
    cell.style.width = '10000px'

    cell.dispatchEvent(new Event('mouseenter'))
    fixture.detectChanges()

    expect(document.querySelector('.p-tooltip-text')).toBeNull()
  })
})
