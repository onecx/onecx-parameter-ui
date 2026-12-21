import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideRouter, Router } from '@angular/router'
import { of, throwError } from 'rxjs'

import { PortalMessageService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { ParametersAPIService } from 'src/app/shared/generated'
import { ParameterDeleteComponent } from './parameter-delete.component'

describe('ParameterDeleteComponent', () => {
  let component: ParameterDeleteComponent
  let fixture: ComponentFixture<ParameterDeleteComponent>

  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const parametersApiSpy = jasmine.createSpyObj<ParametersAPIService>('ParametersAPIService', ['deleteParameter'])

  function initTestComponent(): void {
    fixture = TestBed.createComponent(ParameterDeleteComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        provideHttpClient(),
        provideRouter([{ path: '', component: ParameterDeleteComponent }]),
        provideTranslateTestingService({
          de: require('/src/assets/i18n/de.json'),
          en: require('/src/assets/i18n/en.json')
        })
      ]
    })
      .overrideComponent(ParameterDeleteComponent, {
        add: {
          providers: [
            { provide: PortalMessageService, useValue: msgServiceSpy },
            { provide: ParametersAPIService, useValue: parametersApiSpy }
          ]
        }
      })
      .compileComponents()
  }))

  beforeEach(() => {
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
    // to spy data: reset
    parametersApiSpy.deleteParameter.calls.reset()
    // to spy data: refill with neutral data
    parametersApiSpy.deleteParameter.and.returnValue(of({}) as any)

    initTestComponent()
  })

  describe('construction', () => {
    it('should create component', () => {
      expect(component).toBeTruthy()
    })
  })

  describe('Parameter deletion', () => {
    it('should hide dialog, inform and navigate on successfull deletion', () => {
      const router = TestBed.inject(Router)
      spyOn(router, 'navigate')
      parametersApiSpy.deleteParameter.and.returnValue(of({}) as any)

      component.onDeleteParameter({ id: 'parameterId' } as any)

      expect(component.visible).toBe(false)
      expect(msgServiceSpy.success).toHaveBeenCalledOnceWith({ summaryKey: 'ACTIONS.DELETE.MESSAGE.OK' })
    })

    it('should hide dialog and display error on failed deletion', () => {
      const errorResponse = { error: { message: 'Error on deleting parameter' }, status: 400 }
      parametersApiSpy.deleteParameter.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      component.onDeleteParameter({ id: 'parameterId' } as any)

      expect(component.visible).toBe(false)
      expect(console.error).toHaveBeenCalledWith('deleteParameter', errorResponse)
      expect(msgServiceSpy.error).toHaveBeenCalledOnceWith({
        summaryKey: 'ACTIONS.DELETE.MESSAGE.NOK',
        detailKey: errorResponse.error.message
      })
    })

    it('should fallback to a status-based message if error body has no message', () => {
      // HttpErrorResponse shape: status on the error itself, error body without message
      const errorResponse = { status: 404, statusText: 'Not Found', error: null }
      parametersApiSpy.deleteParameter.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      component.onDeleteParameter({ id: 'parameterId' } as any)

      expect(msgServiceSpy.error).toHaveBeenCalledOnceWith({
        summaryKey: 'ACTIONS.DELETE.MESSAGE.NOK',
        detailKey: 'EXCEPTIONS.HTTP_STATUS_404.PARAMETER'
      })
    })

    it('should not throw if the error response is completely empty', () => {
      parametersApiSpy.deleteParameter.and.returnValue(throwError(() => ({})) as any)
      spyOn(console, 'error')

      expect(() => component.onDeleteParameter({ id: 'parameterId' } as any)).not.toThrow()
      expect(msgServiceSpy.error).toHaveBeenCalledOnceWith({
        summaryKey: 'ACTIONS.DELETE.MESSAGE.NOK',
        detailKey: 'EXCEPTIONS.HTTP_STATUS_0.PARAMETER'
      })
    })
  })
})
